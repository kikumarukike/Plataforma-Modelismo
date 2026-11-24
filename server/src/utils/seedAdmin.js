import bcrypt from 'bcryptjs';
import { Modelist } from '../models/Modelist.js';

export async function seedSuperAdmin() {
  const email = process.env.SEED_SUPER_ADMIN_EMAIL;
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;

  if (!email || !password) {
    // En producción nunca se crea un admin con credenciales por defecto.
    if (process.env.NODE_ENV !== 'production') {
      await seedWith('admin@example.com', 'admin1234');
    }
    return;
  }
  await seedWith(email, password);
}

async function seedWith(email, password) {

  const existing = await Modelist.findOne({ email });
  if (existing) {
    console.log('[seed] super admin account already exists:', email);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await Modelist.create({
    name: 'Super Admin',
    email,
    passwordHash,
    systemRole: 'super_admin',
    emailVerified: true,
  });

  console.log('[seed] created super admin:', email);
}
