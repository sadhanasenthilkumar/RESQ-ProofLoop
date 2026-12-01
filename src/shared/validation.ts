import type {
  EvidenceCategory,
  EvidenceClassification,
  EvidenceVerificationStatus,
  ResourceCategory,
  ResqHazardType,
} from './types.ts';

export const RESQ_HAZARD_TYPES: readonly ResqHazardType[] = [
  'chennai-flood',
  'nilgiris-landslide',
] as const;

export const EVIDENCE_STATUSES: readonly EvidenceVerificationStatus[] = [
  'Unverified',
  'Corroborated',
  'Disputed',
  'Outdated',
] as const;

export const EVIDENCE_CATEGORIES: readonly EvidenceCategory[] = [
  'Field Observation',
  'Weather Telemetry',
  'Infrastructure Report',
  'Municipal Bulletin',
  'Satellite / SAR Reference',
  'Historical Record',
] as const;

export const EVIDENCE_CLASSIFICATIONS: readonly EvidenceClassification[] = [
  'Live',
  'Recently Updated',
  'Historical',
  'Simulated',
  'Demonstration',
] as const;

export const RESOURCE_CATEGORIES: readonly ResourceCategory[] = [
  'Medical teams',
  'Rescue teams',
  'Emergency vehicles',
  'Water supplies',
  'Food supplies',
  'Emergency kits',
] as const;

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function sanitizePlainText(input: string, maxLength = 1000): string {
  return input
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function validateSearchQuery(query: string): { valid: boolean; sanitized: string; error?: string } {
  const sanitized = sanitizePlainText(query, 100);
  if (sanitized.length < 2) {
    return {
      valid: false,
      sanitized,
      error: 'Enter at least 2 characters to search a sector or location.',
    };
  }
  return { valid: true, sanitized };
}

export function validateCoordinates(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export function validateEvidenceInput(input: {
  title: string;
  source: string;
  region: 'Chennai' | 'Nilgiris';
  category: EvidenceCategory;
  status: EvidenceVerificationStatus;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (sanitizePlainText(input.title, 160).length < 3) {
    errors.title = 'Evidence title must be at least 3 characters.';
  }
  if (sanitizePlainText(input.source, 120).length < 2) {
    errors.source = 'Specify the reporting source.';
  }
  if (input.region !== 'Chennai' && input.region !== 'Nilgiris') {
    errors.region = 'Select Chennai or Nilgiris.';
  }
  if (!EVIDENCE_CATEGORIES.includes(input.category)) {
    errors.category = 'Select a valid evidence category.';
  }
  if (!EVIDENCE_STATUSES.includes(input.status)) {
    errors.status = 'Select a valid verification status.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateResourceInput(input: {
  name: string;
  category: ResourceCategory;
  totalQuantity: number;
  allocatedQuantity: number;
  unit: string;
  location: string;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (sanitizePlainText(input.name, 120).length < 2) {
    errors.name = 'Resource name must be at least 2 characters.';
  }
  if (!RESOURCE_CATEGORIES.includes(input.category)) {
    errors.category = 'Select a valid resource category.';
  }
  if (!Number.isInteger(input.totalQuantity) || input.totalQuantity < 0) {
    errors.totalQuantity = 'Total quantity must be a non-negative whole number.';
  }
  if (!Number.isInteger(input.allocatedQuantity) || input.allocatedQuantity < 0) {
    errors.allocatedQuantity = 'Allocated quantity must be a non-negative whole number.';
  }
  if (
    Number.isInteger(input.totalQuantity) &&
    Number.isInteger(input.allocatedQuantity) &&
    input.allocatedQuantity > input.totalQuantity
  ) {
    errors.allocatedQuantity = 'Allocated quantity cannot exceed total quantity.';
  }
  if (sanitizePlainText(input.unit, 40).length < 1) {
    errors.unit = 'Specify a measurement unit (e.g., teams, units, kits).';
  }
  if (sanitizePlainText(input.location, 120).length < 2) {
    errors.location = 'Specify a staging location.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
