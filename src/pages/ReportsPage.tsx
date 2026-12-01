import { CheckCircle2, ClipboardCheck, Download, Printer, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AgentPipelinePanel } from '../components/AgentPipelinePanel.tsx';
import { RiskCategoryLabel } from '../components/StatusIndicators.tsx';
import { INSUFFICIENT_EVIDENCE_MESSAGE, verifyAssessmentEvidence } from '../shared/resqEngine.ts';
import { TAMIL_NADU_HISTORICAL_VALIDATION_SET } from '../shared/tamilNaduData.ts';
import type {
  AuditLogEntry,
  CooperatingAgentsReport,
  EvidenceVerificationSummary,
  InfrastructureImpactItem,
  PriorityLocationRank,
  ResqHazardType,
  ScenarioComparisonResult,
  ZoneRiskAssessment,
} from '../shared/types.ts';
import { evaluateValidationDataset } from '../shared/validationMetrics.ts';

interface ReportsPageProps {
  selectedAgentHazard: ResqHazardType;
  onSelectAgentHazard: (h: ResqHazardType) => void;
  agentReport: CooperatingAgentsReport;
  isLoadingGemini: boolean;
  geminiConfigured: boolean;
  geminiError: string | null;
  onRunGeminiAgents: () => void;
  chennaiVerification: EvidenceVerificationSummary;
  nilgirisVerification: EvidenceVerificationSummary;
  chennaiZones: ZoneRiskAssessment[];
  nilgirisZones: ZoneRiskAssessment[];
  chennaiInfra: InfrastructureImpactItem[];
  nilgirisInfra: InfrastructureImpactItem[];
  combinedPriorities: PriorityLocationRank[];
  activeScenario: ScenarioComparisonResult | null;
  auditTrail: AuditLogEntry[];
}

