import type {
  ConfidenceTier,
  DataAvailabilityStatus,
  EvidenceClassification,
  EvidenceVerificationStatus,
  RiskCategory,
} from '../shared/types.ts';

export function riskCategoryColorHex(cat: RiskCategory): string {
  switch (cat) {
    case 'VERY HIGH':
      return '#F05D5E';
    case 'HIGH':
      return '#F5A623';
    case 'MODERATE':
      return '#EAB308';
    case 'LOW':
      return '#22D3EE';
  }
}

export function RiskCategoryLabel({
  category,
  score,
}: {
  category: RiskCategory;
  score?: number;
}) {
  const colorMap: Record<RiskCategory, string> = {
    'VERY HIGH': 'text-[#F05D5E]',
    HIGH: 'text-[#F5A623]',
    MODERATE: 'text-amber-300',
    LOW: 'text-[#22D3EE]',
  };
  const dotMap: Record<RiskCategory, string> = {
    'VERY HIGH': 'bg-[#F05D5E]',
    HIGH: 'bg-[#F5A623]',
    MODERATE: 'bg-amber-300',
    LOW: 'bg-[#22D3EE]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wide whitespace-nowrap ${colorMap[category]}`}
    >
      <span className={`h-2 w-2 rounded-xs shrink-0 ${dotMap[category]}`} aria-hidden="true" />
      <span>{category}</span>
      {score !== undefined && (
        <span className="text-slate-400 tabular-nums">({score}/100)</span>
      )}
    </span>
  );
}

export function ClassificationLabel({
  classification,
}: {
  classification: EvidenceClassification;
}) {
  const map: Record<EvidenceClassification, string> = {
    Live: 'text-[#36C99A]',
    'Recently Updated': 'text-[#22D3EE]',
    Historical: 'text-slate-400',
    Simulated: 'text-[#F5A623] font-semibold',
    Demonstration: 'text-amber-300',
  };

  return (
    <span className={`font-mono text-[11px] uppercase tracking-wider font-medium whitespace-nowrap ${map[classification]}`}>
      {classification === 'Simulated' ? 'SIMULATED' : classification}
    </span>
  );
}

export function AvailabilityLabel({ status }: { status: DataAvailabilityStatus }) {
  const map: Record<DataAvailabilityStatus, string> = {
    Available: 'text-[#36C99A]',
    Partial: 'text-[#F5A623]',
    Unavailable: 'text-[#F05D5E]',
  };
  const dot: Record<DataAvailabilityStatus, string> = {
    Available: 'bg-[#36C99A]',
    Partial: 'bg-[#F5A623]',
    Unavailable: 'bg-[#F05D5E]',
  };

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${map[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dot[status]}`} aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function ConfidenceLabel({ tier }: { tier: ConfidenceTier }) {
  const map: Record<ConfidenceTier, string> = {
    High: 'text-[#36C99A]',
    Moderate: 'text-[#22D3EE]',
    Low: 'text-[#F5A623]',
    Insufficient: 'text-[#F05D5E] font-semibold',
  };
  return <span className={`text-xs font-medium whitespace-nowrap ${map[tier]}`}>{tier}</span>;
}

export function VerificationStatusLabel({ status }: { status: EvidenceVerificationStatus }) {
  const map: Record<EvidenceVerificationStatus, string> = {
    Corroborated: 'text-[#36C99A]',
    Unverified: 'text-[#F5A623]',
    Disputed: 'text-[#F05D5E]',
    Outdated: 'text-slate-400',
  };
  return <span className={`font-mono text-xs font-medium whitespace-nowrap ${map[status]}`}>{status}</span>;
}

const WORKFLOW_STAGES = [
  '1. Data Collection',
  '2. Evidence Verification',
  '3. Hazard Analysis',
  '4. Risk Assessment',
  '5. Infrastructure Impact',
  '6. Prioritization',
  '7. Scenario Lab',
] as const;

export function ProofLoopWorkflowBar({ activeStageIndex = 0 }: { activeStageIndex?: number }) {
  return (
    <div
      className="bg-[#111C2D] border border-[#23354F] rounded-md px-4 py-2.5 overflow-x-auto"
      aria-label="RESQ ProofLoop 7-Stage Analytical Workflow"
    >
      <div className="flex items-center justify-between gap-2 min-w-[760px]">
        {WORKFLOW_STAGES.map((stage, idx) => {
          const isCurrent = idx === activeStageIndex;
          const isPassed = idx < activeStageIndex;
          return (
            <div key={stage} className="flex items-center gap-2 flex-1">
              <div
                className={`text-xs font-medium tracking-tight whitespace-nowrap ${
                  isCurrent
                    ? 'text-[#22D3EE] font-semibold underline underline-offset-4 decoration-2 decoration-[#22D3EE]'
                    : isPassed
                      ? 'text-[#E8EEF5]'
                      : 'text-slate-400'
                }`}
              >
                {stage}
              </div>
              {idx < WORKFLOW_STAGES.length - 1 && (
                <span className="text-slate-600 text-xs select-none" aria-hidden="true">
                  →
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
