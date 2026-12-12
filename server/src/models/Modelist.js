import mongoose from 'mongoose';

const modelistSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
    phone: { type: String, trim: true, unique: true, sparse: true },
    passwordHash: { type: String, select: false },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    country: { type: String, trim: true },
    club: { type: String, trim: true },
    birthDate: { type: Date },
    systemRole: { type: String, enum: ['super_admin', 'admin', 'event_admin', 'modelist'], default: 'modelist' },
    emailVerified: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date },
  },
  { timestamps: true }
);

export const Modelist = mongoose.model('Modelist', modelistSchema);
