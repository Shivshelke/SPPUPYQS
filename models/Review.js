const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  name: { type: String, default: 'Anonymous Student' },
  rating: { type: Number, default: 5, min: 1, max: 5 },
  year: { type: String, enum: ['FE', 'SE', 'TE', 'BE'], default: 'FE' },
  branch: { type: String, default: 'Engineering' },
  college: { type: String, default: '' },
  comment: { type: String, required: true },
  avatarColor: { type: String, default: '#6366f1' },
  status: { type: String, enum: ['pending', 'approved'], default: 'pending' },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Review', reviewSchema);
