import mongoose from 'mongoose';

const scoreSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    category: { type: mongoose.Schema.Types.ObjectId, required: true },
    entry: { type: mongoose.Schema.Types.ObjectId, ref: 'Entry', required: true },
    judge: { type: mongoose.Schema.Types.ObjectId, ref: 'Modelist', required: true },
    basicConstruction: { type: Number, min: 1, max: 5, required: true },
    painting: { type: Number, min: 1, max: 5, required: true },
    detailing: { type: Number, min: 1, max: 5, required: true },
    presentation: { type: Number, min: 1, max: 5, required: true },
    comment: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

scoreSchema.index({ event: 1, category: 1, entry: 1, judge: 1 }, { unique: true });

export const Score = mongoose.model('Score', scoreSchema);
