import type { ResourceCategory, ResourceItem } from './types.ts';
import { RESOURCE_CATEGORIES } from './validation.ts';

export interface ResourceCategorySummary {
  category: ResourceCategory;
  total: number;
  allocated: number;
  available: number;
  utilizationPercent: number;
}

export function computeAvailableQuantity(totalQuantity: number, allocatedQuantity: number): number {
  const safeTotal = Math.max(0, Math.floor(totalQuantity));
  const safeAllocated = Math.max(0, Math.floor(allocatedQuantity));
  return Math.max(0, safeTotal - safeAllocated);
}

export function computeUtilizationPercent(totalQuantity: number, allocatedQuantity: number): number {
  if (totalQuantity <= 0) return 0;
  const clampedAllocated = Math.min(Math.max(0, allocatedQuantity), totalQuantity);
  return Math.round((clampedAllocated / totalQuantity) * 100);
}

export function summarizeResourcesByCategory(items: ResourceItem[]): ResourceCategorySummary[] {
  return RESOURCE_CATEGORIES.map((category: ResourceCategory) => {
    const matching = items.filter((item) => item.category === category);
    const total = matching.reduce((sum, item) => sum + Math.max(0, item.totalQuantity), 0);
    const allocated = matching.reduce(
      (sum, item) =>
        sum + Math.min(Math.max(0, item.allocatedQuantity), Math.max(0, item.totalQuantity)),
      0
    );
    const available = Math.max(0, total - allocated);
    return {
      category,
      total,
      allocated,
      available,
      utilizationPercent: computeUtilizationPercent(total, allocated),
    };
  });
}

export function computeTotalAvailableUnits(items: ResourceItem[]): number {
  return items.reduce(
    (sum, item) => sum + computeAvailableQuantity(item.totalQuantity, item.allocatedQuantity),
    0
  );
}
