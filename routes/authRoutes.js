const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');

// إنشاء أول حساب أدمن (يعمل مرة واحدة فقط إذا لم يكن هناك أدمن مسجل)
router.post('/setup', async (req, res) => {
  try {
    const count = await Admin.countDocuments();
    if (count > 0) {
      return res.status(400).json({ message: 'حساب الأدمن موجود بالفعل' });
    }

    const { username, password } = req.body;
    const normalizedUsername = typeof username === 'string' ? username.trim() : '';
    const normalizedPassword = typeof password === 'string' ? password : '';
    if (!username || !password) {
      return res.status(400).json({ message: 'يرجى إرسال username و password' });
    }
    if (normalizedUsername.length < 3) {
      return res.status(400).json({ message: 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل' });
    }
    if (normalizedPassword.length < 8) {
      return res.status(400).json({ message: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' });
    }

    const hashedPassword = await bcrypt.hash(normalizedPassword, 10);
    const admin = await Admin.create({ username: normalizedUsername, password: hashedPassword });

    res.status(201).json({
      message: 'تم إنشاء حساب الأدمن بنجاح',
      admin: { id: admin._id, username: admin.username },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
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
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;