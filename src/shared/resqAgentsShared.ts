import type {
  AgentOutputCard,
  CooperatingAgentsReport,
  EvidenceVerificationSummary,
  InfrastructureImpactItem,
  PriorityLocationRank,
  ResqHazardType,
  ZoneRiskAssessment,
} from './types.ts';

export interface AgentSynthesisInput {
  hazard: ResqHazardType;
  verification: EvidenceVerificationSummary;
  zones: ZoneRiskAssessment[];
  infrastructure: InfrastructureImpactItem[];
  priorities: PriorityLocationRank[];
}

export function buildDeterministicAgentsReport(
  input: AgentSynthesisInput
): CooperatingAgentsReport {
  const { hazard, verification, zones, infrastructure, priorities } = input;
  const regionLabel =
    hazard === 'chennai-flood' ? 'Chennai Urban Flooding' : 'Nilgiris Landslides';
  const topZone = zones[0];
  const topPriority = priorities[0];
  const isolated = infrastructure.filter(
    (i) => i.accessibilityStatus === 'Potentially Isolated'
  );
  const constrained = infrastructure.filter(
    (i) => i.accessibilityStatus === 'Constrained'
  );

  const insufficient = !verification.sufficientEvidence;

  const agents: AgentOutputCard[] = [
    {
      agentNumber: 1,
      agentName: 'Agent 1 – Data Verification Agent',
      roleTitle: 'Source Reliability, Freshness & Coverage Auditor',
      summary: !insufficient
        ? `Evidence Verification Engine confirms ${verification.availableCount} available and ${verification.partialCount} partial feeds (${verification.overallConfidence} confidence, ${verification.overallQuality} quality) for ${regionLabel}.`
        : 'INSUFFICIENT EVIDENCE – RELIABLE ASSESSMENT NOT AVAILABLE. Critical live weather or elevation telemetry is missing.',
      findings: [
        `Available sources: ${verification.availableCount} · Partial: ${verification.partialCount} · Unavailable: ${verification.unavailableCount}.`,
        ...verification.missingOrOutdatedSummary.slice(0, 3),
      ],
      actionableGuidance:
        verification.recommendedVerificationActions[0] ??
        'Cross-verify municipal gauges and satellite bulletins.',
      groundedInputsUsed: verification.sources.map((s) => `${s.name} [${s.status}]`),
    },
    {
      agentNumber: 2,
      agentName: 'Agent 2 – Hazard Analysis Agent',
      roleTitle: 'Weighted Algorithm & Physical Driver Interpreter',
      summary: insufficient
        ? 'Hazard scoring withheld: INSUFFICIENT EVIDENCE – RELIABLE ASSESSMENT NOT AVAILABLE.'
        : topZone
          ? `${topZone.zone.name} ranks highest at ${topZone.compositeScore}/100 (${topZone.riskCategory}). ${
              hazard === 'chennai-flood'
                ? 'Rainfall accumulation alone does not confirm urban flooding without drainage depth.'
                : 'Terrain susceptibility never guarantees an imminent slope failure.'
            }`
          : 'No computed zone scores available.',
      findings: insufficient
        ? ['Hazard factor weights withheld until core meteorological and elevation telemetry is restored.']
        : topZone
          ? topZone.factors.map(
              (f) => `${f.label} (${f.weightPercent}% wt): ${f.rawMeasurement} -> +${f.weightedContribution} pts`
            )
          : ['Missing meteorological or DEM telemetry prevents factor decomposition.'],
      actionableGuidance: insufficient
        ? 'Restore live weather and elevation feeds before relying on automated susceptibility indices.'
        : hazard === 'chennai-flood'
          ? 'Monitor 24h stormwater intensity alongside low-lying marsh/river outfall levels.'
          : 'Track antecedent 7-day soil saturation against steep cut-slope corridors.',
      groundedInputsUsed: insufficient
        ? ['Withheld due to insufficient telemetry']
        : zones.slice(0, 3).map((z) => `${z.zone.name}: ${z.compositeScore}/100`),
    },
    {
      agentNumber: 3,
      agentName: 'Agent 3 – Infrastructure Impact Agent',
      roleTitle: 'OpenStreetMap Facilities & Road Dependency Analyst',
      summary: `Evaluated ${infrastructure.length} OpenStreetMap essential facilities: ${isolated.length} potentially isolated and ${constrained.length} access-constrained.`,
      findings: [
        isolated.length > 0
          ? `Potentially isolated facilities: ${isolated
              .slice(0, 3)
              .map((i) => `${i.facility.name} (${i.facility.category})`)
              .join('; ')}.`
          : 'Zero facilities flagged as isolated under current/simulated road status.',
        constrained.length > 0
          ? `${constrained.length} facilities lie inside HIGH/VERY HIGH susceptibility zones and face approach delays.`
          : 'No facilities currently inside HIGH/VERY HIGH hazard cores.',
      ],
      actionableGuidance:
        isolated.length > 0
          ? 'Verify alternate road detours via OSRM and confirm hospital generator/supply autonomy.'
          : 'Maintain open route checks along primary arterial/ghat corridors.',
      groundedInputsUsed: [
        `Total OSM Facilities: ${infrastructure.length}`,
        `Isolated: ${isolated.length}`,
        `Constrained: ${constrained.length}`,
      ],
    },
    {
      agentNumber: 4,
      agentName: 'Agent 4 – Response Planning Agent',
      roleTitle: 'Adaptive Prioritization & Human Advisory Planner',
      summary: insufficient
        ? 'Priority dispatch guidance withheld until missing meteorological/DEM feeds are verified.'
        : topPriority
          ? `Top Priority #1: ${topPriority.zoneName} (Priority ${topPriority.priorityScore}/100, ${topPriority.riskCategory}).`
          : 'No priority ranking generated.',
      findings: insufficient
        ? ['Verify missing evidence feeds directly through IMD / TNSDMA / CMWSSB / GSI channels before acting.']
        : priorities
            .slice(0, 3)
            .map((p) => `#${p.rank} ${p.zoneName} (${p.priorityScore}/100) — ${p.rationale}`),
      actionableGuidance: insufficient
        ? 'Human verification required: consult primary municipal and meteorological authorities.'
        : topPriority?.recommendedAdvisory ??
          'Decision support only: RESQ ProofLoop does not dispatch real rescue teams.',
      groundedInputsUsed: insufficient
        ? ['Withheld due to insufficient evidence']
        : priorities.slice(0, 3).map((p) => `#${p.rank} ${p.zoneName} (${p.priorityScore})`),
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    hazard,
    engineMode: 'deterministic-fallback',
    insufficientEvidenceTriggered: insufficient,
    agents,
    advisoryNotice:
      'Advisory decision support only. All 4 agents operate strictly on computed algorithm metrics and verified source metadata; RESQ ProofLoop does NOT dispatch real emergency teams.',
  };
}
