const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const protectAdmin = require('../middleware/authMiddleware');

const normalizePhone = (phone) => {
  if (typeof phone !== 'string') return '';
  let normalized = phone.replace(/[\s()-]/g, '');
  if (normalized.startsWith('00')) normalized = `+${normalized.slice(2)}`;
  if (/^0[1][0125]\d{8}$/.test(normalized)) normalized = `+20${normalized.slice(1)}`;
  else if (/^1[0125]\d{8}$/.test(normalized)) normalized = `+20${normalized}`;
  else if (/^20[1][0125]\d{8}$/.test(normalized)) normalized = `+${normalized}`;
  return normalized;
};
const isValidPhone = (phone) => /^\+201[0125]\d{8}$/.test(phone);
const isTwilioConfigured = () => Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_VERIFY_SERVICE_SID);

const validateAccountFields = ({ username, phone, password }) => {
  const normalizedUsername = typeof username === 'string' ? username.trim() : '';
  const normalizedPhone = normalizePhone(phone);
  if (normalizedUsername.length < 3) return { error: 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل' };
  if (!isValidPhone(normalizedPhone)) return { error: 'أدخل رقم موبايل مصري صحيحًا، مثل 01012345678' };
  if (typeof password !== 'string' || password.length < 8) return { error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' };
  return { normalizedUsername, normalizedPhone };
};

const createAdminAccount = async ({ username, phone, password }) => {
  const fields = validateAccountFields({ username, phone, password });
  if (fields.error) return { error: fields.error };
  const [existingUsername, existingPhone] = await Promise.all([
    Admin.exists({ username: fields.normalizedUsername }),
    Admin.exists({ phone: fields.normalizedPhone }),
  ]);
  if (existingUsername) return { error: 'اسم المستخدم مستخدم بالفعل', status: 409 };
  if (existingPhone) return { error: 'رقم الهاتف مسجل بالفعل', status: 409 };

  const hashedPassword = await bcrypt.hash(password, 10);
  const admin = await Admin.create({
    username: fields.normalizedUsername,
    phone: fields.normalizedPhone,
    password: hashedPassword,
  });
  return { admin };
};

const getTwilioAuthHeader = () => {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN } = process.env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !process.env.TWILIO_VERIFY_SERVICE_SID) {
    throw new Error('خدمة الرسائل النصية غير مهيأة على الخادم');
  }
  return `Basic ${Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64')}`;
};

const requestSmsCode = async (phone) => {
  const serviceSid = process.env.TWILIO_VERIFY_SERVICE_SID;
  const response = await fetch(`https://verify.twilio.com/v2/Services/${serviceSid}/Verifications`, {
    method: 'POST',
    headers: { Authorization: getTwilioAuthHeader(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: phone, Channel: 'sms' }),
  });
  if (!response.ok) throw new Error('تعذر إرسال رمز التحقق');
};

const verifySmsCode = async (phone, code) => {
  const serviceSid = process.env.TWILIO_VERIFY_SERVICE_SID;
  const response = await fetch(`https://verify.twilio.com/v2/Services/${serviceSid}/VerificationCheck`, {
    method: 'POST',
    headers: { Authorization: getTwilioAuthHeader(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: phone, Code: code }),
  });
  if (response.status >= 500) throw new Error('تعذر التحقق من رمز SMS');
  if (!response.ok) return false;
  const result = await response.json();
  return result.status === 'approved';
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

    if (!req.body?.username || !req.body?.password || !req.body?.phone) {
      return res.status(400).json({ message: 'يرجى إدخال اسم المستخدم ورقم الهاتف وكلمة المرور' });
    }
    const result = await createAdminAccount(req.body);
    if (result.error) return res.status(result.status || 400).json({ message: result.error });
    const { admin } = result;

    res.status(201).json({
      message: 'تم إنشاء حساب الأدمن بنجاح',
      admin: { id: admin._id, username: admin.username, phone: admin.phone },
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
      admin: { id: result.admin._id, username: result.admin.username, phone: result.admin.phone },
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'اسم المستخدم مستخدم بالفعل' });
    res.status(500).json({ message: error.message });
  }
});

