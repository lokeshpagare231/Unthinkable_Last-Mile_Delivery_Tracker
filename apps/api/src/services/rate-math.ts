export type RateMathInput = { lengthCm: number; breadthCm: number; heightCm: number; actualWeightKg: number; baseCharge: number; perKgCharge: number; codSurcharge: number; isCod: boolean };
const round = (value: number, digits: number) => Math.round((value + Number.EPSILON) * 10 ** digits) / 10 ** digits;

export function calculateRateMath(input: RateMathInput) {
  const volumetricWeightKg = round((input.lengthCm * input.breadthCm * input.heightCm) / 5000, 3);
  const chargeableWeightKg = round(Math.max(input.actualWeightKg, volumetricWeightKg), 3);
  const weightCharge = round(chargeableWeightKg * input.perKgCharge, 2);
  const appliedCodSurcharge = input.isCod ? input.codSurcharge : 0;
  return {
    volumetricWeightKg,
    chargeableWeightKg,
    weightCharge,
    codSurcharge: appliedCodSurcharge,
    total: round(input.baseCharge + weightCharge + appliedCodSurcharge, 2),
  };
}
