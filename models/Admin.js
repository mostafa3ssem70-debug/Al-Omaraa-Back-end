const mongoose = require('mongoose');

const adminSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    password: { type: String, required: true },
    passwordResetRequestedAt: { type: Date, select: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Admin', adminSchema);
