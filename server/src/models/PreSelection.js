import mongoose from 'mongoose';

const preSelectionSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    category: { type: mongoose.Schema.Types.ObjectId, required: true },
    judge: { type: mongoose.Schema.Types.ObjectId, ref: 'Modelist', required: true },
    entries: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Entry', required: true }],
  },
  { timestamps: true }
);

preSelectionSchema.index({ event: 1, category: 1, judge: 1 }, { unique: true });

export const PreSelection = mongoose.model('PreSelection', preSelectionSchema);
