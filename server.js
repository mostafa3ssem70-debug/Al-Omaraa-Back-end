const express = require('express');
const cors = require('cors');
require('dotenv').config();

const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const settingsRoutes = require('./routes/settingsRoutes');

const app = express();

// الاتصال بقاعدة بيانات MongoDB Atlas
connectDB();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// مسار فحص السيرفر
app.get('/', (req, res) => {
    res.status(200).json({ message: 'معرض الأمراء للسجاد API يعمل بنجاح' });
});

// ربط المسارات
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/settings', settingsRoutes);

// معالجة المسارات غير الموجودة (404)
app.use((req, res) => {
    res.status(404).json({
        message: 'المسار غير موجود',
        path: req.originalUrl,
    });
});

// معالجة الأخطاء العامة
app.use((err, req, res, next) => {
    console.error(err);
    res.status(err.status || 500).json({
        message: err.message || 'حدث خطأ داخلي في السيرفر',
    });
});

const PORT = process.env.PORT || 5000;

if (!process.env.VERCEL) {
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}

module.exports = app;