import {
  INITIAL_DEMO_EVIDENCE,
  INITIAL_DEMO_RESOURCES,
} from '../shared/tamilNaduData.ts';
import type {
  AuditLogEntry,
  EvidenceItem,
  ResourceItem,
  SimulatedScenarioInput,
} from '../shared/types.ts';

const KEYS = {
  evidence: 'resq_proofloop_evidence_v1',
  resources: 'resq_proofloop_resources_v1',
  audit: 'resq_proofloop_audit_v1',
  savedScenarios: 'resq_proofloop_scenarios_v1',
} as const;

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota or storage restriction errors silently in prototype mode
  }
}

export function loadEvidence(): EvidenceItem[] {
  return safeRead<EvidenceItem[]>(KEYS.evidence, INITIAL_DEMO_EVIDENCE);
}

export function saveEvidence(items: EvidenceItem[]): void {
  safeWrite(KEYS.evidence, items);
}

export function loadResources(): ResourceItem[] {
  return safeRead<ResourceItem[]>(KEYS.resources, INITIAL_DEMO_RESOURCES);
}

export function saveResources(items: ResourceItem[]): void {
  safeWrite(KEYS.resources, items);
}

export function loadSavedScenarios(): Array<{
  id: string;
  name: string;
  createdAt: string;
  input: SimulatedScenarioInput;
}> {
  return safeRead(KEYS.savedScenarios, []);
}

export function saveSavedScenarios(
  items: Array<{
    id: string;
    name: string;
    createdAt: string;
    input: SimulatedScenarioInput;
  }>
): void {
  safeWrite(KEYS.savedScenarios, items.slice(0, 20));
}

export function loadAuditTrail(): AuditLogEntry[] {
  return safeRead<AuditLogEntry[]>(KEYS.audit, [
    {
      id: 'audit-resq-init',
      timestamp: new Date().toISOString(),
      action: 'WORKSPACE_INITIALIZED',
      actor: 'Duty Analyst',
      target: 'RESQ ProofLoop (Chennai & Nilgiris)',
      details:
        'Loaded Chennai Flood & Nilgiris Landslide reference baselines and labeled demonstration items.',
    },
  ]);
}

export function saveAuditTrail(entries: AuditLogEntry[]): void {
  safeWrite(KEYS.audit, entries.slice(0, 200));
}

export function resetAllDemoState(): {
  evidence: EvidenceItem[];
  resources: ResourceItem[];
} {
  saveEvidence(INITIAL_DEMO_EVIDENCE);
  saveResources(INITIAL_DEMO_RESOURCES);
  return {
    evidence: INITIAL_DEMO_EVIDENCE,
    resources: INITIAL_DEMO_RESOURCES,
  };
}
