import mongoose from 'mongoose';

const judgeAssignmentSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    category: { type: mongoose.Schema.Types.ObjectId, required: true },
    judge: { type: mongoose.Schema.Types.ObjectId, ref: 'Modelist', required: true },
    scoresSubmittedAt: { type: Date },
  },
  { timestamps: true }
);

judgeAssignmentSchema.index({ event: 1, category: 1, judge: 1 }, { unique: true });

export const JudgeAssignment = mongoose.model('JudgeAssignment', judgeAssignmentSchema);
