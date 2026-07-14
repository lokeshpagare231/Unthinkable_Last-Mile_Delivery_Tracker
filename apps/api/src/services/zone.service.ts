import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';

/** Resolves the longest active postal prefix so admins can model a city, district, or exact PIN. */
export async function resolveZone(postalCode: string) {
  const normalized = postalCode.replace(/\s/g, '').toUpperCase();
  const areas = await prisma.area.findMany({
    where: { active: true, zone: { active: true } },
    include: { zone: true },
  });
  const matches = areas
    .filter((area) => normalized.startsWith(area.postalCodePrefix.toUpperCase()))
    .sort((a, b) => b.postalCodePrefix.length - a.postalCodePrefix.length);
  if (!matches[0]) {
    throw new AppError(422, `No active service area covers postal code ${postalCode}`);
  }
  return { area: matches[0], zone: matches[0].zone };
}
