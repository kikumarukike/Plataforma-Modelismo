import bcrypt from 'bcryptjs';
import { Modelist } from '../models/Modelist.js';

export async function seedSuperAdmin() {
  const email = process.env.SEED_SUPER_ADMIN_EMAIL || 'admin@example.com';
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD || 'admin1234';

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