// تحديث البريد الإلكتروني للأدمن الحالي (لاستعادة الحسابات القديمة)
router.put('/phone', protectAdmin, async (req, res) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    if (!isValidPhone(phone)) return res.status(400).json({ message: 'أدخل رقم موبايل مصري صحيحًا، مثل 01012345678' });
    const duplicate = await Admin.exists({ phone, _id: { $ne: req.admin.id } });
    if (duplicate) return res.status(409).json({ message: 'رقم الهاتف مسجل لحساب آخر' });
    const admin = await Admin.findByIdAndUpdate(req.admin.id, { phone }, { new: true, runValidators: true });
    if (!admin) return res.status(404).json({ message: 'حساب الأدمن غير موجود' });
    res.json({ message: 'تم تحديث رقم الهاتف', phone: admin.phone });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/me', protectAdmin, async (req, res) => {
  try {
    const admin = await Admin.findById(req.admin.id).select('username phone');
    if (!admin) return res.status(404).json({ message: 'حساب الأدمن غير موجود' });
    res.json({ id: admin._id, username: admin.username, phone: admin.phone || '' });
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
      phone: admin.phone || '',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// إرسال رمز الاستعادة برسالة SMS؛ الرد لا يكشف ما إذا كان الرقم مسجلًا
router.post('/forgot-password', async (req, res) => {
  const genericResponse = { message: 'إذا كان الرقم مسجلًا، فستصلك رسالة برمز استعادة كلمة المرور.' };
  try {
    const phone = normalizePhone(req.body?.phone);
    if (!isValidPhone(phone)) return res.json(genericResponse);
    if (!isTwilioConfigured()) return res.status(503).json({ message: 'خدمة الرسائل النصية غير مهيأة بعد.' });

    const admin = await Admin.findOne({ phone }).select('+passwordResetRequestedAt');
    if (!admin) return res.json(genericResponse);
    if (admin.passwordResetRequestedAt && Date.now() - admin.passwordResetRequestedAt.getTime() < 60_000) {
      return res.json(genericResponse);
    }

    admin.passwordResetRequestedAt = new Date();
    await admin.save();
    try {
      await requestSmsCode(admin.phone);
    } catch (smsError) {
      admin.passwordResetRequestedAt = undefined;
      await admin.save();
      console.error('Password reset SMS delivery failed:', smsError.message);
      return res.status(503).json({ message: 'تعذر إرسال رسالة التحقق. حاول لاحقًا.' });
    }
    res.json(genericResponse);
  } catch (error) {
    res.status(500).json({ message: 'حدث خطأ أثناء طلب رمز الاستعادة' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const { password } = req.body || {};
    if (!isValidPhone(phone) || !/^\d{4,10}$/.test(code) || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ message: 'رقم الهاتف أو الرمز أو كلمة المرور غير صحيحة' });
    }
    if (!isTwilioConfigured()) return res.status(503).json({ message: 'خدمة الرسائل النصية غير مهيأة بعد.' });
    const admin = await Admin.findOne({ phone }).select('+passwordResetRequestedAt');
    if (!admin || !admin.passwordResetRequestedAt || Date.now() - admin.passwordResetRequestedAt.getTime() > 10 * 60 * 1000) {
      return res.status(400).json({ message: 'رمز التحقق غير صالح أو انتهت صلاحيته' });
    }
    if (!await verifySmsCode(phone, code)) {
      return res.status(400).json({ message: 'رمز التحقق غير صحيح أو انتهت صلاحيته' });
    }

    admin.password = await bcrypt.hash(password, 10);
    admin.passwordResetRequestedAt = undefined;
    await admin.save();
    res.json({ message: 'تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.' });
  } catch (error) {
    console.error('Password reset verification failed:', error.message);
    res.status(500).json({ message: 'تعذر تحديث كلمة المرور' });
  }
});

module.exports = router;
