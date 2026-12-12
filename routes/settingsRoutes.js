const express = require('express');
const router = express.Router();
const SiteSettings = require('../models/SiteSettings');
const cloudinary = require('../config/cloudinary');
const upload = require('../middleware/uploadMiddleware');
const protectAdmin = require('../middleware/authMiddleware');

const uploadHeroBuffer = (buffer) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'alomaraa-carpets/hero' },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });
};

// جلب إعدادات الموقع
router.get('/', async (req, res) => {
  try {
    let settings = await SiteSettings.findOne();
    if (!settings) {
      settings = await SiteSettings.create({});
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// تحديث إعدادات الموقع والألوان والجرافيك (أدمن فقط)
router.put('/', protectAdmin, upload.single('heroImage'), async (req, res) => {
  try {
    let settings = await SiteSettings.findOne();
    if (!settings) {
      settings = await SiteSettings.create({});
    }

    const {
      storeName,
      primaryColor,
      secondaryColor,
      heroTitle,
      heroSubtitle,
      graphicStyle,
      whatsappNumber,
    } = req.body;

    if (storeName !== undefined) settings.storeName = storeName;
    if (primaryColor !== undefined) settings.primaryColor = primaryColor;
    if (secondaryColor !== undefined) settings.secondaryColor = secondaryColor;
    if (heroTitle !== undefined) settings.heroTitle = heroTitle;
    if (heroSubtitle !== undefined) settings.heroSubtitle = heroSubtitle;
    if (graphicStyle !== undefined) settings.graphicStyle = graphicStyle;
    if (whatsappNumber !== undefined) settings.whatsappNumber = whatsappNumber;

    if (req.file) {
      settings.heroImage = await uploadHeroBuffer(req.file.buffer);
    }

    await settings.save();
    res.json({ message: 'تم تحديث إعدادات الموقع بنجاح', settings });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;