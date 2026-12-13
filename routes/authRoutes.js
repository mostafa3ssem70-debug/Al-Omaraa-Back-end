const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createHash, createHmac, timingSafeEqual } = require('crypto');
const Admin = require('../models/Admin');
const protectAdmin = require('../middleware/authMiddleware');

const normalizeAnswer = (answer) => (typeof answer === 'string' ? answer.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase() : '');
const ownerCredentials = () => ({ username: process.env.OWNER_ADMIN_USERNAME?.trim() || '', password: process.env.OWNER_ADMIN_PASSWORD || '' });
const secureEqual = (left, right) => timingSafeEqual(createHash('sha256').update(left).digest(), createHash('sha256').update(right).digest());
const ownerConfigured = () => {
  const owner = ownerCredentials();
  return Boolean(owner.username && owner.password);
};

const validateAccountFields = ({ username, securityQuestion, securityAnswer, password }) => {
  const normalizedUsername = typeof username === 'string' ? username.trim() : '';
  const question = typeof securityQuestion === 'string' ? securityQuestion.trim() : '';
  const answer = normalizeAnswer(securityAnswer);
  const ownerUsername = ownerCredentials().username;
  if (ownerUsername && normalizedUsername.toLocaleLowerCase() === ownerUsername.toLocaleLowerCase()) return { error: 'اسم المستخدم مخصص لمالك الموقع ولا يمكن استخدامه لحساب آخر', status: 409 };
  if (normalizedUsername.length < 3) return { error: 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل' };
  if (question.length < 5) return { error: 'أدخل سؤال أمان واضحًا (5 أحرف على الأقل)' };
  if (answer.length < 2) return { error: 'إجابة سؤال الأمان يجب أن تكون حرفين على الأقل' };
  if (typeof password !== 'string' || password.length < 8) return { error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' };
  return { normalizedUsername, question, answer };
};

const createAdminAccount = async (input) => {
  const fields = validateAccountFields(input || {});
  if (fields.error) return { error: fields.error };
  if (await Admin.exists({ username: fields.normalizedUsername })) return { error: 'اسم المستخدم مستخدم بالفعل', status: 409 };
  const [password, securityAnswer] = await Promise.all([bcrypt.hash(input.password, 10), bcrypt.hash(fields.answer, 10)]);
  const admin = await Admin.create({ username: fields.normalizedUsername, password, securityQuestion: fields.question, securityAnswer, ownerManaged: ownerConfigured() });
  return { admin };
};

router.get('/setup/status', async (_req, res) => {
  try { res.json({ available: !ownerConfigured() && (await Admin.countDocuments()) === 0 }); }
  catch { res.status(500).json({ message: 'تعذر التحقق من حالة إعداد حساب الإدارة' }); }
});

router.post('/setup', async (req, res) => {
  try {
    if (ownerConfigured()) return res.status(400).json({ message: 'لا يمكن إنشاء أدمن أول عند إعداد حساب المالك' });
    if (await Admin.countDocuments() > 0) return res.status(400).json({ message: 'حساب الأدمن موجود بالفعل' });
    const result = await createAdminAccount(req.body);
    if (result.error) return res.status(result.status || 400).json({ message: result.error });
    res.status(201).json({ message: 'تم إنشاء حساب الأدمن بنجاح', admin: { id: result.admin._id, username: result.admin.username } });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'اسم المستخدم مستخدم بالفعل' });
    res.status(500).json({ message: error.message });
  }
});

router.post('/admins', protectAdmin, async (req, res) => {
  try {
    const result = await createAdminAccount(req.body);
    if (result.error) return res.status(result.status || 400).json({ message: result.error });
    res.status(201).json({ message: 'تم إنشاء حساب الأدمن بنجاح', admin: { id: result.admin._id, username: result.admin.username } });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'اسم المستخدم مستخدم بالفعل' });
    res.status(500).json({ message: error.message });
  }
});

router.get('/admins', protectAdmin, async (_req, res) => {
  try {
    const admins = await Admin.find().select('username securityQuestion createdAt').sort({ createdAt: 1 });
    res.json(admins.map((admin) => ({ id: admin._id, username: admin.username, securityQuestion: admin.securityQuestion || '', createdAt: admin.createdAt })));
  } catch (error) { res.status(500).json({ message: 'تعذر تحميل حسابات الأدمن' }); }
});

router.delete('/admins', protectAdmin, async (req, res) => {
  try {
    if (!req.admin.ownerAdmin) return res.status(403).json({ message: 'حذف جميع حسابات الأدمن متاح لمالك الموقع فقط' });
    const result = await Admin.deleteMany({});
    res.json({ message: `تم حذف ${result.deletedCount} حساب أدمن`, deletedCount: result.deletedCount });
  } catch (error) { res.status(500).json({ message: 'تعذر حذف حسابات الأدمن القديمة' }); }
});

router.delete('/admins/:id', protectAdmin, async (req, res) => {
  try {
    if (String(req.admin.id) === req.params.id) return res.status(400).json({ message: 'لا يمكنك حذف الحساب الذي تستخدمه حاليًا' });
    const admin = await Admin.findById(req.params.id);
    if (!admin) return res.status(404).json({ message: 'حساب الأدمن غير موجود' });
    if (!req.admin.ownerAdmin && await Admin.countDocuments() <= 1) return res.status(400).json({ message: 'لا يمكن حذف آخر حساب أدمن' });
    await admin.deleteOne();
    res.json({ message: 'تم حذف حساب الأدمن' });
  } catch (error) { res.status(500).json({ message: 'تعذر حذف حساب الأدمن' }); }
});

