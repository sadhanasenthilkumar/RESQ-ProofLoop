import { Bot, Cpu, ShieldAlert, Sparkles } from 'lucide-react';
import type { CooperatingAgentsReport, ResqHazardType } from '../shared/types.ts';

interface AgentPipelinePanelProps {
  hazard: ResqHazardType;
  report: CooperatingAgentsReport;
  isLoadingGemini: boolean;
  geminiConfigured: boolean;
  geminiError: string | null;
  onRunGeminiAgents: () => void;
}

export function AgentPipelinePanel({
  hazard,
  report,
  isLoadingGemini,
  geminiConfigured,
  geminiError,
  onRunGeminiAgents,
}: AgentPipelinePanelProps) {
  const hazardName =
    hazard === 'chennai-flood' ? 'Chennai Urban Flooding' : 'Nilgiris Landslides';

  return (
    <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#20324B] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#22D3EE]" />
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
              4-Agent Analytical Synthesis — {hazardName}
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Active Mode:{' '}
            <span className="font-mono text-[#22D3EE]">
              {report.engineMode === 'gemini-cooperating-agents'
                ? `Gemini Cooperating Agents (${report.modelUsed ?? 'gemini-4-hydrogen'})`
                : 'Deterministic 4-Agent Engine'}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onRunGeminiAgents}
          disabled={isLoadingGemini || !geminiConfigured}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-[#22D3EE] hover:bg-cyan-300 disabled:opacity-50 text-[#0B1220] text-xs font-bold transition-colors shrink-0 whitespace-nowrap"
        >
          {isLoadingGemini ? (
            <>
              <Cpu className="w-3.5 h-3.5 animate-spin" />
              <span>Running Gemini Agents...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {geminiConfigured ? 'Run Gemini 4-Agent Synthesis' : 'Gemini Key Not Configured'}
              </span>
            </>
          )}
        </button>
      </div>

      {geminiError && (
        <div className="bg-[#F5A623]/15 border border-[#F5A623]/50 rounded p-2.5 text-xs text-[#F5A623]">
          {geminiError} Showing deterministic synthesis instead.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {report.agents.map((agent) => (
          <div
            key={agent.agentNumber}
            className="border border-[#23354F] rounded-md p-3.5 bg-[#18263A] space-y-2 flex flex-col justify-between"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-semibold text-xs text-[#E8EEF5]">
                  {agent.agentName}
                </span>
                <span className="font-mono text-[11px] text-[#22D3EE]">
                  {agent.agentNumber}/4
                </span>
              </div>
              <div className="text-[11px] text-slate-400">{agent.roleTitle}</div>
              <p className="text-xs text-[#E8EEF5] leading-relaxed">{agent.summary}</p>
              <ul className="list-disc pl-4 space-y-1 text-xs text-slate-300">
                {agent.findings.map((f, idx) => (
                  <li key={idx}>{f}</li>
                ))}
              </ul>
            </div>

            <div className="pt-2 border-t border-[#23354F] space-y-1">
              <div className="text-xs text-slate-200">
                <span className="font-semibold text-[#22D3EE]">Advisory: </span>
                {agent.actionableGuidance}
              </div>
              <div className="text-[10px] text-slate-400 font-mono truncate">
                Inputs: {agent.groundedInputsUsed.join(' · ')}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-[#18263A] border border-[#23354F] rounded px-3 py-2 flex items-start gap-2 text-xs text-slate-300">
        <ShieldAlert className="w-4 h-4 text-[#F5A623] shrink-0 mt-0.5" />
        <span>{report.advisoryNotice}</span>
      </div>
    </section>
  );
}
