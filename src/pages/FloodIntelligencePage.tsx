import { AlertCircle } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EvidenceVerificationCard } from '../components/EvidenceVerificationCard.tsx';
import { LeafletMap, type MapMarkerItem, type MapPolylineItem } from '../components/LeafletMap.tsx';
import {
  AvailabilityLabel,
  ConfidenceLabel,
  RiskCategoryLabel,
} from '../components/StatusIndicators.tsx';
import {
  CHENNAI_CENTER,
  CHENNAI_WATER_AND_CORRIDORS,
} from '../shared/tamilNaduData.ts';
import type {
  ChennaiFloodPayload,
  EvidenceVerificationSummary,
  InfrastructureImpactItem,
  NavPageId,
  ZoneRiskAssessment,
} from '../shared/types.ts';

type FloodTab = 'overview' | 'terrain' | 'rainfall' | 'infrastructure' | 'evidence';

interface FloodIntelligencePageProps {
  payload: ChennaiFloodPayload | null;
  verification: EvidenceVerificationSummary;
  zones: ZoneRiskAssessment[];
  infra: InfrastructureImpactItem[];
  darkOpsStyle: boolean;
  onNavigate: (page: NavPageId) => void;
  onQuickSimulateChennai: (zoneId: string, rainfall24hMm: number) => void;
}

