import { describe, expect, it } from 'vitest';
import { calculateRateMath } from './rate-math.js';

describe('rate calculation math', () => {
  it('uses volumetric weight when it is higher and applies COD exactly once', () => {
    const quote = calculateRateMath({ lengthCm: 50, breadthCm: 40, heightCm: 30, actualWeightKg: 8, baseCharge: 40, perKgCharge: 12.5, codSurcharge: 30, isCod: true });
    expect(quote).toEqual({ volumetricWeightKg: 12, chargeableWeightKg: 12, weightCharge: 150, codSurcharge: 30, total: 220 });
  });

  it('uses actual weight for prepaid packages when it is higher', () => {
    const quote = calculateRateMath({ lengthCm: 20, breadthCm: 20, heightCm: 20, actualWeightKg: 3, baseCharge: 50, perKgCharge: 10, codSurcharge: 25, isCod: false });
    expect(quote).toEqual({ volumetricWeightKg: 1.6, chargeableWeightKg: 3, weightCharge: 30, codSurcharge: 0, total: 80 });
  });
});
