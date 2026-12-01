import { AlertTriangle, BookmarkPlus, FlaskConical, Play, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  LeafletMap,
  type MapMarkerItem,
  type MapPolylineItem,
} from '../components/LeafletMap.tsx';
import { RiskCategoryLabel } from '../components/StatusIndicators.tsx';
import {
  CHENNAI_CENTER,
  CHENNAI_ZONES,
  NILGIRIS_CENTER,
  NILGIRIS_ZONES,
  ROAD_CLOSURE_OPTIONS,
} from '../shared/tamilNaduData.ts';
import type {
  ScenarioComparisonResult,
  SimulatedScenarioInput,
} from '../shared/types.ts';

interface ScenarioLabPageProps {
  committedInput: SimulatedScenarioInput;
  comparison: ScenarioComparisonResult;
  savedScenarios: Array<{
    id: string;
    name: string;
    createdAt: string;
    input: SimulatedScenarioInput;
  }>;
  darkOpsStyle: boolean;
  onRunSimulation: (next: SimulatedScenarioInput) => void;
  onResetScenario: () => void;
  onSaveScenario: (name: string) => void;
  onDeleteSavedScenario?: (id: string) => void;
}

export function ScenarioLabPage({
  committedInput,
  comparison,
  savedScenarios,
  darkOpsStyle,
  onRunSimulation,
  onResetScenario,
  onSaveScenario,
  onDeleteSavedScenario,
}: ScenarioLabPageProps) {
  const [draft, setDraft] = useState<SimulatedScenarioInput>(committedInput);

  useEffect(() => {
    setDraft(committedInput);
  }, [committedInput]);

  const isChennai = draft.hazard === 'chennai-flood';
  const regionZones = isChennai ? CHENNAI_ZONES : NILGIRIS_ZONES;
  const regionRoads = ROAD_CLOSURE_OPTIONS.filter(
    (r) => r.region === (isChennai ? 'chennai' : 'nilgiris')
  );

  const mapIsChennai = committedInput.hazard === 'chennai-flood';
  const center: [number, number] = mapIsChennai
    ? [CHENNAI_CENTER.latitude, CHENNAI_CENTER.longitude]
    : [NILGIRIS_CENTER.latitude, NILGIRIS_CENTER.longitude];

  const closedRoad =
    ROAD_CLOSURE_OPTIONS.find((r) => r.id === committedInput.closedRoadId) ?? null;

  const mapCorridors = useMemo<MapPolylineItem[]>(() => {
    if (!closedRoad) return [];
    return [
      {
        id: `lab-road-${closedRoad.id}`,
        name: `SIMULATED ROAD CLOSURE: ${closedRoad.name}`,
        coordinates: closedRoad.coordinates,
        color: '#F05D5E',
        weight: 6,
        dashed: true,
        classification: 'Simulated',
        subtitle: closedRoad.impactDescription,
      },
    ];
  }, [closedRoad]);

  const mapMarkers = useMemo<MapMarkerItem[]>(() => {
    return comparison.affectedInfrastructure.map((item) => ({
      id: `lab-fac-${item.facility.id}`,
      latitude: item.facility.latitude,
      longitude: item.facility.longitude,
      title: `${item.facility.name} (${item.facility.category})`,
      subtitle: `${item.accessibilityStatus} · ${item.blockingReason}`,
      classification:
        item.accessibilityStatus === 'Potentially Isolated' ? 'Simulated' : 'Observed',
      color:
        item.accessibilityStatus === 'Potentially Isolated'
          ? '#F05D5E'
          : item.accessibilityStatus === 'Constrained'
            ? '#F5A623'
            : '#36C99A',
      radius: 5.5,
    }));
  }, [comparison.affectedInfrastructure]);

  const impactedFacilities = useMemo(
    () =>
      comparison.affectedInfrastructure.filter((i) => i.accessibilityStatus !== 'Accessible'),
    [comparison.affectedInfrastructure]
  );

  const hasPendingDraftChanges =
    JSON.stringify(draft) !== JSON.stringify(committedInput);

  return (
    <div className="space-y-4">
      {/* Top SIMULATED Disclaimer + Reset */}
      <div className="bg-[#111C2D] border border-[#F5A623]/50 rounded-md px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-xs">
          <AlertTriangle className="w-4 h-4 text-[#F5A623] shrink-0" />
          <span className="font-mono font-bold text-[#F5A623] uppercase tracking-wider">
            SIMULATED SCENARIO LAB
          </span>
          <span className="text-slate-300">
            Hypothetical recalculations only — never represents confirmed real-world conditions.
          </span>
        </div>

        <button
          type="button"
          onClick={onResetScenario}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#18263A] hover:bg-[#20324B] border border-[#273B59] text-xs font-semibold text-slate-200 shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#22D3EE]" />
          <span>Reset to Baseline</span>
        </button>
      </div>

      {/* 3-Column Professional Simulation Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* LEFT PANEL: Scenario Controls */}
        <section className="xl:col-span-3 bg-[#111C2D] border border-[#23354F] rounded-md p-4 flex flex-col justify-between space-y-4">
          <div className="space-y-3.5 text-xs">
            <div className="flex items-center gap-2 border-b border-[#20324B] pb-2">
              <FlaskConical className="w-4 h-4 text-[#22D3EE]" />
              <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
                Simulation Parameters
              </h2>
            </div>

            <div>
              <span id="sim-hazard-label" className="block font-semibold text-slate-300 mb-1.5">
                Hazard &amp; Region
              </span>
              <div role="group" aria-labelledby="sim-hazard-label" className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  aria-pressed={isChennai}
                  onClick={() =>
                    setDraft({
                      hazard: 'chennai-flood',
                      targetZoneId: CHENNAI_ZONES[0].id,
                      simulatedRainfall24hMm: 165,
                      simulatedAntecedent7dMm: 140,
                      closedRoadId: 'rc-velachery-bypass',
                    })
                  }
                  className={`py-2 px-2 rounded text-xs font-semibold border ${
                    isChennai
                      ? 'bg-[#22D3EE] text-[#0B1220] border-[#22D3EE]'
                      : 'bg-[#18263A] text-slate-300 border-[#273B59]'
                  }`}
                >
                  Chennai Flood
                </button>
                <button
                  type="button"
                  aria-pressed={!isChennai}
                  onClick={() =>
                    setDraft({
                      hazard: 'nilgiris-landslide',
                      targetZoneId: NILGIRIS_ZONES[0].id,
                      simulatedRainfall24hMm: 135,
                      simulatedAntecedent7dMm: 160,
                      closedRoadId: 'rc-coonoor-burliyar',
                      nilgirisSlopeSaturationOverride: 'saturated',
                    })
                  }
                  className={`py-2 px-2 rounded text-xs font-semibold border ${
                    !isChennai
                      ? 'bg-[#22D3EE] text-[#0B1220] border-[#22D3EE]'
                      : 'bg-[#18263A] text-slate-300 border-[#273B59]'
                  }`}
                >
                  Nilgiris Slide
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="sim-zone" className="block font-semibold text-slate-300 mb-1">
                Affected Area ({isChennai ? 'Chennai Basin' : 'Nilgiris Sector'})
              </label>
              <select
                id="sim-zone"
                value={draft.targetZoneId}
                onChange={(e) => setDraft({ ...draft, targetZoneId: e.target.value })}
                className="w-full bg-[#18263A] border border-[#273B59] rounded px-2.5 py-2 text-[#E8EEF5]"
              >
                {regionZones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="sim-rain-24h" className="font-semibold text-slate-300">
                  24h Rainfall Intensity
                </label>
                <span className="font-mono font-bold text-[#F5A623] tabular-nums">
                  {draft.simulatedRainfall24hMm} mm
                </span>
              </div>
              <input
                id="sim-rain-24h"
                type="range"
                min={0}
                max={350}
                step={5}
                value={draft.simulatedRainfall24hMm}
                onChange={(e) =>
                  setDraft({ ...draft, simulatedRainfall24hMm: Number(e.target.value) })
                }
                className="w-full accent-[#F5A623]"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="sim-rain-7d" className="font-semibold text-slate-300">
                  7d Antecedent Rainfall
                </label>
                <span className="font-mono font-bold text-[#22D3EE] tabular-nums">
                  {draft.simulatedAntecedent7dMm} mm
                </span>
              </div>
              <input
                id="sim-rain-7d"
                type="range"
                min={0}
                max={300}
                step={5}
                value={draft.simulatedAntecedent7dMm}
                onChange={(e) =>
                  setDraft({ ...draft, simulatedAntecedent7dMm: Number(e.target.value) })
                }
                className="w-full accent-[#22D3EE]"
              />
            </div>

            <div>
              <label htmlFor="sim-road-closure" className="block font-semibold text-slate-300 mb-1">
                Road Closure Control
              </label>
              <select
                id="sim-road-closure"
                value={draft.closedRoadId}
                onChange={(e) => setDraft({ ...draft, closedRoadId: e.target.value })}
                className="w-full bg-[#18263A] border border-[#273B59] rounded px-2.5 py-2 text-[#E8EEF5]"
              >
                <option value="none">No Road Closure</option>
                {regionRoads.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            {!isChennai && (
              <div>
                <label htmlFor="sim-slope-sat" className="block font-semibold text-slate-300 mb-1">
                  Slope Saturation State
                </label>
                <select
                  id="sim-slope-sat"
                  value={draft.nilgirisSlopeSaturationOverride ?? 'normal'}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      nilgirisSlopeSaturationOverride: e.target.value as
                        | 'normal'
                        | 'saturated'
                        | 'cut-slope-disturbed',
                    })
                  }
                  className="w-full bg-[#18263A] border border-[#273B59] rounded px-2.5 py-2 text-[#E8EEF5]"
                >
                  <option value="normal">Normal Observed Moisture</option>
                  <option value="saturated">Saturated Regolith (+20%)</option>
                  <option value="cut-slope-disturbed">Cut-Slope Disturbed + Saturated</option>
                </select>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-3 border-t border-[#20324B]">
            <button
              type="button"
              onClick={() => onRunSimulation(draft)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded bg-[#22D3EE] hover:bg-cyan-300 text-[#0B1220] text-xs font-bold transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{hasPendingDraftChanges ? 'Run Simulation (Apply Changes)' : 'Recalculate Simulation'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onSaveScenario(
                  `${mapIsChennai ? 'Chennai' : 'Nilgiris'}: ${comparison.targetSimulated.zone.name.split(' ')[0]} (${committedInput.simulatedRainfall24hMm}mm)`
                )
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[#18263A] hover:bg-[#20324B] border border-[#273B59] text-xs font-semibold text-slate-200"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span>Save Snapshot</span>
            </button>

            {savedScenarios.length > 0 && (
              <div className="pt-2 space-y-1">
                <div className="text-[11px] text-slate-400">Saved Snapshots:</div>
                {savedScenarios.slice(0, 3).map((sc) => (
                  <div key={sc.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(sc.input);
                        onRunSimulation(sc.input);
                      }}
                      className="flex-1 min-w-0 text-left px-2 py-1.5 rounded bg-[#18263A] hover:bg-[#20324B] text-[11px] flex justify-between text-slate-300"
                    >
                      <span className="truncate pr-2">{sc.name}</span>
                      <span className="font-mono text-[#F5A623] shrink-0">
                        {sc.input.simulatedRainfall24hMm}mm
                      </span>
                    </button>
                    {onDeleteSavedScenario && (
                      <button
                        type="button"
                        onClick={() => onDeleteSavedScenario(sc.id)}
                        aria-label={`Delete snapshot ${sc.name}`}
                        className="p-1.5 rounded bg-[#18263A] hover:bg-[#F05D5E]/20 text-slate-400 hover:text-[#F05D5E]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* CENTRE PANEL: Live Geographical Simulation Map */}
        <section className="xl:col-span-5 bg-[#111C2D] border border-[#23354F] rounded-md p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2.5 text-xs">
            <span className="font-display font-semibold text-[#E8EEF5]">
              Geospatial Simulation Viewport
            </span>
            <span className="font-mono text-[11px] text-[#F5A623] font-semibold">
              SIMULATED OVERLAY
            </span>
          </div>

          <LeafletMap
            center={center}
            zoom={11}
            zones={comparison.simulatedZones}
            corridors={mapCorridors}
            markers={mapMarkers}
            selectedZoneId={committedInput.targetZoneId}
            onSelectZone={(id) => {
              const next = { ...draft, targetZoneId: id };
              setDraft(next);
              onRunSimulation(next);
            }}
            heightClass="h-[520px]"
            darkOpsStyle={darkOpsStyle}
          />
        </section>

        {/* RIGHT PANEL: Baseline vs SIMULATED Comparison, Factor Deltas, Infra Impact, Priorities */}
        <section className="xl:col-span-4 bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-4 overflow-y-auto max-h-[600px]">
          <div className="border-b border-[#20324B] pb-2 flex items-center justify-between">
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
              Baseline vs SIMULATED Output
            </h2>
            <span className="font-mono text-[11px] text-[#F5A623] font-bold">SIMULATED</span>
          </div>

          {/* Score Comparison (Consistent Hazard Score Formula) */}
          <div className="space-y-1.5">
            <div className="text-[11px] text-slate-400">
              {comparison.targetSimulated.zone.name} ·{' '}
              <span className="font-mono">
                {mapIsChennai ? '30/25/25/20% Flood Formula' : '35/25/20/20% Slide Formula'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="bg-[#18263A] border border-[#23354F] rounded p-2.5">
                <div className="text-[10px] text-slate-400">Baseline Hazard</div>
                <div className="font-mono text-base font-bold text-[#E8EEF5] tabular-nums mt-0.5">
                  {comparison.targetBaseline.compositeScore}/100
                </div>
                <RiskCategoryLabel category={comparison.targetBaseline.riskCategory} />
              </div>

              <div className="bg-[#F5A623]/10 border border-[#F5A623]/50 rounded p-2.5">
                <div className="font-mono text-[10px] text-[#F5A623] font-bold">SIMULATED</div>
                <div className="font-mono text-base font-bold text-[#F5A623] tabular-nums mt-0.5">
                  {comparison.targetSimulated.compositeScore}/100
                </div>
                <RiskCategoryLabel category={comparison.targetSimulated.riskCategory} />
              </div>

              <div className="bg-[#18263A] border border-[#23354F] rounded p-2.5">
                <div className="text-[10px] text-slate-400">Score Delta</div>
                <div
                  className={`font-mono text-base font-bold tabular-nums mt-0.5 ${
                    comparison.scoreDelta > 0 ? 'text-[#F05D5E]' : 'text-[#36C99A]'
                  }`}
                >
                  {comparison.scoreDelta >= 0 ? '+' : ''}
                  {comparison.scoreDelta} pts
                </div>
                <div className="text-[10px] text-slate-400">
                  +{comparison.newlyIsolatedCount} isolated
                </div>
              </div>
            </div>
          </div>

          {/* Factor-Level Comparison */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[#E8EEF5]">
              Factor Contribution Shift (Baseline → SIMULATED)
            </div>
            <div className="bg-[#18263A] border border-[#23354F] rounded divide-y divide-[#23354F] text-[11px]">
              {comparison.targetSimulated.factors.map((simFactor, idx) => {
                const baseFactor = comparison.targetBaseline.factors[idx];
                const diff =
                  Math.round(
                    (simFactor.weightedContribution - (baseFactor?.weightedContribution ?? 0)) * 10
                  ) / 10;
                return (
                  <div key={simFactor.factorId} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-slate-300 truncate">
                      {simFactor.label} ({simFactor.weightPercent}%)
                    </span>
                    <span className="font-mono tabular-nums shrink-0 text-slate-200">
                      {baseFactor?.weightedContribution ?? 0} →{' '}
                      <span className={diff > 0 ? 'text-[#F5A623] font-bold' : 'text-[#22D3EE]'}>
                        {simFactor.weightedContribution}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Infrastructure Impact */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#E8EEF5]">
                SIMULATED Infrastructure Impact ({impactedFacilities.length})
              </span>
            </div>
            <div className="bg-[#18263A] border border-[#23354F] rounded divide-y divide-[#23354F] max-h-40 overflow-y-auto text-xs">
              {impactedFacilities.length === 0 ? (
                <div className="p-3 text-slate-400">
                  Zero OSM facilities constrained or isolated under current scenario.
                </div>
              ) : (
                impactedFacilities.slice(0, 10).map((item) => (
                  <div key={item.facility.id} className="p-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#E8EEF5] truncate">
                        {item.facility.name}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-bold shrink-0 ${
                          item.accessibilityStatus === 'Potentially Isolated'
                            ? 'text-[#F05D5E]'
                            : 'text-[#F5A623]'
                        }`}
                      >
                        {item.accessibilityStatus}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">{item.blockingReason}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Recommended Priorities */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#E8EEF5]">
                SIMULATED Top 5 Priority Ranking
              </span>
              <span className="font-mono text-[10px] text-slate-400">55% Haz · 25% Pop · 20% Acc</span>
            </div>
            <div className="divide-y divide-[#1E2E46] text-xs">
              {comparison.priorityShifts.slice(0, 5).map((p) => (
                <div key={p.zoneId} className="py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#E8EEF5] truncate">
                      <span className="font-mono text-[#F5A623] mr-1.5">#{p.rank}</span>
                      {p.zoneName}
                    </span>
                    <span className="font-mono font-bold text-[#22D3EE] tabular-nums shrink-0">
                      PI {p.priorityScore} · Haz {p.hazardScore}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">{p.recommendedAdvisory}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
