const mongoose = require('mongoose');

const siteSettingsSchema = new mongoose.Schema(
  {
    storeName: { type: String, default: 'معرض الأمراء للسجاد' },
    primaryColor: { type: String, default: '#B48A3E' },
    secondaryColor: { type: String, default: '#1E293B' },
    heroTitle: { type: String, default: 'فخامة تليق بمنزلك مع أحدث تشكيلات السجاد' },
    heroSubtitle: { type: String, default: 'تشكيلة متنوعة تجمع بين الأصالة والعصرية' },
    heroImage: { type: String, default: '' },
    graphicStyle: {
      type: String,
      enum: ['modern-waves', 'geometric-luxury', 'minimal-clean'],
      default: 'geometric-luxury',
    },
    whatsappNumber: { type: String, default: '201000000000' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SiteSettings', siteSettingsSchema);