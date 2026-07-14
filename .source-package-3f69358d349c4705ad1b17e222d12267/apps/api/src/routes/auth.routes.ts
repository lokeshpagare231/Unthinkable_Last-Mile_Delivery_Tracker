import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { createToken, authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();
const authSchema = z.object({ email: z.string().email().transform((email) => email.toLowerCase()), password: z.string().min(8).max(100) });
const registerSchema = authSchema.extend({ name: z.string().trim().min(2).max(80), phone: z.string().trim().min(7).max(24).optional() });
const publicUser = (user: { id: string; name: string; email: string; phone: string | null; role: Role }) => ({ id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role });

router.post('/register', validate(registerSchema), async (req, res) => {
  const existing = await prisma.user.findUnique({ where: { email: req.body.email } });
  if (existing) throw new AppError(409, 'An account with this email already exists');
  const { password, ...details } = req.body;
  const user = await prisma.user.create({ data: { ...details, passwordHash: await bcrypt.hash(password, 12) } });
  res.status(201).json({ user: publicUser(user), token: createToken(user.id, user.role) });
});

router.post('/login', validate(authSchema), async (req, res) => {
  const user = await prisma.user.findUnique({ where: { email: req.body.email } });
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) throw new AppError(401, 'Invalid email or password');
  res.json({ user: publicUser(user), token: createToken(user.id, user.role) });
});

router.get('/me', authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.auth!.userId } });
  if (!user) throw new AppError(401, 'User no longer exists');
  res.json({ user: publicUser(user) });
});

export default router;
