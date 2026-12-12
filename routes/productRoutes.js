const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const cloudinary = require('../config/cloudinary');
const upload = require('../middleware/uploadMiddleware');
const protectAdmin = require('../middleware/authMiddleware');

const uploadBufferToCloudinary = (buffer) => {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({ folder: 'alomaraa-carpets/products' },
            (error, result) => {
                if (error) return reject(error);
                resolve(result.secure_url);
            }
        );
        stream.end(buffer);
    });
};

// جلب كل المنتجات (مع دعم الفلترة حسب التصنيف أو العروض الخاصة)
router.get('/', async(req, res) => {
    try {
        const { category, specialOffer } = req.query;
        const query = {};

        if (category && category !== 'الكل') {
            query.category = category;
        }
        if (specialOffer === 'true') {
            query.isSpecialOffer = true;
        }

        const products = await Product.find(query).sort({ createdAt: -1 });
        res.json(products);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// جلب منتج واحد حسب ID
router.get('/:id', async(req, res) => {
    try {
        const product = await Product.findById(req.params.id);
        if (!product) return res.status(404).json({ message: 'المنتج غير موجود' });
        res.json(product);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// إضافة منتج جديد (أدمن فقط + رفع صور إلى Cloudinary)
router.post('/', protectAdmin, upload.array('images', 6), async(req, res) => {
    try {
        const { title, description, sizes, category, price, isSpecialOffer } = req.body;

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ message: 'يرجى رفع صورة واحدة على الأقل' });
        }

        const imageUrls = await Promise.all(
            req.files.map((file) => uploadBufferToCloudinary(file.buffer))
        );

        const parsedSizes = Array.isArray(sizes) ?
            sizes :
            String(sizes || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

        const specialFlag = isSpecialOffer === true || isSpecialOffer === 'true';
        const numericPrice =
            price !== undefined && price !== '' && price !== null ? Number(price) : null;

        const finalSpecialOffer = specialFlag || numericPrice === null;

        const product = await Product.create({
            title,
            description,
            sizes: parsedSizes.length ? parsedSizes : ['مقاس قياسي'],
            category: category || 'مودرن',
            price: finalSpecialOffer ? null : numericPrice,
            isSpecialOffer: finalSpecialOffer,
            images: imageUrls,
        });

        res.status(201).json({ message: 'تم إضافة المنتج بنجاح', product });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// تعديل منتج (أدمن فقط)
router.put('/:id', protectAdmin, upload.array('images', 6), async(req, res) => {
    try {
        const product = await Product.findById(req.params.id);
        if (!product) return res.status(404).json({ message: 'المنتج غير موجود' });

        const { title, description, sizes, category, price, isSpecialOffer } = req.body;

        if (title !== undefined) product.title = title;
        if (description !== undefined) product.description = description;
        if (category !== undefined) product.category = category;

        if (sizes !== undefined) {
            product.sizes = Array.isArray(sizes) ?
                sizes :
                String(sizes)
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
        }

        if (isSpecialOffer !== undefined) {
            const specialFlag = isSpecialOffer === true || isSpecialOffer === 'true';
            product.isSpecialOffer = specialFlag;
            if (specialFlag) {
                product.price = null;
            } else if (price !== undefined && price !== '' && price !== null) {
                product.price = Number(price);
            }
        } else if (price !== undefined) {
            if (price === '' || price === null) {
                product.price = null;
                product.isSpecialOffer = true;
            } else {
                product.price = Number(price);
                product.isSpecialOffer = false;
            }
        }

        if (req.files && req.files.length > 0) {
            const uploadedUrls = await Promise.all(
                req.files.map((file) => uploadBufferToCloudinary(file.buffer))
            );
            product.images = [...product.images, ...uploadedUrls];
        }

        await product.save();
        res.json({ message: 'تم تحديث المنتج بنجاح', product });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// حذف منتج (أدمن فقط)
router.delete('/:id', protectAdmin, async(req, res) => {
    try {
        const product = await Product.findByIdAndDelete(req.params.id);
        if (!product) return res.status(404).json({ message: 'المنتج غير موجود' });
        res.json({ message: 'تم حذف المنتج بنجاح' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;