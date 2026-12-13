const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const Admin = require('../models/Admin');
const protectAdmin = require('../middleware/authMiddleware');

const normalizeEmail = (email) => typeof email === 'string' ? email.trim().toLowerCase() : '';
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const hashResetToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const validateAccountFields = ({ username, email, password }) => {
  const normalizedUsername = typeof username === 'string' ? username.trim() : '';
  const normalizedEmail = normalizeEmail(email);
  if (normalizedUsername.length < 3) return { error: 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل' };
  if (!isValidEmail(normalizedEmail)) return { error: 'يرجى إدخال بريد إلكتروني صحيح' };
  if (typeof password !== 'string' || password.length < 8) return { error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' };
  return { normalizedUsername, normalizedEmail };
};

const createAdminAccount = async ({ username, email, password }) => {
  const fields = validateAccountFields({ username, email, password });
  if (fields.error) return { error: fields.error };
  const [existingUsername, existingEmail] = await Promise.all([
    Admin.exists({ username: fields.normalizedUsername }),
    Admin.exists({ email: fields.normalizedEmail }),
  ]);
  if (existingUsername) return { error: 'اسم المستخدم مستخدم بالفعل', status: 409 };
  if (existingEmail) return { error: 'البريد الإلكتروني مسجل بالفعل', status: 409 };

  const hashedPassword = await bcrypt.hash(password, 10);
  const admin = await Admin.create({
    username: fields.normalizedUsername,
    email: fields.normalizedEmail,
    password: hashedPassword,
  });
  return { admin };
};

const sendPasswordResetEmail = async ({ email, username, resetUrl }) => {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    throw new Error('خدمة البريد غير مهيأة على الخادم');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [email],
      subject: 'استعادة كلمة مرور حساب الإدارة',
      html: `<div dir="rtl" style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;border:1px solid #e7e5e4;border-radius:20px;color:#292524"><h2>إعادة تعيين كلمة المرور</h2><p>مرحبًا ${username.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])}،</p><p>اضغط الزر التالي لاختيار كلمة مرور جديدة. الرابط صالح لمدة 30 دقيقة.</p><p style="margin:28px 0"><a href="${resetUrl}" style="background:#a8792f;color:white;padding:13px 22px;border-radius:12px;text-decoration:none;font-weight:bold">إعادة تعيين كلمة المرور</a></p><p style="font-size:13px;color:#78716c">إذا لم تطلب استعادة كلمة المرور، يمكنك تجاهل هذه الرسالة.</p></div>`,
    }),
  });
  if (!response.ok) throw new Error('تعذر إرسال رسالة استعادة كلمة المرور');
};

// إنشاء أول حساب أدمن (يعمل مرة واحدة فقط إذا لم يكن هناك أدمن مسجل)
router.get('/setup/status', async (_req, res) => {
  try {
    res.json({ available: (await Admin.countDocuments()) === 0 });
  } catch (error) {
    res.status(500).json({ message: 'تعذر التحقق من حالة إعداد حساب الإدارة' });
  }
});

router.post('/setup', async (req, res) => {
  try {
    const count = await Admin.countDocuments();
    if (count > 0) {
      return res.status(400).json({ message: 'حساب الأدمن موجود بالفعل' });
    }

    if (!req.body?.username || !req.body?.password || !req.body?.email) {
      return res.status(400).json({ message: 'يرجى إدخال اسم المستخدم والبريد الإلكتروني وكلمة المرور' });
    }
    const result = await createAdminAccount(req.body);
    if (result.error) return res.status(result.status || 400).json({ message: result.error });
    const { admin } = result;

    res.status(201).json({
      message: 'تم إنشاء حساب الأدمن بنجاح',
      admin: { id: admin._id, username: admin.username, email: admin.email },
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'اسم المستخدم مستخدم بالفعل' });
    res.status(500).json({ message: error.message });
  }
});

// إنشاء حساب أدمن إضافي من داخل لوحة الإدارة فقط
router.post('/admins', protectAdmin, async (req, res) => {
  try {
    const result = await createAdminAccount(req.body || {});
    if (result.error) return res.status(result.status || 400).json({ message: result.error });
    res.status(201).json({
      message: 'تم إنشاء حساب الأدمن بنجاح',
      admin: { id: result.admin._id, username: result.admin.username, email: result.admin.email },
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'اسم المستخدم مستخدم بالفعل' });
    res.status(500).json({ message: error.message });
  }
});

