const mongoose = require('mongoose');

const adminSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    securityQuestion: { type: String, trim: true, default: '' },
    securityAnswer: { type: String, select: false },
    securityResetAttempts: { type: Number, select: false, default: 0 },
    securityResetLockedUntil: { type: Date, select: false },
    ownerManaged: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Admin', adminSchema);
