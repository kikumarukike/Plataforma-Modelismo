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
  },
  { timestamps: true }
);

const categorySchema = new mongoose.Schema(
  {
    number: { type: Number },
    name: { type: String, required: true, trim: true },
    discipline: { type: mongoose.Schema.Types.ObjectId, required: true },
    description: { type: String, trim: true },
    allowedScales: [{ type: String, trim: true }],
    scoringWeights: { type: scoringWeightsSchema, default: () => ({}) },
  },
  { timestamps: true }
);

const specialAwardSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    sponsor: { type: String, trim: true },
    disciplines: [{ type: mongoose.Schema.Types.ObjectId }],
    categories: [{ type: mongoose.Schema.Types.ObjectId }],
    winner: { type: mongoose.Schema.Types.ObjectId, ref: 'Entry' },
    winnerSnapshot: {
      checkInCode: { type: String },
      title: { type: String },
      modelistName: { type: String },
    },
    decidedAt: { type: Date },
  },
  { timestamps: true }
);

const eventSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    date: { type: Date, required: true },
    endDate: { type: Date },
    location: { type: String, required: true, trim: true },
    registrationOpen: { type: Boolean, default: true },
    judgingOpen: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    judgesCount: { type: Number, default: 3, min: 1 },
    preselectCount: { type: Number, default: 5, min: 0 },
    codePrefix: { type: String, default: 'MDL', trim: true },
    entrySeq: { type: Number, default: 0 },
    modelistSeq: { type: Number, default: 0 },
    categorySeq: { type: Number, default: 0 },
    resultsGenerated: { type: Boolean, default: false },
    resultsGeneratedAt: { type: Date },
    disciplines: [disciplineSchema],
    categories: [categorySchema],
    specialAwards: [specialAwardSchema],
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
