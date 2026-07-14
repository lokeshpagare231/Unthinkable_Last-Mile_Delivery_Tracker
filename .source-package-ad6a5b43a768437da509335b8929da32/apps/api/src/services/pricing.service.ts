import { OrderType, PaymentType, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { resolveZone } from './zone.service.js';
import { calculateRateMath } from './rate-math.js';

export type QuoteInput = {
  pickupPostalCode: string;
  dropPostalCode: string;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  actualWeightKg: number;
  orderType: OrderType;
  paymentType: PaymentType;
};

const kg = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;

/** Single source of truth for price previews and persisted orders; no rate is hard-coded. */
export async function calculateQuote(input: QuoteInput) {
  const [pickup, drop] = await Promise.all([
    resolveZone(input.pickupPostalCode),
    resolveZone(input.dropPostalCode),
  ]);
  const preliminary = calculateRateMath({ ...input, baseCharge: 0, perKgCharge: 0, codSurcharge: 0, isCod: false });
  const volumetricWeightKg = preliminary.volumetricWeightKg;
  const chargeableWeightKg = preliminary.chargeableWeightKg;
  const now = new Date();

  const rateCard = await prisma.rateCard.findFirst({
    where: {
      pickupZoneId: pickup.zone.id,
      dropZoneId: drop.zone.id,
      orderType: input.orderType,
      active: true,
      activeFrom: { lte: now },
      AND: [
        { minWeightKg: { lte: chargeableWeightKg } },
        { OR: [{ maxWeightKg: null }, { maxWeightKg: { gte: chargeableWeightKg } }] },
        { OR: [{ activeTo: null }, { activeTo: { gte: now } }] },
      ],
    },
    orderBy: { minWeightKg: 'desc' },
  });
  if (!rateCard) {
    throw new AppError(422, `No active ${input.orderType} rate card matches ${pickup.zone.code} → ${drop.zone.code} at ${chargeableWeightKg} kg`);
  }

  const baseCharge = Number(rateCard.baseCharge);
  const pricing = calculateRateMath({ ...input, baseCharge, perKgCharge: Number(rateCard.perKgCharge), codSurcharge: Number(rateCard.codSurcharge), isCod: input.paymentType === PaymentType.COD });

  return {
    pickupZone: { id: pickup.zone.id, code: pickup.zone.code, name: pickup.zone.name },
    dropZone: { id: drop.zone.id, code: drop.zone.code, name: drop.zone.name },
    rateCard: {
      id: rateCard.id,
      name: rateCard.name,
      baseCharge,
      perKgCharge: Number(rateCard.perKgCharge),
      codSurcharge: Number(rateCard.codSurcharge),
    },
    actualWeightKg: kg(input.actualWeightKg),
    volumetricWeightKg,
    chargeableWeightKg: kg(chargeableWeightKg),
    charges: { baseCharge, weightCharge: pricing.weightCharge, codSurcharge: pricing.codSurcharge, total: pricing.total },
    calculation: 'volumetric = L × B × H ÷ 5000; chargeable = max(actual, volumetric); total = base + (chargeable × per-kg) + COD surcharge',
  };
}

export function quoteToSnapshot(quote: Awaited<ReturnType<typeof calculateQuote>>) {
  return JSON.parse(JSON.stringify(quote)) as Prisma.InputJsonValue;
}
