const path = require('path');
const multer = require('multer');

const storage = multer.memoryStorage();

const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.jfif'];

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isImageMime = file.mimetype && file.mimetype.startsWith('image/');

    if (isImageMime || allowedExtensions.includes(ext)) {
        cb(null, true);
    } else {
        cb(new Error('مسموح برفع ملفات الصور فقط'), false);
    }
};

const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB حد أقصى لكل صورة
});

module.exports = upload;