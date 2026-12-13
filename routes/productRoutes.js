const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const cloudinary = require('../config/cloudinary');
const upload = require('../middleware/uploadMiddleware');
const protectAdmin = require('../middleware/authMiddleware');
const MAX_PRODUCT_IMAGES = 40;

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
router.post('/', protectAdmin, upload.array('images', MAX_PRODUCT_IMAGES), async(req, res) => {
    try {
        const { title, code, description, sizes, sizePrices, category, price, isSpecialOffer } = req.body;

        if (!title || !description || !code?.trim()) {
            return res.status(400).json({ message: 'يرجى إدخال اسم المنتج ووصفه وكوده' });
        }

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
        let parsedSizePrices = [];
        if (!specialFlag && sizePrices) {
            try {
                parsedSizePrices = JSON.parse(sizePrices);
            } catch {
                return res.status(400).json({ message: 'بيانات أسعار المقاسات غير صحيحة' });
            }
            if (!Array.isArray(parsedSizePrices) || parsedSizePrices.some(({ size, price: itemPrice }) =>
                !size || itemPrice === '' || !Number.isFinite(Number(itemPrice)) || Number(itemPrice) < 0
            )) {
                return res.status(400).json({ message: 'يرجى إدخال سعر صحيح لكل مقاس' });
            }
            parsedSizePrices = parsedSizePrices.map(({ size, price: itemPrice }) => ({ size: String(size).trim(), price: Number(itemPrice) }));
        }
        const numericPrice =
            price !== undefined && price !== '' && price !== null ? Number(price) : null;

        if (numericPrice !== null && (!Number.isFinite(numericPrice) || numericPrice < 0)) {
            return res.status(400).json({ message: 'السعر يجب أن يكون رقماً موجباً' });
        }

        const finalSpecialOffer = specialFlag || (numericPrice === null && parsedSizePrices.length === 0);

        const product = await Product.create({
            title,
            code: code.trim(),
            description,
            sizes: parsedSizes.length ? parsedSizes : ['مقاس قياسي'],
            sizePrices: finalSpecialOffer ? [] : parsedSizePrices,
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
router.put('/:id', protectAdmin, upload.array('images', MAX_PRODUCT_IMAGES), async(req, res) => {
    try {
        const product = await Product.findById(req.params.id);
        if (!product) return res.status(404).json({ message: 'المنتج غير موجود' });

        const { title, code, description, sizes, sizePrices, category, price, isSpecialOffer, existingImages } = req.body;

        if (title !== undefined) product.title = title;
        if (code !== undefined) {
            if (!code.trim()) return res.status(400).json({ message: 'يرجى إدخال كود المنتج' });
            product.code = code.trim();
        }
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
                const numericPrice = Number(price);
                if (!Number.isFinite(numericPrice) || numericPrice < 0) {
                    return res.status(400).json({ message: 'السعر يجب أن يكون رقماً موجباً' });
                }
                product.price = numericPrice;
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

        if (sizePrices !== undefined) {
            if (product.isSpecialOffer) {
                product.sizePrices = [];
            } else {
                try {
                    const parsed = JSON.parse(sizePrices);
                    if (!Array.isArray(parsed) || parsed.some(({ size, price: itemPrice }) =>
                        !size || itemPrice === '' || !Number.isFinite(Number(itemPrice)) || Number(itemPrice) < 0
                    )) {
                        return res.status(400).json({ message: 'يرجى إدخال سعر صحيح لكل مقاس' });
                    }
                    product.sizePrices = parsed.map(({ size, price: itemPrice }) => ({ size: String(size).trim(), price: Number(itemPrice) }));
                } catch {
                    return res.status(400).json({ message: 'بيانات أسعار المقاسات غير صحيحة' });
                }
            }
        } else if (product.isSpecialOffer) {
            product.sizePrices = [];
        }

        let retainedImages = product.images;
        if (existingImages !== undefined) {
            let requestedImages;
            try {
                requestedImages = JSON.parse(existingImages);
            } catch {
                return res.status(400).json({ message: 'قائمة الصور الحالية غير صحيحة' });
            }
            if (!Array.isArray(requestedImages) || requestedImages.some((image) => !product.images.includes(image))) {
                return res.status(400).json({ message: 'قائمة الصور الحالية غير صحيحة' });
            }
            retainedImages = requestedImages;
        }

        if (retainedImages.length + (req.files?.length || 0) > MAX_PRODUCT_IMAGES) {
            return res.status(400).json({ message: `A product can have at most ${MAX_PRODUCT_IMAGES} images.` });
        }

        let uploadedUrls = [];
        if (req.files && req.files.length > 0) {
            uploadedUrls = await Promise.all(
                req.files.map((file) => uploadBufferToCloudinary(file.buffer))
            );
        }

        const updatedImages = existingImages === undefined
            ? [...product.images, ...uploadedUrls]
            : [...retainedImages, ...uploadedUrls];
        if (updatedImages.length === 0) {
            return res.status(400).json({ message: 'يجب الاحتفاظ بصورة واحدة على الأقل أو رفع صورة جديدة' });
        }
        product.images = updatedImages;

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
