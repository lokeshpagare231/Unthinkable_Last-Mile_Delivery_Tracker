import { PrismaClient, OrderType, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('Demo@12345', 12);
  const admin = await prisma.user.upsert({ where: { email: 'admin@routeflow.test' }, update: {}, create: { name: 'RouteFlow Admin', email: 'admin@routeflow.test', phone: '+919000000001', role: Role.ADMIN, passwordHash } });
  const customer = await prisma.user.upsert({ where: { email: 'customer@routeflow.test' }, update: {}, create: { name: 'Aisha Customer', email: 'customer@routeflow.test', phone: '+919000000002', role: Role.CUSTOMER, passwordHash } });
  const north = await prisma.zone.upsert({ where: { code: 'NORTH' }, update: {}, create: { code: 'NORTH', name: 'North Mumbai', centroidLat: 19.1197, centroidLng: 72.8468 } });
  const south = await prisma.zone.upsert({ where: { code: 'SOUTH' }, update: {}, create: { code: 'SOUTH', name: 'South Mumbai', centroidLat: 18.9352, centroidLng: 72.8274 } });
  await prisma.area.upsert({ where: { postalCodePrefix: '4000' }, update: { zoneId: north.id }, create: { zoneId: north.id, name: 'North Mumbai service area', postalCodePrefix: '4000' } });
  await prisma.area.upsert({ where: { postalCodePrefix: '40000' }, update: { zoneId: south.id }, create: { zoneId: south.id, name: 'South Mumbai service area', postalCodePrefix: '40000' } });
  const rateData = [
    { name: 'North intra B2C', pickupZoneId: north.id, dropZoneId: north.id, orderType: OrderType.B2C, minWeightKg: 0, baseCharge: 45, perKgCharge: 14, codSurcharge: 25 },
    { name: 'North to South B2C', pickupZoneId: north.id, dropZoneId: south.id, orderType: OrderType.B2C, minWeightKg: 0, baseCharge: 70, perKgCharge: 18, codSurcharge: 30 },
    { name: 'South to North B2C', pickupZoneId: south.id, dropZoneId: north.id, orderType: OrderType.B2C, minWeightKg: 0, baseCharge: 70, perKgCharge: 18, codSurcharge: 30 },
    { name: 'South intra B2C', pickupZoneId: south.id, dropZoneId: south.id, orderType: OrderType.B2C, minWeightKg: 0, baseCharge: 45, perKgCharge: 14, codSurcharge: 25 },
    { name: 'North intra B2B', pickupZoneId: north.id, dropZoneId: north.id, orderType: OrderType.B2B, minWeightKg: 0, baseCharge: 55, perKgCharge: 11, codSurcharge: 40 },
    { name: 'North to South B2B', pickupZoneId: north.id, dropZoneId: south.id, orderType: OrderType.B2B, minWeightKg: 0, baseCharge: 85, perKgCharge: 15, codSurcharge: 45 },
    { name: 'South to North B2B', pickupZoneId: south.id, dropZoneId: north.id, orderType: OrderType.B2B, minWeightKg: 0, baseCharge: 85, perKgCharge: 15, codSurcharge: 45 },
    { name: 'South intra B2B', pickupZoneId: south.id, dropZoneId: south.id, orderType: OrderType.B2B, minWeightKg: 0, baseCharge: 55, perKgCharge: 11, codSurcharge: 40 },
  ];
  for (const card of rateData) {
    const existing = await prisma.rateCard.findFirst({ where: { pickupZoneId: card.pickupZoneId, dropZoneId: card.dropZoneId, orderType: card.orderType, minWeightKg: 0 } });
    if (!existing) await prisma.rateCard.create({ data: card });
  }
  const agentUser = await prisma.user.upsert({ where: { email: 'agent@routeflow.test' }, update: {}, create: { name: 'Ravi Rider', email: 'agent@routeflow.test', phone: '+919000000003', role: Role.AGENT, passwordHash } });
  await prisma.agentProfile.upsert({ where: { userId: agentUser.id }, update: { availability: 'AVAILABLE', currentLatitude: 19.0896, currentLongitude: 72.8656, lastLocationAt: new Date() }, create: { userId: agentUser.id, availability: 'AVAILABLE', currentLatitude: 19.0896, currentLongitude: 72.8656, lastLocationAt: new Date(), coverage: { create: [{ zoneId: north.id }, { zoneId: south.id }] } } });
  console.log(`Seeded demo accounts: ${admin.email}, ${customer.email}, ${agentUser.email} — password: Demo@12345`);
}

main().catch((error) => { console.error(error); process.exit(1); }).finally(() => prisma.$disconnect());
