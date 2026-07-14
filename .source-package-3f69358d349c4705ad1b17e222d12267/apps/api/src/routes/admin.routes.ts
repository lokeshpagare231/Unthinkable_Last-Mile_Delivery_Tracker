import { AgentAvailability, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { areaSchema, rateCardPatchSchema, rateCardSchema, zoneSchema } from '../schemas.js';

const router = Router();
router.use(authenticate, authorize(Role.ADMIN));

router.get('/overview', async (_req, res) => {
  const [orderCounts, totalRevenue, agents, zones] = await Promise.all([
    prisma.order.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.order.aggregate({ where: { status: 'DELIVERED' }, _sum: { quotedCharge: true } }),
    prisma.agentProfile.count({ where: { availability: AgentAvailability.AVAILABLE } }),
    prisma.zone.count({ where: { active: true } }),
  ]);
  res.json({ orderCounts, deliveredRevenue: Number(totalRevenue._sum.quotedCharge ?? 0), availableAgents: agents, activeZones: zones });
});

router.get('/zones', async (_req, res) => res.json({ zones: await prisma.zone.findMany({ include: { areas: true, _count: { select: { ratesFrom: true, ratesTo: true, coverage: true } } }, orderBy: { code: 'asc' } }) }));
router.post('/zones', validate(zoneSchema), async (req, res) => res.status(201).json({ zone: await prisma.zone.create({ data: req.body }) }));
router.patch('/zones/:id', validate(zoneSchema.partial()), async (req, res) => res.json({ zone: await prisma.zone.update({ where: { id: String(req.params.id) }, data: req.body }) }));

router.get('/areas', async (_req, res) => res.json({ areas: await prisma.area.findMany({ include: { zone: true }, orderBy: { postalCodePrefix: 'asc' } }) }));
router.post('/areas', validate(areaSchema), async (req, res) => res.status(201).json({ area: await prisma.area.create({ data: req.body }) }));
router.patch('/areas/:id', validate(areaSchema.partial()), async (req, res) => res.json({ area: await prisma.area.update({ where: { id: String(req.params.id) }, data: req.body }) }));

router.get('/rate-cards', async (_req, res) => res.json({ rateCards: await prisma.rateCard.findMany({ include: { pickupZone: true, dropZone: true }, orderBy: [{ pickupZoneId: 'asc' }, { minWeightKg: 'asc' }] }) }));
router.post('/rate-cards', validate(rateCardSchema), async (req, res) => {
  const card = await prisma.rateCard.create({ data: req.body, include: { pickupZone: true, dropZone: true } });
  res.status(201).json({ rateCard: card });
});
router.patch('/rate-cards/:id', validate(rateCardPatchSchema), async (req, res) => res.json({ rateCard: await prisma.rateCard.update({ where: { id: String(req.params.id) }, data: req.body, include: { pickupZone: true, dropZone: true } }) }));

const agentCreateSchema = z.object({ name: z.string().trim().min(2), email: z.string().email().transform((email) => email.toLowerCase()), phone: z.string().min(7).max(24), temporaryPassword: z.string().min(8), zoneIds: z.array(z.string().cuid()).min(1), maxActiveOrders: z.coerce.number().int().min(1).max(20).default(3) });
router.get('/agents', async (_req, res) => res.json({ agents: await prisma.agentProfile.findMany({ include: { user: { select: { id: true, name: true, email: true, phone: true } }, coverage: { include: { zone: true } }, _count: { select: { assignedOrders: true } } }, orderBy: { user: { name: 'asc' } } }) }));
router.post('/agents', validate(agentCreateSchema), async (req, res) => {
  const exists = await prisma.user.findUnique({ where: { email: req.body.email } });
  if (exists) throw new AppError(409, 'An account with this email already exists');
  const { temporaryPassword, zoneIds, ...data } = req.body;
  const agent = await prisma.agentProfile.create({
    data: { user: { create: { name: data.name, email: data.email, phone: data.phone, role: Role.AGENT, passwordHash: await bcrypt.hash(temporaryPassword, 12) } }, maxActiveOrders: data.maxActiveOrders, coverage: { create: zoneIds.map((zoneId: string) => ({ zoneId })) } },
    include: { user: { select: { id: true, name: true, email: true, phone: true } }, coverage: { include: { zone: true } } },
  });
  res.status(201).json({ agent });
});
const agentPatchSchema = z.object({ availability: z.nativeEnum(AgentAvailability).optional(), maxActiveOrders: z.coerce.number().int().min(1).max(20).optional(), zoneIds: z.array(z.string().cuid()).min(1).optional() });
router.patch('/agents/:id', validate(agentPatchSchema), async (req, res) => {
  const { zoneIds, ...data } = req.body;
  const agent = await prisma.agentProfile.update({ where: { id: String(req.params.id) }, data: { ...data, ...(zoneIds ? { coverage: { deleteMany: {}, create: zoneIds.map((zoneId: string) => ({ zoneId })) } } : {}) }, include: { user: { select: { id: true, name: true, email: true, phone: true } }, coverage: { include: { zone: true } } } });
  res.json({ agent });
});

router.get('/customers', async (_req, res) => res.json({ customers: await prisma.user.findMany({ where: { role: Role.CUSTOMER }, select: { id: true, name: true, email: true, phone: true, createdAt: true, _count: { select: { customerOrders: true } } }, orderBy: { name: 'asc' } }) }));

export default router;
