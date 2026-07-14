export type Role = 'CUSTOMER' | 'AGENT' | 'ADMIN';
export type Status = 'CREATED' | 'ASSIGNED' | 'PICKED_UP' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'FAILED' | 'RESCHEDULED' | 'CANCELLED';
export type User = { id: string; name: string; email: string; phone?: string | null; role: Role };
export type Order = {
  id: string; orderNumber: string; status: Status; quotedCharge: string | number; orderType: 'B2B' | 'B2C'; paymentType: 'PREPAID' | 'COD';
  pickupAddress: Address; dropAddress: Address; scheduledFor?: string | null; createdAt: string; failedReason?: string | null;
  pickupZone?: Zone; dropZone?: Zone; customer?: User; assignedAgent?: { id: string; user: User } | null;
  history?: Array<{ id: string; status: Status; note?: string | null; createdAt: string; actor?: Pick<User, 'name' | 'role'> | null }>;
  quoteSnapshot?: { actualWeightKg: number; volumetricWeightKg: number; chargeableWeightKg: number; charges: { baseCharge: number; weightCharge: number; codSurcharge: number; total: number }; rateCard: { name: string } };
};
export type Address = { line1: string; line2?: string; city: string; state: string; postalCode: string; contactName: string; contactPhone: string };
export type Zone = { id: string; code: string; name: string; active: boolean; areas?: Array<{ id: string; name: string; postalCodePrefix: string }>; _count?: { ratesFrom: number; ratesTo: number; coverage: number } };
export type Quote = { pickupZone: Pick<Zone, 'id' | 'code' | 'name'>; dropZone: Pick<Zone, 'id' | 'code' | 'name'>; actualWeightKg: number; volumetricWeightKg: number; chargeableWeightKg: number; rateCard: { id: string; name: string; baseCharge: number; perKgCharge: number; codSurcharge: number }; charges: { baseCharge: number; weightCharge: number; codSurcharge: number; total: number } };
export type RateCard = { id: string; name: string; orderType: 'B2B' | 'B2C'; minWeightKg: string | number; maxWeightKg?: string | number | null; baseCharge: string | number; perKgCharge: string | number; codSurcharge: string | number; active: boolean; pickupZone: Zone; dropZone: Zone };