// تحديث البريد الإلكتروني للأدمن الحالي (لاستعادة الحسابات القديمة)
router.put('/email', protectAdmin, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!isValidEmail(email)) return res.status(400).json({ message: 'يرجى إدخال بريد إلكتروني صحيح' });
    const duplicate = await Admin.exists({ email, _id: { $ne: req.admin.id } });
    if (duplicate) return res.status(409).json({ message: 'البريد الإلكتروني مسجل لحساب آخر' });
    const admin = await Admin.findByIdAndUpdate(req.admin.id, { email }, { new: true, runValidators: true });
    if (!admin) return res.status(404).json({ message: 'حساب الأدمن غير موجود' });
    res.json({ message: 'تم تحديث البريد الإلكتروني', email: admin.email });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/me', protectAdmin, async (req, res) => {
  try {
    const admin = await Admin.findById(req.admin.id).select('username email');
    if (!admin) return res.status(404).json({ message: 'حساب الأدمن غير موجود' });
    res.json({ id: admin._id, username: admin.username, email: admin.email || '' });
  } catch (error) {
    res.status(500).json({ message: 'تعذر تحميل بيانات حساب الإدارة' });
  }
});

// تسجيل دخول الأدمن
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ message: 'JWT_SECRET غير معرّف في متغيرات البيئة' });
    }
    const normalizedUsername = typeof username === 'string' ? username.trim() : '';
    if (!normalizedUsername || typeof password !== 'string') {
      return res.status(400).json({ message: 'يرجى إرسال اسم المستخدم وكلمة المرور' });
    }
    const admin = await Admin.findOne({ username: normalizedUsername });

    if (!admin || !(await bcrypt.compare(password, admin.password))) {
      return res.status(401).json({ message: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    }

    const token = jwt.sign(
      { id: admin._id, username: admin.username },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'تم تسجيل الدخول بنجاح',
      token,
      username: admin.username,
      email: admin.email || '',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// إرسال رابط استعادة كلمة المرور؛ الرد لا يكشف ما إذا كان البريد مسجلًا
router.post('/forgot-password', async (req, res) => {
  const genericResponse = { message: 'إذا كان البريد مسجلًا، فستصلك رسالة لاستعادة كلمة المرور.' };
  try {
    const email = normalizeEmail(req.body?.email);
    if (!isValidEmail(email)) return res.json(genericResponse);
    if (!process.env.FRONTEND_URL || !process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
      return res.status(503).json({ message: 'خدمة استعادة كلمة المرور غير مهيأة بعد.' });
    }

    const admin = await Admin.findOne({ email }).select('+passwordResetToken +passwordResetExpires +passwordResetRequestedAt');
    if (!admin) return res.json(genericResponse);
    if (admin.passwordResetRequestedAt && Date.now() - admin.passwordResetRequestedAt.getTime() < 60_000) {
      return res.json(genericResponse);
    }

    const token = crypto.randomBytes(32).toString('hex');
    admin.passwordResetToken = hashResetToken(token);
    admin.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
    admin.passwordResetRequestedAt = new Date();
    await admin.save();

    const resetUrl = `${process.env.FRONTEND_URL.replace(/\/$/, '')}/?resetToken=${encodeURIComponent(token)}`;
    try {
      await sendPasswordResetEmail({ email: admin.email, username: admin.username, resetUrl });
    } catch (emailError) {
      admin.passwordResetToken = undefined;
      admin.passwordResetExpires = undefined;
      admin.passwordResetRequestedAt = undefined;
      await admin.save();
      console.error('Password reset email delivery failed:', emailError.message);
      return res.status(503).json({ message: 'تعذر إرسال رسالة الاستعادة. حاول لاحقًا.' });
    }
    res.json(genericResponse);
  } catch (error) {
    res.status(500).json({ message: 'حدث خطأ أثناء طلب استعادة كلمة المرور' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ message: 'الرابط أو كلمة المرور غير صالحين' });
    }
    const admin = await Admin.findOne({
      passwordResetToken: hashResetToken(token),
      passwordResetExpires: { $gt: new Date() },
    }).select('+passwordResetToken +passwordResetExpires');
    if (!admin) return res.status(400).json({ message: 'رابط الاستعادة غير صالح أو انتهت صلاحيته' });

    admin.password = await bcrypt.hash(password, 10);
    admin.passwordResetToken = undefined;
    admin.passwordResetExpires = undefined;
    admin.passwordResetRequestedAt = undefined;
    await admin.save();
    res.json({ message: 'تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.' });
  } catch (error) {
    res.status(500).json({ message: 'تعذر تحديث كلمة المرور' });
  }
});

module.exports = router;
