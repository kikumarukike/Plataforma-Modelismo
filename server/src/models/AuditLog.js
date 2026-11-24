import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actor: {
      id: { type: mongoose.Schema.Types.ObjectId, required: true },
      name: { type: String, required: true },
      email: { type: String, required: true },
      systemRole: { type: String, required: true },
    },
    type: { type: String, enum: ['change', 'request'], default: 'change' },
    method: { type: String },
    path: { type: String },
    status: { type: Number },
    ip: { type: String },
    description: { type: String, required: true },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ 'actor.id': 1, createdAt: -1 });
auditLogSchema.index({ 'actor.email': 1 });
auditLogSchema.index({ path: 1 });
auditLogSchema.index({ type: 1, createdAt: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
