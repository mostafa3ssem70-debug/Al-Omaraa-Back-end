const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    code: { type: String, default: '', trim: true },
    description: { type: String, required: true, trim: true },
    sizes: { type: [String], required: true },
    sizePrices: {
      type: [{ size: { type: String, required: true }, price: { type: Number, required: true, min: 0 } }],
      default: [],
    },
    category: { type: String, default: 'مودرن', trim: true },
    price: { type: Number, default: null },
    isSpecialOffer: { type: Boolean, default: false },
    images: { type: [String], required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);
