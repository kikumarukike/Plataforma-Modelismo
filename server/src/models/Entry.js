import mongoose from 'mongoose';

const entrySchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    category: { type: mongoose.Schema.Types.ObjectId, required: true },
    modelist: { type: mongoose.Schema.Types.ObjectId, ref: 'Modelist', required: true },
    title: { type: String, required: true, trim: true },
    scale: { type: String, trim: true },
    kitManufacturer: { type: String, trim: true },
    notes: { type: String, trim: true },
    checkInCode: { type: String, required: true, unique: true },
    entryNumber: { type: Number },
    displayCode: { type: String, trim: true },
    modelistNumber: { type: Number },
    modelistCode: { type: String, trim: true },
    checkedIn: { type: Boolean, default: false },
    checkedInAt: Date,
    isFinalist: { type: Boolean, default: false },
    finalistByTie: { type: Boolean, default: false },
    preselectVotes: { type: Number, default: 0 },
    placement: { type: Number, default: null },
    disqualified: { type: Boolean, default: false },
    disqualifiedReason: { type: String, trim: true },
  },
  { timestamps: true }
);

entrySchema.index({ event: 1, category: 1 });
entrySchema.index({ event: 1, modelist: 1 });

export const Entry = mongoose.model('Entry', entrySchema);
