import { AssignmentMethod, AgentAvailability, OrderStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';

const ACTIVE_STATUSES = [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.IN_TRANSIT, OrderStatus.OUT_FOR_DELIVERY];
const ASSIGNABLE_STATUSES: OrderStatus[] = [OrderStatus.CREATED, OrderStatus.RESCHEDULED, OrderStatus.ASSIGNED];
const toNumber = (value: Prisma.Decimal | null) => value === null ? null : Number(value);
const radians = (degrees: number) => (degrees * Math.PI) / 180;
const distanceKm = (fromLat: number, fromLng: number, toLat: number, toLng: number) => {
  const dLat = radians(toLat - fromLat), dLng = radians(toLng - fromLng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(fromLat)) * Math.cos(radians(toLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export type AssignmentRequest = { orderId: string; assignedById?: string; assignedByRole?: Role; method: AssignmentMethod; agentId?: string };

/** Prefers an available agent who covers the pickup zone, then minimises travel and active workload. */
export async function assignOrder(request: AssignmentRequest) {
  const order = await prisma.order.findUnique({
    where: { id: request.orderId },
    include: { pickupZone: true, customer: true },
  });
  if (!order) throw new AppError(404, 'Order not found');
  if (!ASSIGNABLE_STATUSES.includes(order.status)) {
    throw new AppError(409, `Order cannot be assigned while ${order.status}`);
  }

  let selectedId = request.agentId;
  let score: number | undefined;
  let reason = request.agentId ? 'Selected manually by an administrator' : 'Lowest proximity and workload score';
  if (!selectedId) {
    const candidates = await prisma.agentProfile.findMany({
      where: { availability: AgentAvailability.AVAILABLE, coverage: { some: { zoneId: order.pickupZoneId } } },
      include: { coverage: true, assignedOrders: { where: { status: { in: ACTIVE_STATUSES } }, select: { id: true } } },
    });
    const pickupLat = toNumber(order.pickupZone.centroidLat);
    const pickupLng = toNumber(order.pickupZone.centroidLng);
    const ranked = candidates
      .filter((agent) => agent.assignedOrders.length < agent.maxActiveOrders)
      .map((agent) => {
        const lat = toNumber(agent.currentLatitude), lng = toNumber(agent.currentLongitude);
        const proximity = lat !== null && lng !== null && pickupLat !== null && pickupLng !== null
          ? distanceKm(lat, lng, pickupLat, pickupLng) : 25;
        const staleLocationPenalty = !agent.lastLocationAt || Date.now() - agent.lastLocationAt.getTime() > 30 * 60 * 1000 ? 10 : 0;
        return { agent, score: proximity + agent.assignedOrders.length * 15 + staleLocationPenalty };
      })
      .sort((a, b) => a.score - b.score);
    if (!ranked[0]) throw new AppError(409, 'No available agent covers the pickup zone');
    selectedId = ranked[0].agent.id;
    score = ranked[0].score;
  }

  const agent = await prisma.agentProfile.findUnique({
    where: { id: selectedId }, include: { user: true, coverage: true, assignedOrders: { where: { status: { in: ACTIVE_STATUSES } }, select: { id: true } } },
  });
  if (!agent || agent.availability === AgentAvailability.OFFLINE) throw new AppError(422, 'Selected agent is not available');
  if (!agent.coverage.some((zone) => zone.zoneId === order.pickupZoneId)) throw new AppError(422, 'Selected agent does not cover the pickup zone');
  if (agent.assignedOrders.length >= agent.maxActiveOrders) throw new AppError(409, 'Selected agent is at their active order limit');

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.order.update({
      where: { id: order.id }, data: { assignedAgentId: agent.id, status: OrderStatus.ASSIGNED, failedReason: null },
      include: { customer: true, createdBy: true, rateCard: true, assignedAgent: { include: { user: true } }, pickupZone: true, dropZone: true },
    });
    await tx.assignmentEvent.create({ data: { orderId: order.id, agentId: agent.id, assignedById: request.assignedById, method: request.method, score, reason } });
    await tx.statusHistory.create({ data: { orderId: order.id, status: OrderStatus.ASSIGNED, note: request.method === AssignmentMethod.AUTO ? 'Auto-assigned to the best eligible agent' : reason, actorId: request.assignedById, actorRole: request.assignedByRole ?? null } });
    if (agent.assignedOrders.length + 1 >= agent.maxActiveOrders) {
      await tx.agentProfile.update({ where: { id: agent.id }, data: { availability: AgentAvailability.BUSY } });
    }
    return updated;
  });
  if (order.assignedAgentId && order.assignedAgentId !== agent.id) await refreshAgentAvailability(order.assignedAgentId);
  return result;
}

export async function refreshAgentAvailability(agentId: string) {
  const agent = await prisma.agentProfile.findUnique({ where: { id: agentId }, include: { assignedOrders: { where: { status: { in: ACTIVE_STATUSES } }, select: { id: true } } } });
  if (agent && agent.availability !== AgentAvailability.OFFLINE && agent.assignedOrders.length < agent.maxActiveOrders) {
    await prisma.agentProfile.update({ where: { id: agentId }, data: { availability: AgentAvailability.AVAILABLE } });
  }
}
