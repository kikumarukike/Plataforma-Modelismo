import mongoose from 'mongoose';

const disciplineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, trim: true },
  },
  { timestamps: true }
);

export const Discipline = mongoose.model('Discipline', disciplineSchema);
