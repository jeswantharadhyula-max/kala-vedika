const mongoose = require('mongoose');

const generationSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true },
  order: { type: Number, required: true }
}, { timestamps: true });

module.exports = mongoose.model('Generation', generationSchema);
