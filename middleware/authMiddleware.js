const jwt = require('jsonwebtoken');
const { createHash, createHmac, timingSafeEqual } = require('crypto');
const Admin = require('../models/Admin');

const secureEqual = (left, right) => timingSafeEqual(createHash('sha256').update(left).digest(), createHash('sha256').update(right).digest());

const protectAdmin = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'غير مصرح، يرجى تسجيل الدخول أولاً' });
  }

  try {
    const token = authHeader.split(' ')[1];
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ message: 'JWT_SECRET غير معرّف في متغيرات البيئة' });
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.ownerAdmin === true) {
      const ownerUsername = process.env.OWNER_ADMIN_USERNAME?.trim() || '';
      const ownerPassword = process.env.OWNER_ADMIN_PASSWORD || '';
      const currentFingerprint = ownerPassword ? createHmac('sha256', process.env.JWT_SECRET).update(ownerPassword).digest('hex') : '';
      if (!ownerUsername || !ownerPassword || decoded.username !== ownerUsername || !decoded.ownerFingerprint || !secureEqual(decoded.ownerFingerprint, currentFingerprint)) {
        return res.status(401).json({ message: 'بيانات حساب المالك تغيرت أو لم تعد مهيأة. سجّل الدخول من جديد.' });
      }
      req.admin = decoded;
      return next();
    }
    if (!decoded.id || !(await Admin.exists({ _id: decoded.id }))) {
      return res.status(401).json({ message: 'حساب الأدمن غير موجود أو تم حذفه. سجّل الدخول بحساب آخر.' });
    }
    req.admin = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'التوكن غير صالح أو منتهي الصلاحية' });
  }
};

module.exports = protectAdmin;
