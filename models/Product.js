const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    sizes: { type: [String], required: true },
    category: { type: String, default: 'مودرن', trim: true },
    price: { type: Number, default: null },
    isSpecialOffer: { type: Boolean, default: false },
    images: { type: [String], required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);