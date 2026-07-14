import { OrderStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { notifyOrderStatus } from './notification.service.js';
import { refreshAgentAvailability } from './assignment.service.js';

const transitions: Partial<Record<OrderStatus, OrderStatus[]>> = {
  CREATED: [OrderStatus.ASSIGNED, OrderStatus.CANCELLED],
  ASSIGNED: [OrderStatus.PICKED_UP, OrderStatus.CANCELLED],
  PICKED_UP: [OrderStatus.IN_TRANSIT],
  IN_TRANSIT: [OrderStatus.OUT_FOR_DELIVERY],
  OUT_FOR_DELIVERY: [OrderStatus.DELIVERED, OrderStatus.FAILED],
  FAILED: [OrderStatus.RESCHEDULED],
  RESCHEDULED: [OrderStatus.ASSIGNED, OrderStatus.CANCELLED],
};
const TERMINAL_STATUSES: OrderStatus[] = [OrderStatus.DELIVERED, OrderStatus.FAILED, OrderStatus.CANCELLED];

export async function changeOrderStatus(input: { orderId: string; status: OrderStatus; actorId: string; actorRole: Role; note?: string; override?: boolean }) {
  const order = await prisma.order.findUnique({ where: { id: input.orderId }, include: { customer: true } });
  if (!order) throw new AppError(404, 'Order not found');
  if (!input.override && !transitions[order.status]?.includes(input.status)) {
    throw new AppError(409, `Invalid status transition: ${order.status} → ${input.status}`);
  }
  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.order.update({
      where: { id: order.id },
      data: {
        status: input.status,
        failedReason: input.status === OrderStatus.FAILED ? input.note ?? 'No reason supplied' : undefined,
        deliveredAt: input.status === OrderStatus.DELIVERED ? new Date() : undefined,
      },
      include: { customer: true, assignedAgent: { include: { user: true } }, pickupZone: true, dropZone: true },
    });
    await tx.statusHistory.create({ data: { orderId: order.id, status: input.status, note: input.note, actorId: input.actorId, actorRole: input.actorRole, metadata: input.override ? { overridden: true } : undefined } });
    return saved;
  });
  if (TERMINAL_STATUSES.includes(updated.status) && updated.assignedAgentId) {
    await refreshAgentAvailability(updated.assignedAgentId);
  }
  await notifyOrderStatus(updated.customer, updated);
  return updated;
}

export function canActorUpdateOrder(order: { assignedAgent: { userId: string } | null }, actor: { userId: string; role: Role }) {
  return actor.role === Role.ADMIN || (actor.role === Role.AGENT && order.assignedAgent?.userId === actor.userId);
}