export function ReportsPage({
  selectedAgentHazard,
  onSelectAgentHazard,
  agentReport,
  isLoadingGemini,
  geminiConfigured,
  geminiError,
  onRunGeminiAgents,
  chennaiVerification,
  nilgirisVerification,
  chennaiZones,
  nilgirisZones,
  chennaiInfra,
  nilgirisInfra,
  combinedPriorities,
  activeScenario,
  auditTrail,
}: ReportsPageProps) {
  const [simulateMissingTest, setSimulateMissingTest] = useState(false);

  const isChennai = selectedAgentHazard === 'chennai-flood';
  const activeVerification = isChennai ? chennaiVerification : nilgirisVerification;
  const activeZones = isChennai ? chennaiZones : nilgirisZones;
  const activeInfra = isChennai ? chennaiInfra : nilgirisInfra;
  const topZone = activeZones[0];

  const benchmarkReport = useMemo(
    () => evaluateValidationDataset(TAMIL_NADU_HISTORICAL_VALIDATION_SET, 0.7, true),
    []
  );

  const missingDataGuardrailTest = useMemo(() => verifyAssessmentEvidence([], false, false), []);

  function handleDownloadJsonReport() {
    const payload = {
      generatedAt: new Date().toISOString(),
      platform: 'RESQ ProofLoop',
      selectedRegion: isChennai
        ? 'Chennai, Tamil Nadu, India'
        : 'The Nilgiris, Tamil Nadu, India',
      hazardCategory: selectedAgentHazard,
      evidenceVerification: activeVerification,
      zoneAssessments: activeZones,
      infrastructureSummary: {
        totalOsmFacilities: activeInfra.length,
        accessible: activeInfra.filter((i) => i.accessibilityStatus === 'Accessible').length,
        constrained: activeInfra.filter((i) => i.accessibilityStatus === 'Constrained').length,
        potentiallyIsolated: activeInfra.filter(
          (i) => i.accessibilityStatus === 'Potentially Isolated'
        ).length,
      },
      priorityQueue: combinedPriorities.filter((p) => p.hazard === selectedAgentHazard),
      simulationResults: activeScenario ?? 'No active simulation run.',
      cooperatingAgents: agentReport,
      historicalValidation: benchmarkReport,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resq-proofloop-${selectedAgentHazard}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      {/* Header Controls + Download & Print */}
      <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print-surface">
        <div>
          <h1 className="font-display font-bold text-base text-[#E8EEF5]">
            Operational Assessment Reports
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Generated strictly from live telemetry, OSM infrastructure nodes, and active simulation
            states.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => onSelectAgentHazard('chennai-flood')}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${
              isChennai
                ? 'bg-[#22D3EE] text-[#0B1220]'
                : 'bg-[#18263A] text-slate-300 border border-[#273B59]'
            }`}
          >
            Chennai Floods
          </button>
          <button
            type="button"
            onClick={() => onSelectAgentHazard('nilgiris-landslide')}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${
              !isChennai
                ? 'bg-[#22D3EE] text-[#0B1220]'
                : 'bg-[#18263A] text-slate-300 border border-[#273B59]'
            }`}
          >
            Nilgiris Landslides
          </button>
          <button
            type="button"
            onClick={handleDownloadJsonReport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#18263A] hover:bg-[#20324B] border border-[#273B59] text-xs font-semibold text-[#22D3EE]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download JSON</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#18263A] hover:bg-[#20324B] border border-[#273B59] text-xs font-semibold text-slate-200"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print PDF</span>
          </button>
        </div>
      </div>

      {/* Executive Summary Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 print-surface">
        <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5">
          <div className="text-[11px] text-slate-400">Selected Region &amp; Hazard</div>
          <div className="text-xs font-semibold text-[#E8EEF5] mt-1">
            {isChennai ? 'Chennai · Urban Flooding' : 'The Nilgiris · Landslides'}
          </div>
        </div>
        <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5">
          <div className="text-[11px] text-slate-400">Peak Computed Risk</div>
          <div className="mt-1">
            {topZone && (
              <RiskCategoryLabel category={topZone.riskCategory} score={topZone.compositeScore} />
            )}
          </div>
        </div>
        <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5">
          <div className="text-[11px] text-slate-400">Confidence &amp; Gaps</div>
          <div className="font-mono text-xs font-semibold text-[#22D3EE] mt-1">
            {activeVerification.overallConfidence} ({activeVerification.availableCount} avail ·{' '}
            {activeVerification.unavailableCount} unavail)
          </div>
        </div>
        <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5">
          <div className="text-[11px] text-slate-400">OSM Infrastructure Impact</div>
          <div className="font-mono text-xs text-slate-200 mt-1">
            {activeInfra.length} facilities ·{' '}
            <span className="text-[#F5A623]">
              {activeInfra.filter((i) => i.accessibilityStatus !== 'Accessible').length} constrained/isolated
            </span>
          </div>
        </div>
      </div>

      {/* 4 Cooperating AI Agents */}
      <AgentPipelinePanel
        hazard={selectedAgentHazard}
        report={agentReport}
        isLoadingGemini={isLoadingGemini}
        geminiConfigured={geminiConfigured}
        geminiError={geminiError}
        onRunGeminiAgents={onRunGeminiAgents}
      />

      {/* Simulation Results Summary if active */}
      {activeScenario && (
        <section className="bg-[#111C2D] border border-[#F5A623]/50 rounded-md p-4 space-y-2 print-surface">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold text-[#F5A623]">
              Active Scenario Lab Result (SIMULATED)
            </span>
            <span className="font-mono text-[#F5A623]">
              {activeScenario.targetSimulated.zone.name}
            </span>
          </div>
          <div className="text-xs text-slate-300 font-mono">
            Baseline {activeScenario.targetBaseline.compositeScore}/100 → SIMULATED{' '}
            {activeScenario.targetSimulated.compositeScore}/100 ({activeScenario.scoreDelta >= 0 ? '+' : ''}
            {activeScenario.scoreDelta} pts) · +{activeScenario.newlyIsolatedCount} newly isolated
            facilities.
          </div>
        </section>
      )}

      {/* Priority Queue & Risk Factors */}
      <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3 print-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#20324B] pb-2">
          <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
            Response Prioritization (Baseline Live Telemetry) &amp; Confidence Limitations
          </h2>
          <span className="font-mono text-[10px] text-slate-400">
            55% Hazard · 25% Exposed Pop · 20% Access Constraint
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#20324B] text-slate-400">
                <th className="py-2 pr-2">Rank</th>
                <th className="py-2 px-2">Sector / Zone</th>
                <th className="py-2 px-2">Priority Index</th>
                <th className="py-2 px-2">Hazard Score</th>
                <th className="py-2 pl-2">Advisory Guidance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2E46]">
              {combinedPriorities
                .filter((p) => p.hazard === selectedAgentHazard)
                .map((p) => (
                  <tr key={p.zoneId}>
                    <td className="py-2 pr-2 font-mono font-bold text-[#22D3EE]">#{p.rank}</td>
                    <td className="py-2 px-2 font-medium text-[#E8EEF5]">{p.zoneName}</td>
                    <td className="py-2 px-2 font-mono text-[#E8EEF5] tabular-nums">
                      {p.priorityScore}/100
                    </td>
                    <td className="py-2 px-2">
                      <RiskCategoryLabel category={p.riskCategory} score={p.hazardScore} />
                    </td>
                    <td className="py-2 pl-2 text-slate-300">{p.recommendedAdvisory}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <div className="bg-[#18263A] border border-[#23354F] rounded p-3 text-xs text-slate-300 space-y-1">
          <div className="font-semibold text-[#F5A623]">Documented Confidence Limitations:</div>
          {activeVerification.missingOrOutdatedSummary.map((m, idx) => (
            <div key={idx}>· {m}</div>
          ))}
        </div>
      </section>

      {/* Historical Benchmark Validation & Missing Data Self-Test */}
      <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3 print-surface">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#20324B] pb-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#22D3EE]" />
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
              Historical Benchmark Validation (Chennai &amp; Nilgiris n=20 Holdout)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setSimulateMissingTest((v) => !v)}
            className="px-2.5 py-1 rounded bg-[#18263A] border border-[#273B59] text-xs text-slate-200 hover:border-[#22D3EE] no-print"
          >
            {simulateMissingTest ? 'Hide Missing-Evidence Test' : 'Verify Missing-Evidence Guardrail'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs font-mono">
          <div className="bg-[#18263A] rounded p-2.5">
            <div className="text-[10px] text-slate-400">Split</div>
            <div className="font-bold text-[#E8EEF5] tabular-nums">
              {benchmarkReport.trainCount} / {benchmarkReport.testCount}
            </div>
          </div>
          <div className="bg-[#18263A] rounded p-2.5">
            <div className="text-[10px] text-slate-400">Precision</div>
            <div className="font-bold text-[#22D3EE] tabular-nums">{benchmarkReport.precision}</div>
          </div>
          <div className="bg-[#18263A] rounded p-2.5">
            <div className="text-[10px] text-slate-400">Recall</div>
            <div className="font-bold text-[#22D3EE] tabular-nums">{benchmarkReport.recall}</div>
          </div>
          <div className="bg-[#18263A] rounded p-2.5">
            <div className="text-[10px] text-slate-400">F1 Score</div>
            <div className="font-bold text-[#36C99A] tabular-nums">{benchmarkReport.f1Score}</div>
          </div>
          <div className="bg-[#18263A] rounded p-2.5">
            <div className="text-[10px] text-slate-400">MAE / RMSE</div>
            <div className="font-bold text-[#E8EEF5] tabular-nums">
              {benchmarkReport.mae} / {benchmarkReport.rmse}
            </div>
          </div>
          <div className="bg-[#18263A] rounded p-2.5">
            <div className="text-[10px] text-slate-400">Brier</div>
            <div className="font-bold text-[#E8EEF5] tabular-nums">{benchmarkReport.brierScore}</div>
          </div>
        </div>

        {simulateMissingTest && (
          <div className="bg-[#F05D5E]/15 border border-[#F05D5E]/50 rounded p-3 flex items-start gap-2 text-xs">
            <ShieldAlert className="w-4 h-4 text-[#F05D5E] shrink-0 mt-0.5" />
            <div>
              <div className="font-mono font-bold text-[#F05D5E]">
                {missingDataGuardrailTest.insufficientBannerText ?? INSUFFICIENT_EVIDENCE_MESSAGE}
              </div>
              <div className="text-slate-300 mt-0.5">
                Verified: empty meteorological &amp; DEM inputs return Confidence={missingDataGuardrailTest.overallConfidence}.
              </div>
            </div>
          </div>
        )}

        <div className="text-xs text-slate-400 flex items-center gap-2 pt-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#36C99A]" />
          <span>Audit Log entries recorded this session: {auditTrail.length}</span>
        </div>
      </section>
    </div>
  );
}
