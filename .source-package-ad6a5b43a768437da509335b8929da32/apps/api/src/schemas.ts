import { AgentAvailability, OrderStatus, OrderType, PaymentType } from '@prisma/client';
import { z } from 'zod';

export const addressSchema = z.object({
  line1: z.string().min(3), line2: z.string().optional(), city: z.string().min(2), state: z.string().min(2),
  postalCode: z.string().min(3).max(12), contactName: z.string().min(2), contactPhone: z.string().min(7),
});
export const packageSchema = z.object({
  lengthCm: z.coerce.number().positive().max(500), breadthCm: z.coerce.number().positive().max(500), heightCm: z.coerce.number().positive().max(500), actualWeightKg: z.coerce.number().positive().max(1000),
});
export const quoteSchema = z.object({
  pickupAddress: addressSchema, dropAddress: addressSchema, package: packageSchema,
  orderType: z.nativeEnum(OrderType), paymentType: z.nativeEnum(PaymentType),
});
export const createOrderSchema = quoteSchema.extend({ customerId: z.string().cuid().optional(), autoAssign: z.boolean().default(false), scheduledFor: z.coerce.date().optional() });
export const statusSchema = z.object({ status: z.nativeEnum(OrderStatus), note: z.string().trim().max(500).optional(), override: z.boolean().optional() });
export const rescheduleSchema = z.object({ requestedFor: z.coerce.date().refine((date) => date > new Date(), 'New date must be in the future'), note: z.string().trim().max(500).optional() });
export const zoneSchema = z.object({ code: z.string().trim().toUpperCase().min(2).max(16), name: z.string().trim().min(2), centroidLat: z.coerce.number().min(-90).max(90).optional(), centroidLng: z.coerce.number().min(-180).max(180).optional(), active: z.boolean().optional() });
export const areaSchema = z.object({ zoneId: z.string().cuid(), name: z.string().trim().min(2), postalCodePrefix: z.string().trim().min(2).max(12), latitude: z.coerce.number().min(-90).max(90).optional(), longitude: z.coerce.number().min(-180).max(180).optional(), active: z.boolean().optional() });
const rateCardFields = z.object({
  name: z.string().trim().min(2), pickupZoneId: z.string().cuid(), dropZoneId: z.string().cuid(), orderType: z.nativeEnum(OrderType),
  minWeightKg: z.coerce.number().min(0), maxWeightKg: z.coerce.number().positive().optional().nullable(), baseCharge: z.coerce.number().min(0), perKgCharge: z.coerce.number().min(0), codSurcharge: z.coerce.number().min(0), activeFrom: z.coerce.date().optional(), activeTo: z.coerce.date().optional().nullable(), active: z.boolean().optional(),
});
export const rateCardSchema = rateCardFields.refine((data) => !data.maxWeightKg || data.maxWeightKg >= data.minWeightKg, { message: 'Max weight must be at least min weight' });
export const rateCardPatchSchema = rateCardFields.partial().refine((data) => !data.maxWeightKg || data.minWeightKg === undefined || data.maxWeightKg >= data.minWeightKg, { message: 'Max weight must be at least min weight' });
export const agentLocationSchema = z.object({ latitude: z.coerce.number().min(-90).max(90), longitude: z.coerce.number().min(-180).max(180), availability: z.nativeEnum(AgentAvailability).optional() });