export function FloodIntelligencePage({
  payload,
  verification,
  zones,
  infra,
  darkOpsStyle,
  onNavigate,
  onQuickSimulateChennai,
}: FloodIntelligencePageProps) {
  const [activeTab, setActiveTab] = useState<FloodTab>('overview');
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    zones[0]?.zone.id ?? 'chn-velachery'
  );
  const [previewRain24h, setPreviewRain24h] = useState<number>(150);

  const selectedZone = zones.find((z) => z.zone.id === selectedZoneId) ?? zones[0];

  const corridors: MapPolylineItem[] = CHENNAI_WATER_AND_CORRIDORS.map((c) => ({
    id: c.id,
    name: c.name,
    coordinates: c.coordinates,
    color: c.type === 'marshland' ? '#0EA5E9' : '#22D3EE',
    weight: 3.5,
    classification: 'Observed',
    subtitle: c.vulnerabilityNote,
  }));

  const infraMarkers: MapMarkerItem[] = infra.map((item) => ({
    id: item.facility.id,
    latitude: item.facility.latitude,
    longitude: item.facility.longitude,
    title: `${item.facility.name} (${item.facility.category})`,
    subtitle: `${item.accessibilityStatus} · ${item.blockingReason}`,
    classification: 'Observed',
    color:
      item.accessibilityStatus === 'Potentially Isolated'
        ? '#F05D5E'
        : item.accessibilityStatus === 'Constrained'
          ? '#F5A623'
          : '#36C99A',
    radius: 5.5,
  }));

  return (
    <div className="space-y-4">
      {/* Header Strip + Compact Tab Bar */}
      <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display font-bold text-base text-[#E8EEF5]">
              Chennai Flood Intelligence
            </h1>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-xs text-slate-400">Evidence Quality:</span>
            <ConfidenceLabel tier={verification.overallConfidence} />
          </div>
          <div className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
            <span>
              Rainfall accumulation alone NEVER confirms or predicts street-level flooding without
              drainage stage &amp; ground checks.
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-[#0B1220] p-1 rounded border border-[#23354F]">
          {(
            [
              ['overview', 'Overview'],
              ['terrain', 'Terrain'],
              ['rainfall', 'Rainfall'],
              ['infrastructure', 'Infrastructure'],
              ['evidence', 'Evidence'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === id
                  ? 'bg-[#22D3EE] text-[#0B1220]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-[#111C2D] border border-[#23354F] rounded-md p-3.5">
            <LeafletMap
              center={[CHENNAI_CENTER.latitude, CHENNAI_CENTER.longitude]}
              zoom={11}
              zones={zones}
              corridors={corridors}
              markers={infraMarkers}
              selectedZoneId={selectedZoneId}
              onSelectZone={setSelectedZoneId}
              heightClass="h-[460px]"
              darkOpsStyle={darkOpsStyle}
            />
          </div>

          <div className="lg:col-span-5 space-y-4">
            <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#20324B] pb-2">
                <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
                  Chennai Basin Weighted Matrix
                </h2>
                <span className="font-mono text-[11px] text-slate-400">30/25/25/20%</span>
              </div>

              <div className="divide-y divide-[#1E2E46] text-xs">
                {zones.map((za) => (
                  <button
                    key={za.zone.id}
                    type="button"
                    onClick={() => setSelectedZoneId(za.zone.id)}
                    className={`w-full py-2 px-2 rounded flex items-center justify-between gap-2 text-left transition-colors ${
                      za.zone.id === selectedZone?.zone.id
                        ? 'bg-[#18263A]'
                        : 'hover:bg-[#18263A]/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#E8EEF5] truncate">{za.zone.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        Elev {za.zone.meanElevationM}m · Pop {za.zone.populationProxy.toLocaleString()}
                      </div>
                    </div>
                    <RiskCategoryLabel category={za.riskCategory} score={za.compositeScore} />
                  </button>
                ))}
              </div>
            </section>

            {selectedZone && (
              <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-xs text-[#22D3EE]">
                      {selectedZone.zone.name}
                    </span>
                    <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                      Hazard Formula (30/25/25/20%) · Obs:{' '}
                      {payload?.retrievedAt ? payload.retrievedAt.slice(0, 16).replace('T', ' ') + ' UTC' : 'Pending'}
                    </div>
                  </div>
                  <RiskCategoryLabel
                    category={selectedZone.riskCategory}
                    score={selectedZone.compositeScore}
                  />
                </div>
                <div className="space-y-1.5">
                  {selectedZone.factors.map((f) => (
                    <details key={f.factorId} className="bg-[#18263A]/60 border border-[#23354F] rounded px-2.5 py-1.5 text-xs group">
                      <summary className="cursor-pointer list-none space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-200 font-medium">
                            {f.label} ({f.weightPercent}%)
                          </span>
                          <span className="font-mono text-[#22D3EE] tabular-nums">
                            +{f.weightedContribution}
                          </span>
                        </div>
                        <div className="w-full h-1 bg-[#0B1220] rounded overflow-hidden">
                          <div
                            className="h-full bg-[#22D3EE]"
                            style={{ width: `${Math.round(f.normalizedScore * 100)}%` }}
                          />
                        </div>
                      </summary>
                      <div className="pt-1.5 mt-1.5 border-t border-[#23354F] text-[11px] text-slate-300 space-y-0.5">
                        <div className="font-mono text-[#E8EEF5]">{f.rawMeasurement}</div>
                        <div className="text-slate-400">{f.justification}</div>
                      </div>
                    </details>
                  ))}
                </div>

                <div className="pt-2 border-t border-[#20324B] flex items-center gap-3">
                  <input
                    type="range"
                    min={20}
                    max={350}
                    step={5}
                    value={previewRain24h}
                    onChange={(e) => setPreviewRain24h(Number(e.target.value))}
                    className="flex-1 accent-[#F5A623]"
                    aria-label="Quick simulated rainfall mm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onQuickSimulateChennai(selectedZone.zone.id, previewRain24h);
                      onNavigate('scenario-lab');
                    }}
                    className="px-3 py-1.5 rounded bg-[#22D3EE] hover:bg-cyan-300 text-[#0B1220] text-xs font-bold whitespace-nowrap"
                  >
                    Sim {previewRain24h} mm
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TERRAIN & SATELLITE */}
      {activeTab === 'terrain' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
              Low-Lying Basin Elevation &amp; Drainage Corridors
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#20324B] text-slate-400">
                    <th className="py-2 pr-2">Basin</th>
                    <th className="py-2 px-2">Mean Elev.</th>
                    <th className="py-2 px-2">Slope</th>
                    <th className="py-2 pl-2">Hydrology Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2E46]">
                  {zones.map((za) => (
                    <tr key={za.zone.id}>
                      <td className="py-2 pr-2 font-medium text-[#E8EEF5]">{za.zone.name}</td>
                      <td className="py-2 px-2 font-mono text-[#22D3EE] tabular-nums whitespace-nowrap">
                        {za.zone.meanElevationM} m
                      </td>
                      <td className="py-2 px-2 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        {za.zone.typicalSlopeDeg}°
                      </td>
                      <td className="py-2 pl-2 text-slate-400">{za.zone.drainageOrLandCoverNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
              Satellite-Observed Flood Extent (Sentinel-1 SAR &amp; ISRO Bhuvan)
            </h2>
            <div className="space-y-2.5">
              {(payload?.sarAndBhuvanStatus ?? []).map((src) => (
                <div
                  key={src.name}
                  className="bg-[#18263A] border border-[#23354F] rounded p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#E8EEF5]">{src.name}</span>
                    <AvailabilityLabel status={src.status} />
                  </div>
                  <div className="text-slate-300">{src.detail}</div>
                  {src.missingOrOutdated && (
                    <div className="text-[11px] text-[#F5A623]">{src.missingOrOutdated}</div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: RAINFALL & HISTORICAL */}
      {activeTab === 'rainfall' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5">
              <div className="text-[11px] text-slate-400">7d Antecedent</div>
              <div className="font-mono text-lg font-bold text-[#E8EEF5] tabular-nums">
                {payload ? `${payload.antecedent7dMm.toFixed(1)} mm` : '—'}
              </div>
            </div>
            <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5">
              <div className="text-[11px] text-slate-400">24h Forecast</div>
              <div className="font-mono text-lg font-bold text-[#22D3EE] tabular-nums">
                {payload ? `${payload.forecast24hMm.toFixed(1)} mm` : '—'}
              </div>
            </div>
            <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5">
              <div className="text-[11px] text-slate-400">72h Outlook</div>
              <div className="font-mono text-lg font-bold text-[#E8EEF5] tabular-nums">
                {payload ? `${payload.forecast72hMm.toFixed(1)} mm` : '—'}
              </div>
            </div>
            <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5">
              <div className="text-[11px] text-slate-400">NASA POWER 7d GPM</div>
              <div className="font-mono text-lg font-bold text-[#36C99A] tabular-nums">
                {payload?.nasaPowerPrecipitationMm7d !== null &&
                payload?.nasaPowerPrecipitationMm7d !== undefined
                  ? `${payload.nasaPowerPrecipitationMm7d.toFixed(1)} mm`
                  : 'Lagged'}
              </div>
            </div>
          </div>

          <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
              12-Day Rainfall Continuity (Open-Meteo Live + 5d Forecast)
            </h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={payload?.rainfallSeries ?? []}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#20324B" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: '#94A3B8' }}
                    tickFormatter={(v: string) => v.slice(5)}
                  />
                  <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111C2D',
                      borderColor: '#23354F',
                      color: '#E8EEF5',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="rainfallMm" name="Rainfall (mm)" radius={[2, 2, 0, 0]}>
                    {(payload?.rainfallSeries ?? []).map((entry, idx) => (
                      <Cell
                        key={`c-${idx}`}
                        fill={entry.period === 'Antecedent' ? '#475569' : '#22D3EE'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
              Historical Chennai Flood Comparison (2015 · 2021 · 2023)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(payload?.historicalEvents ?? []).map((ev) => (
                <div key={ev.id} className="bg-[#18263A] border border-[#23354F] rounded p-3 space-y-1">
                  <div className="font-mono text-[10px] text-slate-400">{ev.dateIso.slice(0, 10)}</div>
                  <div className="font-semibold text-xs text-[#E8EEF5]">{ev.title}</div>
                  <div className="text-xs text-[#22D3EE]">{ev.rainfallContext}</div>
                  <div className="text-xs text-slate-300">{ev.observedImpact}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: INFRASTRUCTURE */}
      {activeTab === 'infrastructure' && (
        <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
              Chennai OpenStreetMap Essential Facilities ({infra.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('infrastructure')}
              className="text-xs text-[#22D3EE] hover:underline"
            >
              Open Full Infrastructure Analysis →
            </button>
          </div>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#20324B] text-slate-400">
                  <th className="py-2 pr-2">Facility</th>
                  <th className="py-2 px-2">Type</th>
                  <th className="py-2 px-2">Nearest Basin</th>
                  <th className="py-2 pl-2">Access Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2E46]">
                {infra.map((item) => (
                  <tr key={item.facility.id}>
                    <td className="py-2 pr-2 font-medium text-[#E8EEF5]">{item.facility.name}</td>
                    <td className="py-2 px-2 font-mono text-[11px] uppercase text-slate-400">
                      {item.facility.category}
                    </td>
                    <td className="py-2 px-2 text-slate-300">{item.nearestZoneName}</td>
                    <td
                      className={`py-2 pl-2 font-semibold ${
                        item.accessibilityStatus === 'Potentially Isolated'
                          ? 'text-[#F05D5E]'
                          : item.accessibilityStatus === 'Constrained'
                            ? 'text-[#F5A623]'
                            : 'text-[#36C99A]'
                      }`}
                    >
                      {item.accessibilityStatus}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: EVIDENCE */}
      {activeTab === 'evidence' && (
        <EvidenceVerificationCard
          title="Chennai Flood Intelligence — Source & Evidence Verification"
          verification={verification}
        />
      )}
    </div>
  );
}
