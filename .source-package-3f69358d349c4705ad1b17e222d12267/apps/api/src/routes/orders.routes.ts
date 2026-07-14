import { AssignmentMethod, OrderStatus, Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createOrderSchema, quoteSchema, rescheduleSchema, statusSchema } from '../schemas.js';
import { calculateQuote, quoteToSnapshot } from '../services/pricing.service.js';
import { assignOrder } from '../services/assignment.service.js';
import { canActorUpdateOrder, changeOrderStatus } from '../services/lifecycle.service.js';
import { notifyOrderStatus } from '../services/notification.service.js';

const router = Router();
router.use(authenticate);
const detailInclude = { customer: { select: { id: true, name: true, email: true, phone: true } }, createdBy: { select: { id: true, name: true, role: true } }, assignedAgent: { include: { user: { select: { id: true, name: true, phone: true } } } }, pickupZone: true, dropZone: true, rateCard: true } as const;
const makeOrderNumber = () => `RF-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

router.post('/quote', validate(quoteSchema), async (req, res) => {
  const { pickupAddress, dropAddress, package: parcel, orderType, paymentType } = req.body;
  const quote = await calculateQuote({ pickupPostalCode: pickupAddress.postalCode, dropPostalCode: dropAddress.postalCode, ...parcel, orderType, paymentType });
  res.json({ quote });
});

router.post('/', validate(createOrderSchema), async (req, res) => {
  const payload = req.body;
  const customerId = req.auth!.role === Role.ADMIN && payload.customerId ? payload.customerId : req.auth!.userId;
  const customer = await prisma.user.findUnique({ where: { id: customerId } });
  if (!customer || customer.role !== Role.CUSTOMER) throw new AppError(422, 'A valid customer account is required');
  const quote = await calculateQuote({ pickupPostalCode: payload.pickupAddress.postalCode, dropPostalCode: payload.dropAddress.postalCode, ...payload.package, orderType: payload.orderType, paymentType: payload.paymentType });
  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        orderNumber: makeOrderNumber(), customerId, createdById: req.auth!.userId, pickupAddress: payload.pickupAddress, dropAddress: payload.dropAddress,
        pickupZoneId: quote.pickupZone.id, dropZoneId: quote.dropZone.id, packageLengthCm: payload.package.lengthCm, packageBreadthCm: payload.package.breadthCm, packageHeightCm: payload.package.heightCm,
        actualWeightKg: quote.actualWeightKg, volumetricWeightKg: quote.volumetricWeightKg, chargeableWeightKg: quote.chargeableWeightKg,
        orderType: payload.orderType, paymentType: payload.paymentType, quotedCharge: quote.charges.total, rateCardId: quote.rateCard.id, quoteSnapshot: quoteToSnapshot(quote), scheduledFor: payload.scheduledFor,
      }, include: detailInclude,
    });
    await tx.statusHistory.create({ data: { orderId: created.id, status: OrderStatus.CREATED, note: 'Order confirmed at quoted price', actorId: req.auth!.userId, actorRole: req.auth!.role } });
    return created;
  });
  await notifyOrderStatus(order.customer, order);
  let assigned = order;
  let assignmentWarning: string | undefined;
  if (payload.autoAssign) {
    try {
      assigned = await assignOrder({ orderId: order.id, assignedById: req.auth!.userId, assignedByRole: req.auth!.role, method: AssignmentMethod.AUTO });
      await notifyOrderStatus(assigned.customer, assigned);
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 409) assignmentWarning = error.message;
      else throw error;
    }
  }
  res.status(201).json({ order: assigned, quote, assignmentWarning });
});

router.get('/', async (req, res) => {
  const query = z.object({ status: z.nativeEnum(OrderStatus).optional(), zoneId: z.string().optional(), agentId: z.string().optional(), page: z.coerce.number().int().positive().default(1), limit: z.coerce.number().int().positive().max(100).default(25) }).parse(req.query);
  const where: Record<string, unknown> = {};
  if (req.auth!.role === Role.CUSTOMER) where.customerId = req.auth!.userId;
  if (req.auth!.role === Role.AGENT) where.assignedAgent = { is: { userId: req.auth!.userId } };
  if (query.status) where.status = query.status;
  if (query.agentId && req.auth!.role === Role.ADMIN) where.assignedAgentId = query.agentId;
  if (query.zoneId && req.auth!.role === Role.ADMIN) where.OR = [{ pickupZoneId: query.zoneId }, { dropZoneId: query.zoneId }];
  const [orders, total] = await prisma.$transaction([prisma.order.findMany({ where, include: detailInclude, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.limit, take: query.limit }), prisma.order.count({ where })]);
  res.json({ orders, pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } });
});

router.get('/:id', async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: String(req.params.id) }, include: { ...detailInclude, history: { include: { actor: { select: { id: true, name: true, role: true } } }, orderBy: { createdAt: 'asc' } }, assignmentHistory: { include: { agent: { include: { user: { select: { name: true } } } } }, orderBy: { createdAt: 'asc' } }, reschedules: { orderBy: { createdAt: 'asc' } } } });
  if (!order) throw new AppError(404, 'Order not found');
  const permitted = req.auth!.role === Role.ADMIN || order.customerId === req.auth!.userId || order.assignedAgent?.userId === req.auth!.userId;
  if (!permitted) throw new AppError(403, 'You do not have access to this order');
  res.json({ order });
});

router.post('/:id/assign', authorize(Role.ADMIN), validate(z.object({ agentId: z.string().cuid() })), async (req, res) => {
  const order = await assignOrder({ orderId: String(req.params.id), agentId: req.body.agentId, assignedById: req.auth!.userId, assignedByRole: req.auth!.role, method: AssignmentMethod.MANUAL });
  await notifyOrderStatus(order.customer, order);
  res.json({ order });
});

router.post('/:id/auto-assign', authorize(Role.ADMIN), async (req, res) => {
  const order = await assignOrder({ orderId: String(req.params.id), assignedById: req.auth!.userId, assignedByRole: req.auth!.role, method: AssignmentMethod.AUTO });
  await notifyOrderStatus(order.customer, order);
  res.json({ order });
});

router.patch('/:id/status', validate(statusSchema), async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: String(req.params.id) }, include: { assignedAgent: true } });
  if (!order) throw new AppError(404, 'Order not found');
  if (!canActorUpdateOrder(order, req.auth!)) throw new AppError(403, 'Only the assigned agent or an admin can update this order');
  if (req.body.override && req.auth!.role !== Role.ADMIN) throw new AppError(403, 'Only an admin can override a lifecycle transition');
  if (req.auth!.role === Role.AGENT && ![OrderStatus.PICKED_UP, OrderStatus.IN_TRANSIT, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED, OrderStatus.FAILED].includes(req.body.status)) throw new AppError(403, 'Agents can only report delivery execution statuses');
  const updated = await changeOrderStatus({ orderId: order.id, status: req.body.status, note: req.body.note, actorId: req.auth!.userId, actorRole: req.auth!.role, override: Boolean(req.body.override) });
  res.json({ order: updated });
});

router.post('/:id/reschedule', authorize(Role.CUSTOMER), validate(rescheduleSchema), async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: String(req.params.id) } });
  if (!order || order.customerId !== req.auth!.userId) throw new AppError(404, 'Failed order not found');
  if (order.status !== OrderStatus.FAILED) throw new AppError(409, 'Only a failed delivery can be rescheduled');
  await prisma.$transaction([
    prisma.rescheduleRequest.create({ data: { orderId: order.id, requestedById: req.auth!.userId, requestedFor: req.body.requestedFor, note: req.body.note } }),
    prisma.order.update({ where: { id: order.id }, data: { scheduledFor: req.body.requestedFor, attemptNumber: { increment: 1 }, assignedAgentId: null } }),
  ]);
  await changeOrderStatus({ orderId: order.id, status: OrderStatus.RESCHEDULED, note: `Customer requested ${req.body.requestedFor.toISOString()}`, actorId: req.auth!.userId, actorRole: Role.CUSTOMER });
  const reassigned = await assignOrder({ orderId: order.id, assignedById: req.auth!.userId, assignedByRole: req.auth!.role, method: AssignmentMethod.REASSIGNMENT });
  await notifyOrderStatus(reassigned.customer, reassigned);
  res.json({ order: reassigned });
});

export default router;
