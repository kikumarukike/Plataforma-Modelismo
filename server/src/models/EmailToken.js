import mongoose from 'mongoose';

// Token de un solo uso para correo: verificación de email y (a futuro) reset de contraseña.
// Se guarda hasheado — el token crudo solo viaja en el link del correo.
const emailTokenSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    type: { type: String, required: true, enum: ['verify-email', 'reset-password'] },
    subject: { type: mongoose.Schema.Types.ObjectId, required: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    usedAt: { type: Date },
  },
  { timestamps: true }
);

export const EmailToken = mongoose.model('EmailToken', emailTokenSchema);
