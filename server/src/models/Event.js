import mongoose from 'mongoose';

const scoringWeightsSchema = new mongoose.Schema({
  basicConstruction: { type: Number, default: 1, min: 0 },
  painting: { type: Number, default: 1, min: 0 },
  detailing: { type: Number, default: 1, min: 0 },
  presentation: { type: Number, default: 1, min: 0 },
}, { _id: false });

const disciplineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    judgesCount: { type: Number, default: 3, min: 1 },
    scoringWeights: { type: scoringWeightsSchema, default: () => ({}) },
  },
  { timestamps: true }
);

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    discipline: { type: mongoose.Schema.Types.ObjectId, required: true },
    description: { type: String, trim: true },
  },
  { timestamps: true }
);

const eventSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    date: { type: Date, required: true },
    location: { type: String, required: true, trim: true },
    registrationOpen: { type: Boolean, default: true },
    judgingOpen: { type: Boolean, default: false },
    disciplines: [disciplineSchema],
    categories: [categorySchema],
    judges: [
      {
        modelist: { type: mongoose.Schema.Types.ObjectId, ref: 'Modelist', required: true },
        pin: { type: String, required: true },
        pinHash: { type: String, required: true },
        eligibleDisciplines: [{ type: mongoose.Schema.Types.ObjectId }],
      },
    ],
    eventAdmins: [
      {
        modelist: { type: mongoose.Schema.Types.ObjectId, ref: 'Modelist', required: true },
      },
    ],
  },
  { timestamps: true }
);

export const Event = mongoose.model('Event', eventSchema);