router.get('/me', protectAdmin, async (req, res) => {
  try {
    if (req.admin.ownerAdmin) return res.json({ id: req.admin.id, username: req.admin.username, securityQuestion: '', isOwnerAdmin: true });
    const admin = await Admin.findById(req.admin.id).select('username securityQuestion');
    if (!admin) return res.status(404).json({ message: 'حساب الأدمن غير موجود' });
    res.json({ id: admin._id, username: admin.username, securityQuestion: admin.securityQuestion || '', isOwnerAdmin: false });
  } catch { res.status(500).json({ message: 'تعذر تحميل بيانات حساب الإدارة' }); }
});

router.put('/security-question', protectAdmin, async (req, res) => {
  try {
    if (req.admin.ownerAdmin) return res.status(400).json({ message: 'عدّل بيانات حساب المالك من إعدادات الباك إند' });
    const question = typeof req.body?.securityQuestion === 'string' ? req.body.securityQuestion.trim() : '';
    const answer = normalizeAnswer(req.body?.securityAnswer);
    if (question.length < 5 || answer.length < 2) return res.status(400).json({ message: 'أدخل سؤال أمان وإجابة صحيحة (5 أحرف للسؤال وحرفان للإجابة على الأقل)' });
    const admin = await Admin.findById(req.admin.id);
    if (!admin) return res.status(404).json({ message: 'حساب الأدمن غير موجود' });
    admin.securityQuestion = question;
    admin.securityAnswer = await bcrypt.hash(answer, 10);
    await admin.save();
    res.json({ message: 'تم حفظ سؤال الأمان', securityQuestion: admin.securityQuestion });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!process.env.JWT_SECRET) return res.status(500).json({ message: 'JWT_SECRET غير معرّف في متغيرات البيئة' });
    const normalizedUsername = typeof username === 'string' ? username.trim() : '';
    if (!normalizedUsername || typeof password !== 'string') return res.status(400).json({ message: 'يرجى إرسال اسم المستخدم وكلمة المرور' });
    const owner = ownerCredentials();
    if (owner.username && secureEqual(normalizedUsername.toLocaleLowerCase(), owner.username.toLocaleLowerCase())) {
      if (!owner.password || !secureEqual(password, owner.password)) return res.status(401).json({ message: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
      const ownerFingerprint = createHmac('sha256', process.env.JWT_SECRET).update(owner.password).digest('hex');
      const token = jwt.sign({ id: `owner:${owner.username}`, username: owner.username, ownerAdmin: true, ownerFingerprint }, process.env.JWT_SECRET, { expiresIn: '7d' });
      return res.json({ message: 'تم تسجيل الدخول بنجاح', token, username: owner.username, isOwnerAdmin: true });
    }
    const admin = await Admin.findOne({ username: normalizedUsername });
    if (ownerConfigured() && admin && !admin.ownerManaged) return res.status(401).json({ message: 'هذا حساب أدمن قديم وتم إيقافه. سجّل الدخول بحساب المالك لإنشاء حساب جديد.' });
    if (!admin || !(await bcrypt.compare(password, admin.password))) return res.status(401).json({ message: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    const token = jwt.sign({ id: admin._id, username: admin.username }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({ message: 'تم تسجيل الدخول بنجاح', token, username: admin.username });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/forgot-password', async (req, res) => {
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (!username) return res.status(400).json({ message: 'أدخل اسم المستخدم' });
    const ownerUsername = ownerCredentials().username;
    if (ownerUsername && secureEqual(username.toLocaleLowerCase(), ownerUsername.toLocaleLowerCase())) return res.status(404).json({ message: 'حساب المالك لا يستخدم استعادة سؤال الأمان؛ عدّل كلمة مروره في إعدادات الباك إند' });
    const admin = await Admin.findOne({ username }).select('username securityQuestion');
    if (!admin || !admin.securityQuestion) return res.status(404).json({ message: 'لا يوجد سؤال أمان لهذا الحساب. اطلب من أدمن مسجل الدخول إعداد السؤال أولًا.' });
    res.json({ username: admin.username, securityQuestion: admin.securityQuestion });
  } catch { res.status(500).json({ message: 'تعذر تحميل سؤال الأمان' }); }
});

router.post('/reset-password', async (req, res) => {
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const answer = normalizeAnswer(req.body?.securityAnswer);
    const { password } = req.body || {};
    if (!username || answer.length < 2 || typeof password !== 'string' || password.length < 8) return res.status(400).json({ message: 'أدخل اسم المستخدم وإجابة سؤال الأمان وكلمة مرور جديدة (8 أحرف على الأقل)' });
    const admin = await Admin.findOne({ username }).select('+securityAnswer +securityResetAttempts +securityResetLockedUntil');
    if (!admin || !admin.securityAnswer) return res.status(400).json({ message: 'بيانات الحساب أو إجابة سؤال الأمان غير صحيحة' });
    if (admin.securityResetLockedUntil && admin.securityResetLockedUntil > new Date()) return res.status(429).json({ message: 'تم إيقاف المحاولات مؤقتًا. حاول بعد 15 دقيقة.' });
    const matches = await bcrypt.compare(answer, admin.securityAnswer);
    if (!matches) {
      admin.securityResetAttempts = (admin.securityResetAttempts || 0) + 1;
      if (admin.securityResetAttempts >= 5) { admin.securityResetAttempts = 0; admin.securityResetLockedUntil = new Date(Date.now() + 15 * 60 * 1000); }
      await admin.save();
      return res.status(400).json({ message: 'إجابة سؤال الأمان غير صحيحة' });
    }
    admin.password = await bcrypt.hash(password, 10);
    admin.securityResetAttempts = 0;
    admin.securityResetLockedUntil = undefined;
    await admin.save();
    res.json({ message: 'تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.' });
  } catch (error) { res.status(500).json({ message: 'تعذر تحديث كلمة المرور' }); }
});

module.exports = router;
