import type { EvidenceItem, EvidenceVerificationStatus } from './types.ts';

export interface EvidenceLedgerSummary {
  total: number;
  corroborated: number;
  unverified: number;
  disputed: number;
  outdated: number;
  corroborationRatePercent: number;
  isReliableBase: boolean;
}

export function summarizeEvidenceVerification(items: EvidenceItem[]): EvidenceLedgerSummary {
  const total = items.length;
  const corroborated = items.filter((e) => e.status === 'Corroborated').length;
  const unverified = items.filter((e) => e.status === 'Unverified').length;
  const disputed = items.filter((e) => e.status === 'Disputed').length;
  const outdated = items.filter((e) => e.status === 'Outdated').length;

  const corroborationRatePercent = total > 0 ? Math.round((corroborated / total) * 100) : 0;
  const isReliableBase = corroborated > 0 && disputed === 0;

  return {
    total,
    corroborated,
    unverified,
    disputed,
    outdated,
    corroborationRatePercent,
    isReliableBase,
  };
}

export function isActionableEvidenceStatus(status: EvidenceVerificationStatus): boolean {
  return status === 'Corroborated';
}
