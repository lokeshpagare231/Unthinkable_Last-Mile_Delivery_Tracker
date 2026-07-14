import { Role } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { agentLocationSchema } from '../schemas.js';

const router = Router();
router.use(authenticate, authorize(Role.AGENT));

router.get('/me', async (req, res) => {
  const agent = await prisma.agentProfile.findUnique({ where: { userId: req.auth!.userId }, include: { user: { select: { id: true, name: true, email: true, phone: true } }, coverage: { include: { zone: true } } } });
  if (!agent) throw new AppError(404, 'Agent profile not found');
  res.json({ agent });
});

router.patch('/me/location', validate(agentLocationSchema), async (req, res) => {
  const agent = await prisma.agentProfile.update({ where: { userId: req.auth!.userId }, data: { currentLatitude: req.body.latitude, currentLongitude: req.body.longitude, availability: req.body.availability, lastLocationAt: new Date() } });
  res.json({ agent });
});

export default router;
