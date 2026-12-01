import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Info } from 'lucide-react';
import { Fragment, useState } from 'react';
import type { EvidenceVerificationSummary, ExternalSourceStatus } from '../shared/types.ts';
import { formatObservationLabel } from '../shared/validation.ts';
import {
  AvailabilityLabel,
  ClassificationLabel,
  ConfidenceLabel,
} from './StatusIndicators.tsx';

function inferSourceType(src: ExternalSourceStatus): string {
  const n = src.name.toLowerCase();
  if (n.includes('open-meteo') && n.includes('dem') && !n.includes('rainfall')) {
    return 'DEM Terrain Stencil';
  }
  if (n.includes('open-meteo')) return 'Meteorological API';
  if (n.includes('nasa power')) return 'Satellite Calibration';
  if (n.includes('gdacs')) return 'Agency Bulletin API';
  if (n.includes('sentinel-1')) return 'SAR Radar Metadata';
  if (n.includes('bhuvan') || n.includes('bhukosh')) return 'Institutional Portal';
  if (n.includes('historical') || n.includes('catalog')) return 'Historical Archive';
  return 'Telemetry Feed';
}

function getVerificationBadgeText(src: ExternalSourceStatus): {
  label: string;
  colorClass: string;
} {
  if (src.classification === 'Live' && src.status === 'Available') {
    const obsMs = Date.parse(src.observationDate);
    const retMs = Date.parse(src.retrievedAt);
    if (Number.isFinite(obsMs) && Number.isFinite(retMs) && retMs - obsMs > 48 * 3600 * 1000) {
      return { label: 'Stale (>48h)', colorClass: 'text-[#F05D5E]' };
    }
  }
  if (src.status === 'Available') {
    return { label: 'Verified', colorClass: 'text-[#36C99A]' };
  }
  if (src.status === 'Partial') {
    return { label: 'Partial / Gated', colorClass: 'text-[#F5A623]' };
  }
  return { label: 'Missing / Stale', colorClass: 'text-[#F05D5E]' };
}

export function EvidenceVerificationCard({
  title,
  verification,
}: {
  title: string;
  verification: EvidenceVerificationSummary;
}) {
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  return (
    <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#20324B] pb-3">
        <div>
          <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">{title}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Source type, observation freshness, last sync, geographic coverage, availability, and verification status
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div>
            <span className="text-slate-400">Confidence: </span>
            <ConfidenceLabel tier={verification.overallConfidence} />
          </div>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <div>
            <span className="text-slate-400">Quality: </span>
            <span className="font-semibold text-[#E8EEF5]">{verification.overallQuality}</span>
          </div>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-300">
            {verification.availableCount} Avail · {verification.partialCount} Partial ·{' '}
            {verification.unavailableCount} Unavail
          </span>
        </div>
      </div>

      {!verification.sufficientEvidence && verification.insufficientBannerText && (
        <div
          role="alert"
          className="bg-[#F05D5E]/15 border border-[#F05D5E]/50 rounded-md p-3 flex items-start gap-2.5 text-[#E8EEF5]"
        >
          <AlertTriangle className="w-4 h-4 text-[#F05D5E] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-mono font-bold text-xs tracking-wide text-[#F05D5E]">
              {verification.insufficientBannerText}
            </div>
            <p className="text-xs text-slate-300">
              Core live meteorological or terrain telemetry is missing or stale. Assessments are
              withheld until verified feeds recover.
            </p>
          </div>
        </div>
      )}

      {verification.sufficientEvidence && (
        <div className="bg-[#18263A] border border-[#273B59] rounded px-3 py-2 flex items-center gap-2 text-xs text-slate-300">
          <CheckCircle2 className="w-4 h-4 text-[#36C99A] shrink-0" />
          <span>
            Core meteorological and terrain baseline verified. Select any source row to inspect full metadata and gaps.
          </span>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#20324B] text-slate-400 font-semibold">
              <th className="py-2 pr-3">Source Name</th>
              <th className="py-2 px-2.5">Source Type</th>
              <th className="py-2 px-2.5">Obs. Date</th>
              <th className="py-2 px-2.5">Last Update</th>
              <th className="py-2 px-2.5">Geographic Coverage</th>
              <th className="py-2 px-2.5">Availability</th>
              <th className="py-2 pl-2.5">Verification</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E2E46]">
            {verification.sources.map((src) => {
              const isOpen = expandedRow === src.name;
              const verif = getVerificationBadgeText(src);
              return (
                <Fragment key={src.name}>
                  <tr className="hover:bg-[#18263A]/60 transition-colors">
                    <td className="py-2.5 pr-3 font-medium text-[#E8EEF5]">
                      <button
                        type="button"
                        onClick={() => setExpandedRow(isOpen ? null : src.name)}
                        aria-expanded={isOpen}
                        className="w-full text-left flex items-center gap-1.5 hover:text-[#22D3EE] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE] rounded"
                      >
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span>{src.name}</span>
                      </button>
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-300 whitespace-nowrap">
                      {inferSourceType(src)}
                    </td>
                    <td className="py-2.5 px-2.5 font-mono text-[11px] text-slate-300 tabular-nums whitespace-nowrap">
                      {formatObservationLabel(src.observationDate, true)}
                    </td>
                    <td className="py-2.5 px-2.5 font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                      {src.retrievedAt.slice(11, 19)} UTC
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-300 max-w-[200px] truncate">
                      {src.geographicCoverage}
                    </td>
                    <td className="py-2.5 px-2.5">
                      <AvailabilityLabel status={src.status} />
                    </td>
                    <td className="py-2.5 pl-2.5 whitespace-nowrap">
                      <span className={`font-mono text-[11px] font-semibold ${verif.colorClass}`}>
                        {verif.label}
                      </span>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-[#18263A]/80">
                      <td colSpan={7} className="px-4 py-3 text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
                          <span>
                            Class: <ClassificationLabel classification={src.classification} />
                          </span>
                          <span>
                            Quality: <strong className="text-[#E8EEF5]">{src.dataQuality}</strong>
                          </span>
                          <span>
                            Confidence: <ConfidenceLabel tier={src.confidenceLevel} />
                          </span>
                        </div>
                        <div className="text-slate-200">{src.detail}</div>
                        {src.missingOrOutdated && (
                          <div className="text-[11px] text-[#F5A623] flex items-start gap-1.5">
                            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{src.missingOrOutdated}</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
