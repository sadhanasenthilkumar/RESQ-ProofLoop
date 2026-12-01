import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  Layers,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { OperationalRegionFilter } from '../components/Layout.tsx';
import {
  LeafletMap,
  type MapMarkerItem,
  type MapPolylineItem,
} from '../components/LeafletMap.tsx';
import {
  AvailabilityLabel,
  ClassificationLabel,
  ConfidenceLabel,
  RiskCategoryLabel,
} from '../components/StatusIndicators.tsx';
import { prioritizeResponseLocations } from '../shared/resqEngine.ts';
import {
  CHENNAI_CENTER,
  CHENNAI_WATER_AND_CORRIDORS,
  NILGIRIS_CENTER,
  NILGIRIS_CORRIDORS,
  ROAD_CLOSURE_OPTIONS,
} from '../shared/tamilNaduData.ts';
import type {
  ChennaiFloodPayload,
  EvidenceVerificationSummary,
  InfrastructureImpactItem,
  NavPageId,
  NilgirisLandslidePayload,
  PriorityLocationRank,
  ScenarioComparisonResult,
  ZoneRiskAssessment,
} from '../shared/types.ts';
import { formatObservationLabel } from '../shared/validation.ts';

interface MissionControlPageProps {
  selectedRegion: OperationalRegionFilter;
  onChangeRegion: (r: OperationalRegionFilter) => void;
  chennaiPayload: ChennaiFloodPayload | null;
  nilgirisPayload: NilgirisLandslidePayload | null;
  chennaiVerification: EvidenceVerificationSummary;
  nilgirisVerification: EvidenceVerificationSummary;
  chennaiZones: ZoneRiskAssessment[];
  nilgirisZones: ZoneRiskAssessment[];
  chennaiInfra: InfrastructureImpactItem[];
  nilgirisInfra: InfrastructureImpactItem[];
  combinedPriorities: PriorityLocationRank[];
  activeScenario: ScenarioComparisonResult | null;
  darkOpsStyle: boolean;
  onNavigate: (page: NavPageId) => void;
}

const TAMIL_NADU_OVERVIEW_CENTER: [number, number] = [12.24, 78.48];

function formatShortObsTime(iso?: string | null): string {
  if (!iso) return 'Pending';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return (
    d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }) + ' IST'
  );
}

export function MissionControlPage({
  selectedRegion,
  onChangeRegion,
  chennaiPayload,
  nilgirisPayload,
  chennaiVerification,
  nilgirisVerification,
  chennaiZones,
  nilgirisZones,
  chennaiInfra,
  nilgirisInfra,
  combinedPriorities,
  activeScenario,
  darkOpsStyle,
  onNavigate,
}: MissionControlPageProps) {
  const [selectedZoneId, setSelectedZoneId] = useState<string>('chn-velachery');
  const [expandedFactorId, setExpandedFactorId] = useState<string | null>(null);
  const [rightPanelTab, setRightPanelTab] = useState<'sector' | 'priorities'>('sector');

  // Map Layer Controls
  const [showFloodLayer, setShowFloodLayer] = useState(true);
  const [showLandslideLayer, setShowLandslideLayer] = useState(true);
  const [showInfraLayer, setShowInfraLayer] = useState(true);
  const [showCorridorsLayer, setShowCorridorsLayer] = useState(true);
  const [showSimulatedOverlay, setShowSimulatedOverlay] = useState(true);

  // Sync default selected zone when region switcher focuses a single region
  useEffect(() => {
    if (selectedRegion === 'chennai' && !selectedZoneId.startsWith('chn-')) {
      setSelectedZoneId(chennaiZones[0]?.zone.id ?? 'chn-velachery');
    } else if (selectedRegion === 'nilgiris' && !selectedZoneId.startsWith('nlg-')) {
      setSelectedZoneId(nilgirisZones[0]?.zone.id ?? 'nlg-coonoor');
    }
  }, [selectedRegion, selectedZoneId, chennaiZones, nilgirisZones]);

  // Baseline zones & effective (scenario-aware) zones
  const baselineAllZones = useMemo(
    () =>
      selectedRegion === 'chennai'
        ? chennaiZones
        : selectedRegion === 'nilgiris'
          ? nilgirisZones
          : [...chennaiZones, ...nilgirisZones],
    [selectedRegion, chennaiZones, nilgirisZones]
  );

  const effectiveChennaiZones = useMemo(() => {
    if (activeScenario && showSimulatedOverlay && activeScenario.input.hazard === 'chennai-flood') {
      return activeScenario.simulatedZones;
    }
    return chennaiZones;
  }, [activeScenario, showSimulatedOverlay, chennaiZones]);

  const effectiveNilgirisZones = useMemo(() => {
    if (
      activeScenario &&
      showSimulatedOverlay &&
      activeScenario.input.hazard === 'nilgiris-landslide'
    ) {
      return activeScenario.simulatedZones;
    }
    return nilgirisZones;
  }, [activeScenario, showSimulatedOverlay, nilgirisZones]);

  const effectiveChennaiInfra = useMemo(() => {
    if (activeScenario && showSimulatedOverlay && activeScenario.input.hazard === 'chennai-flood') {
      return activeScenario.affectedInfrastructure;
    }
    return chennaiInfra;
  }, [activeScenario, showSimulatedOverlay, chennaiInfra]);

  const effectiveNilgirisInfra = useMemo(() => {
    if (
      activeScenario &&
      showSimulatedOverlay &&
      activeScenario.input.hazard === 'nilgiris-landslide'
    ) {
      return activeScenario.affectedInfrastructure;
    }
    return nilgirisInfra;
  }, [activeScenario, showSimulatedOverlay, nilgirisInfra]);

  const effectiveAllZones = useMemo(() => {
    const chn = showFloodLayer ? effectiveChennaiZones : [];
    const nlg = showLandslideLayer ? effectiveNilgirisZones : [];
    if (selectedRegion === 'chennai') return chn;
    if (selectedRegion === 'nilgiris') return nlg;
    return [...chn, ...nlg];
  }, [selectedRegion, showFloodLayer, showLandslideLayer, effectiveChennaiZones, effectiveNilgirisZones]);

  // Dynamic Response Priorities: recalculates immediately when Scenario Lab changes
  const effectivePriorities = useMemo(() => {
    const zonesPool =
      selectedRegion === 'chennai'
        ? effectiveChennaiZones
        : selectedRegion === 'nilgiris'
          ? effectiveNilgirisZones
          : [...effectiveChennaiZones, ...effectiveNilgirisZones];
    const infraPool =
      selectedRegion === 'chennai'
        ? effectiveChennaiInfra
        : selectedRegion === 'nilgiris'
          ? effectiveNilgirisInfra
          : [...effectiveChennaiInfra, ...effectiveNilgirisInfra];

    if (!activeScenario || !showSimulatedOverlay) {
      if (selectedRegion === 'all') return combinedPriorities;
    }
    return prioritizeResponseLocations(zonesPool, infraPool);
  }, [
    selectedRegion,
    effectiveChennaiZones,
    effectiveNilgirisZones,
    effectiveChennaiInfra,
    effectiveNilgirisInfra,
    activeScenario,
    showSimulatedOverlay,
    combinedPriorities,
  ]);

  const mapCenter: [number, number] =
    selectedRegion === 'chennai'
      ? [CHENNAI_CENTER.latitude, CHENNAI_CENTER.longitude]
      : selectedRegion === 'nilgiris'
        ? [NILGIRIS_CENTER.latitude, NILGIRIS_CENTER.longitude]
        : TAMIL_NADU_OVERVIEW_CENTER;
  const mapZoom = selectedRegion === 'all' ? 7 : 11;

  const mapCorridors = useMemo<MapPolylineItem[]>(() => {
    const list: MapPolylineItem[] = [];
    if (showCorridorsLayer) {
      if (selectedRegion !== 'nilgiris' && showFloodLayer) {
        for (const c of CHENNAI_WATER_AND_CORRIDORS) {
          list.push({
            id: c.id,
            name: c.name,
            coordinates: c.coordinates,
            color: c.type === 'marshland' ? '#0EA5E9' : '#22D3EE',
            weight: 3,
            classification: 'Observed',
            subtitle: c.vulnerabilityNote,
          });
        }
      }
      if (selectedRegion !== 'chennai' && showLandslideLayer) {
        for (const c of NILGIRIS_CORRIDORS) {
          list.push({
            id: c.id,
            name: c.name,
            coordinates: c.coordinates,
            color: '#F5A623',
            weight: 3.5,
            classification: 'Observed',
            subtitle: c.vulnerabilityNote,
          });
        }
      }
    }

    if (activeScenario && showSimulatedOverlay && activeScenario.input.closedRoadId !== 'none') {
      const road = ROAD_CLOSURE_OPTIONS.find((r) => r.id === activeScenario.input.closedRoadId);
      if (road && (selectedRegion === 'all' || road.region === selectedRegion)) {
        list.push({
          id: `mc-sim-${road.id}`,
          name: `SIMULATED CLOSURE: ${road.name}`,
          coordinates: road.coordinates,
          color: '#F05D5E',
          weight: 5.5,
          dashed: true,
          classification: 'Simulated',
          subtitle: road.impactDescription,
        });
      }
    }
    return list;
  }, [
    showCorridorsLayer,
    selectedRegion,
    showFloodLayer,
    showLandslideLayer,
    activeScenario,
    showSimulatedOverlay,
  ]);

  const activeInfra = useMemo(() => {
    if (selectedRegion === 'chennai') return effectiveChennaiInfra;
    if (selectedRegion === 'nilgiris') return effectiveNilgirisInfra;
    return [...effectiveChennaiInfra, ...effectiveNilgirisInfra];
  }, [selectedRegion, effectiveChennaiInfra, effectiveNilgirisInfra]);

  const mapMarkers = useMemo<MapMarkerItem[]>(() => {
    if (!showInfraLayer) return [];
    const pool = [
      ...(selectedRegion !== 'nilgiris' && showFloodLayer ? effectiveChennaiInfra : []),
      ...(selectedRegion !== 'chennai' && showLandslideLayer ? effectiveNilgirisInfra : []),
    ];
    return pool.map((item) => {
      const matchingZone = [...effectiveChennaiZones, ...effectiveNilgirisZones].find(
        (z) => z.zone.name === item.nearestZoneName
      );
      return {
        id: item.facility.id,
        latitude: item.facility.latitude,
        longitude: item.facility.longitude,
        title: `${item.facility.name} (${item.facility.category})`,
        subtitle: `${item.accessibilityStatus} · ${item.nearestZoneName}`,
        classification: item.accessibilityStatus === 'Potentially Isolated' ? 'Simulated' : 'Observed',
        color:
          item.accessibilityStatus === 'Potentially Isolated'
            ? '#F05D5E'
            : item.accessibilityStatus === 'Constrained'
              ? '#F5A623'
              : '#36C99A',
        radius: 5.5,
        onClick: matchingZone ? () => setSelectedZoneId(matchingZone.zone.id) : undefined,
      };
    });
  }, [
    showInfraLayer,
    selectedRegion,
    showFloodLayer,
    showLandslideLayer,
    effectiveChennaiInfra,
    effectiveNilgirisInfra,
    effectiveChennaiZones,
    effectiveNilgirisZones,
  ]);

  const selectedZone =
    effectiveAllZones.find((z) => z.zone.id === selectedZoneId) ??
    effectiveAllZones[0] ??
    baselineAllZones[0] ??
    null;

  const selectedBaselineZone = selectedZone
    ? [...chennaiZones, ...nilgirisZones].find((z) => z.zone.id === selectedZone.zone.id) ??
      selectedZone
    : null;

  const selectedSectorVerification =
    selectedZone?.zone.hazard === 'nilgiris-landslide'
      ? nilgirisVerification
      : chennaiVerification;

  const selectedSectorInfra = useMemo(() => {
    if (!selectedZone) return [];
    const pool =
      selectedZone.zone.hazard === 'chennai-flood' ? effectiveChennaiInfra : effectiveNilgirisInfra;
    return pool.filter((item) => item.nearestZoneName === selectedZone.zone.name);
  }, [selectedZone, effectiveChennaiInfra, effectiveNilgirisInfra]);

  const selectedSectorPriority = useMemo(
    () =>
      selectedZone
        ? effectivePriorities.find((p) => p.zoneId === selectedZone.zone.id) ?? null
        : null,
    [selectedZone, effectivePriorities]
  );

  const allSources = useMemo(
    () => [...chennaiVerification.sources, ...nilgirisVerification.sources],
    [chennaiVerification, nilgirisVerification]
  );
  const availSources = allSources.filter((s) => s.status === 'Available').length;
  const highRiskCount = effectiveAllZones.filter(
    (z) => z.riskCategory === 'HIGH' || z.riskCategory === 'VERY HIGH'
  ).length;
  const bothVerified =
    chennaiVerification.sufficientEvidence && nilgirisVerification.sufficientEvidence;

  const constrainedCount = activeInfra.filter((i) => i.accessibilityStatus === 'Constrained').length;
  const isolatedCount = activeInfra.filter(
    (i) => i.accessibilityStatus === 'Potentially Isolated'
  ).length;

  const selectedZoneObsTime =
    selectedZone?.zone.hazard === 'nilgiris-landslide'
      ? formatShortObsTime(nilgirisPayload?.retrievedAt)
      : formatShortObsTime(chennaiPayload?.retrievedAt);

  return (
    <div className="space-y-4">
      {/* Top Heading & Compact Operational Status */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#111C2D] border border-[#23354F] rounded-md px-4 py-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display font-bold text-lg text-[#E8EEF5] tracking-tight">
              Mission Control
            </h1>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span
              className={`font-mono text-xs font-semibold ${
                bothVerified ? 'text-[#36C99A]' : 'text-[#F05D5E]'
              }`}
            >
              {bothVerified ? 'SYSTEM OPERATIONAL' : 'INSUFFICIENT EVIDENCE'}
            </span>
            {activeScenario && showSimulatedOverlay && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono text-xs font-semibold text-[#F5A623]">
                  SIMULATED OVERLAY ACTIVE
                </span>
              </>
            )}
          </div>
          <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Operational Scope:{' '}
              <span className="text-[#22D3EE] font-medium">
                {selectedRegion === 'chennai'
                  ? 'Chennai Urban Flood Basin (13.08°N, 80.27°E)'
                  : selectedRegion === 'nilgiris'
                    ? 'The Nilgiris Escarpment (11.41°N, 76.70°E)'
                    : 'Tamil Nadu Dual-Hazard Watch (Chennai + The Nilgiris)'}
              </span>
            </span>
            <span className="hidden sm:inline text-slate-600" aria-hidden="true">|</span>
            <nav aria-label="ProofLoop analytical workflow" className="inline-flex flex-wrap items-center gap-1 text-[11px]">
              {(
                [
                  ['evidence-vault', '1. Evidence'],
                  ['flood-intelligence', '2. Hazard'],
                  ['infrastructure', '3. Infra'],
                  ['scenario-lab', '4. Scenario'],
                  ['reports', '5. Agents & Report'],
                ] as const
              ).map(([pageId, stepLabel], idx) => (
                <span key={pageId} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onNavigate(pageId)}
                    className="text-slate-300 hover:text-[#22D3EE] transition-colors font-mono"
                  >
                    {stepLabel}
                  </button>
                  {idx < 4 && (
                    <span className="text-slate-600" aria-hidden="true">
                      →
                    </span>
                  )}
                </span>
              ))}
            </nav>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Region filter">
          {(
            [
              ['all', 'All TN'],
              ['chennai', 'Chennai Floods'],
              ['nilgiris', 'Nilgiris Landslides'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={selectedRegion === id}
              onClick={() => onChangeRegion(id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedRegion === id
                  ? 'bg-[#22D3EE] text-[#0B1220]'
                  : 'bg-[#18263A] text-slate-300 hover:text-white border border-[#273B59]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Compact Summary Indicators */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#111C2D] border border-[#23354F] rounded-md px-4 py-3">
          <div className="text-[11px] text-slate-400">Monitored Regions</div>
          <div className="font-mono text-xl font-bold text-[#E8EEF5] tabular-nums mt-0.5">
            {selectedRegion === 'all' ? '2 Active' : '1 Focused'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Chennai ({chennaiZones.length} basins) · Nilgiris ({nilgirisZones.length} sectors)
          </div>
        </div>

        <div className="bg-[#111C2D] border border-[#23354F] rounded-md px-4 py-3">
          <div className="text-[11px] text-slate-400">Verified Data Sources</div>
          <div className="font-mono text-xl font-bold text-[#22D3EE] tabular-nums mt-0.5">
            {availSources} / {allSources.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Live APIs + institutional portals audited
          </div>
        </div>

        <div className="bg-[#111C2D] border border-[#23354F] rounded-md px-4 py-3">
          <div className="text-[11px] text-slate-400">Assessment Status</div>
          <div
            className={`font-mono text-xl font-bold tabular-nums mt-0.5 ${
              bothVerified ? 'text-[#36C99A]' : 'text-[#F05D5E]'
            }`}
          >
            {bothVerified ? 'VERIFIED' : 'LIMITED'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {chennaiVerification.overallConfidence} Chennai · {nilgirisVerification.overallConfidence} Nilgiris
          </div>
        </div>

        <div className="bg-[#111C2D] border border-[#23354F] rounded-md px-4 py-3">
          <div className="text-[11px] text-slate-400">Active Priority Alerts</div>
          <div
            className={`font-mono text-xl font-bold tabular-nums mt-0.5 ${
              highRiskCount > 0 ? 'text-[#F5A623]' : 'text-[#36C99A]'
            }`}
          >
            {highRiskCount} Sectors
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {chennaiPayload?.gdacsFloodAlertsNearby.length ?? 0} GDACS flood bulletins nearby
          </div>
        </div>
      </div>

      {/* Main Split: ~65% Central Interactive Map + ~35% Selected Sector & Priorities Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT (~65%): Main Interactive Geographical Map */}
        <div className="lg:col-span-8 bg-[#111C2D] border border-[#23354F] rounded-md p-3.5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#E8EEF5]">
              <Layers className="w-4 h-4 text-[#22D3EE]" />
              <span>
                {selectedRegion === 'chennai'
                  ? 'Chennai Urban Flood Risk & Drainage Basins'
                  : selectedRegion === 'nilgiris'
                    ? 'The Nilgiris Landslide Susceptibility & Ghat Corridors'
                    : 'Tamil Nadu Dual-Hazard Geospatial View (Flood + Landslide)'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
              {selectedRegion !== 'nilgiris' && (
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showFloodLayer}
                    onChange={(e) => setShowFloodLayer(e.target.checked)}
                    className="accent-[#22D3EE]"
                  />
                  <span>Flood</span>
                </label>
              )}
              {selectedRegion !== 'chennai' && (
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showLandslideLayer}
                    onChange={(e) => setShowLandslideLayer(e.target.checked)}
                    className="accent-[#F5A623]"
                  />
                  <span>Landslide</span>
                </label>
              )}
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showInfraLayer}
                  onChange={(e) => setShowInfraLayer(e.target.checked)}
                  className="accent-[#36C99A]"
                />
                <span>OSM Nodes</span>
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCorridorsLayer}
                  onChange={(e) => setShowCorridorsLayer(e.target.checked)}
                  className="accent-[#22D3EE]"
                />
                <span>Corridors</span>
              </label>
              {activeScenario && (
                <label className="inline-flex items-center gap-1 cursor-pointer text-[#F5A623]">
                  <input
                    type="checkbox"
                    checked={showSimulatedOverlay}
                    onChange={(e) => setShowSimulatedOverlay(e.target.checked)}
                    className="accent-[#F5A623]"
                  />
                  <span className="font-mono font-semibold">SIMULATED</span>
                </label>
              )}
              <button
                type="button"
                onClick={() => onNavigate('geospatial-map')}
                className="inline-flex items-center gap-1 text-[#22D3EE] hover:underline font-medium"
              >
                <span>Full Map</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <LeafletMap
            center={mapCenter}
            zoom={mapZoom}
            zones={effectiveAllZones}
            corridors={mapCorridors}
            markers={mapMarkers}
            selectedZoneId={selectedZone?.zone.id}
            onSelectZone={(id) => {
              setSelectedZoneId(id);
              setRightPanelTab('sector');
            }}
            heightClass="h-[510px]"
            darkOpsStyle={darkOpsStyle}
            regionLabel={
              selectedRegion === 'all'
                ? 'Tamil Nadu Overview (OpenStreetMap)'
                : selectedRegion === 'chennai'
                  ? 'Chennai Basin (OpenStreetMap)'
                  : 'The Nilgiris (OpenStreetMap)'
            }
          />
        </div>

        {/* RIGHT (~35%): Selected-Sector Intelligence + Top 5 Response Priorities */}
        <aside className="lg:col-span-4 bg-[#111C2D] border border-[#23354F] rounded-md p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            {/* Segmented Mode Switch: Sector Intelligence vs Top 5 Priorities */}
            <div className="flex items-center justify-between gap-2 border-b border-[#20324B] pb-2.5">
              <div
                role="tablist"
                aria-label="Mission Control inspector view"
                className="flex items-center gap-1 bg-[#0B1220] p-0.5 rounded border border-[#23354F]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightPanelTab === 'sector'}
                  onClick={() => setRightPanelTab('sector')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                    rightPanelTab === 'sector'
                      ? 'bg-[#22D3EE] text-[#0B1220]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Sector Intelligence
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightPanelTab === 'priorities'}
                  onClick={() => setRightPanelTab('priorities')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                    rightPanelTab === 'priorities'
                      ? 'bg-[#22D3EE] text-[#0B1220]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Top 5 Priorities
                </button>
              </div>
              {selectedZone && (
                <ClassificationLabel classification={selectedZone.dataClassification} />
              )}
            </div>

            {/* VIEW 1: SELECTED SECTOR INTELLIGENCE */}
            {rightPanelTab === 'sector' && selectedZone && (
              <div className="space-y-3 text-xs">
                {/* Sector Selector + Identity */}
                <div className="space-y-1.5">
                  <select
                    value={selectedZone.zone.id}
                    onChange={(e) => setSelectedZoneId(e.target.value)}
                    aria-label="Select monitored sector"
                    className="w-full bg-[#18263A] border border-[#273B59] rounded px-2.5 py-1.5 text-xs font-semibold text-[#E8EEF5] focus:outline-none focus:border-[#22D3EE]"
                  >
                    {effectiveAllZones.map((z) => (
                      <option key={z.zone.id} value={z.zone.id}>
                        {z.zone.name} ({z.compositeScore}/100)
                      </option>
                    ))}
                  </select>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      {selectedZone.zone.hazard === 'chennai-flood'
                        ? 'Chennai Urban Flooding'
                        : 'Nilgiris Landslide Susceptibility'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {selectedZone.zone.latitude.toFixed(3)}°N, {selectedZone.zone.longitude.toFixed(3)}°E
                    </span>
                  </div>
                </div>

                {/* Score & Formula Bar (Consistent Baseline vs Simulated) */}
                <div className="bg-[#18263A] border border-[#23354F] rounded p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      {selectedZone.isSimulated ? 'SIMULATED Hazard Score' : 'Hazard Assessment Score'}
                    </span>
                    <RiskCategoryLabel
                      category={selectedZone.riskCategory}
                      score={selectedZone.compositeScore}
                    />
                  </div>

                  {selectedZone.isSimulated && selectedBaselineZone && (
                    <div className="font-mono text-[11px] text-[#F5A623] tabular-nums">
                      Baseline Live Score: {selectedBaselineZone.compositeScore}/100 → Simulated:{' '}
                      {selectedZone.compositeScore}/100 (
                      {selectedZone.compositeScore - selectedBaselineZone.compositeScore >= 0 ? '+' : ''}
                      {selectedZone.compositeScore - selectedBaselineZone.compositeScore})
                    </div>
                  )}

                  {selectedSectorPriority && (
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-[#23354F]">
                      <span>Priority Rank #{selectedSectorPriority.rank} (55% Haz + 25% Pop + 20% Access)</span>
                      <span className="font-mono font-semibold text-[#22D3EE] tabular-nums">
                        {selectedSectorPriority.priorityScore}/100
                      </span>
                    </div>
                  )}
                </div>

                {/* Dynamic Telemetry Grid: Rainfall, Terrain, Confidence & Freshness */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-[#18263A] border border-[#23354F] rounded p-2">
                    <div className="text-[10px] text-slate-400">Rainfall (24h / 7d)</div>
                    <div className="font-mono font-semibold text-[#22D3EE] tabular-nums mt-0.5">
                      {selectedZone.zone.hazard === 'chennai-flood'
                        ? chennaiPayload
                          ? `${chennaiPayload.forecast24hMm} / ${chennaiPayload.antecedent7dMm} mm`
                          : '—'
                        : nilgirisPayload
                          ? `${nilgirisPayload.forecast24hMm} / ${nilgirisPayload.antecedent7dMm} mm`
                          : '—'}
                    </div>
                  </div>
                  <div className="bg-[#18263A] border border-[#23354F] rounded p-2">
                    <div className="text-[10px] text-slate-400">Terrain (Elev / Slope)</div>
                    <div className="font-mono font-semibold text-[#E8EEF5] tabular-nums mt-0.5">
                      {selectedZone.zone.meanElevationM} m · {selectedZone.zone.typicalSlopeDeg}°
                    </div>
                  </div>
                  <div className="bg-[#18263A] border border-[#23354F] rounded p-2">
                    <div className="text-[10px] text-slate-400">Evidence Confidence</div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <ConfidenceLabel tier={selectedSectorVerification.overallConfidence} />
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        ({selectedSectorVerification.availableCount}/
                        {selectedSectorVerification.sources.length})
                      </span>
                    </div>
                  </div>
                  <div className="bg-[#18263A] border border-[#23354F] rounded p-2">
                    <div className="text-[10px] text-slate-400">Last Observation</div>
                    <div className="font-mono text-[11px] text-slate-200 tabular-nums mt-0.5 truncate">
                      {selectedZoneObsTime}
                    </div>
                  </div>
                </div>

                {/* Expandable Contributing Factors */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold">Contributing Factors (Click to expand)</span>
                    <span className="font-mono text-[10px]">
                      {selectedZone.zone.hazard === 'chennai-flood' ? '30/25/25/20%' : '35/25/20/20%'}
                    </span>
                  </div>
                  <div className="divide-y divide-[#1E2E46] bg-[#18263A]/60 border border-[#23354F] rounded">
                    {selectedZone.factors.map((f) => {
                      const isOpen = expandedFactorId === f.factorId;
                      return (
                        <div key={f.factorId}>
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => setExpandedFactorId(isOpen ? null : f.factorId)}
                            className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#18263A] transition-colors"
                          >
                            <span className="flex items-center gap-1.5 text-[11px] text-slate-200 truncate">
                              {isOpen ? (
                                <ChevronDown className="w-3 h-3 text-[#22D3EE] shrink-0" />
                              ) : (
                                <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                              )}
                              <span className="truncate">
                                {f.label} ({f.weightPercent}%)
                              </span>
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-[#22D3EE] tabular-nums shrink-0">
                              +{f.weightedContribution}
                            </span>
                          </button>
                          {isOpen && (
                            <div className="px-3 pb-2 pt-0.5 text-[11px] text-slate-300 space-y-0.5 bg-[#0B1220]/50">
                              <div className="font-mono text-[#E8EEF5]">{f.rawMeasurement}</div>
                              <div className="text-slate-400">
                                Normalized {(f.normalizedScore * 100).toFixed(0)}% × {f.weightPercent}% —{' '}
                                {f.justification}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Infrastructure Exposure + Evidence Summary */}
                <div className="bg-[#18263A]/60 border border-[#23354F] rounded p-2.5 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-300">Sector Infrastructure Exposure</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {selectedSectorInfra.length} OSM nodes
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {selectedSectorInfra.filter((i) => i.accessibilityStatus === 'Potentially Isolated').length}{' '}
                    isolated ·{' '}
                    {selectedSectorInfra.filter((i) => i.accessibilityStatus === 'Constrained').length}{' '}
                    constrained ·{' '}
                    {selectedSectorInfra.filter((i) => i.accessibilityStatus === 'Accessible').length}{' '}
                    accessible
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Evidence:{' '}
                    {selectedSectorVerification.sources
                      .filter((s) => s.status === 'Available')
                      .map((s) => s.name.split('(')[0].trim())
                      .join(', ') || 'Telemetry missing'}
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 2: TOP 5 RESPONSE PRIORITIES (SCENARIO-RESPONSIVE) */}
            {rightPanelTab === 'priorities' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Ranked by Priority Index (55% Haz · 25% Pop · 20% Access)</span>
                  {activeScenario && showSimulatedOverlay && (
                    <span className="font-mono font-semibold text-[#F5A623]">SIMULATED</span>
                  )}
                </div>

                <div className="divide-y divide-[#1E2E46] max-h-[395px] overflow-y-auto pr-1">
                  {effectivePriorities.slice(0, 5).map((p) => (
                    <button
                      key={p.zoneId}
                      type="button"
                      onClick={() => {
                        setSelectedZoneId(p.zoneId);
                        setRightPanelTab('sector');
                      }}
                      className="w-full py-2.5 px-2 text-left hover:bg-[#18263A]/70 rounded transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#E8EEF5] truncate">
                          <span className="font-mono text-[#22D3EE] mr-1.5">#{p.rank}</span>
                          {p.zoneName}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#22D3EE] tabular-nums shrink-0">
                          PI {p.priorityScore}/100
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-400 font-mono tabular-nums">
                        <span>
                          Hazard {p.hazardScore}/100 ({p.riskCategory})
                        </span>
                        <span>
                          {p.affectedFacilitiesCount} OSM ({p.isolatedFacilitiesCount} isol)
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">
                        Drivers: {p.topFactors.join(' · ')}
                      </div>
                      <div className="text-[11px] text-slate-400 line-clamp-2">
                        {p.recommendedAdvisory}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#20324B]">
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  selectedZone?.zone.hazard === 'nilgiris-landslide'
                    ? 'landslide-intelligence'
                    : 'flood-intelligence'
                )
              }
              className="px-3 py-2 rounded bg-[#18263A] hover:bg-[#20324B] border border-[#273B59] text-xs font-semibold text-[#22D3EE] transition-colors whitespace-nowrap"
            >
              {selectedZone?.zone.hazard === 'nilgiris-landslide'
                ? 'Landslide Module'
                : 'Flood Module'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('scenario-lab')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[#22D3EE] hover:bg-cyan-300 text-[#0B1220] text-xs font-bold transition-colors whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Scenario Lab</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Bottom Compact 4-Section Operational Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* 1. Recent Assessments (Baseline Live Formula — always consistent with Sector Intelligence Baseline) */}
        <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold text-[#E8EEF5]">Recent Assessments</span>
            <span className="font-mono text-[10px] text-slate-400">Baseline Hazard</span>
          </div>
          <div className="divide-y divide-[#1E2E46] text-xs">
            {baselineAllZones.slice(0, 4).map((z) => {
              const simMatch =
                activeScenario && showSimulatedOverlay
                  ? effectiveAllZones.find((ez) => ez.zone.id === z.zone.id && ez.isSimulated)
                  : undefined;
              return (
                <button
                  key={z.zone.id}
                  type="button"
                  onClick={() => {
                    setSelectedZoneId(z.zone.id);
                    setRightPanelTab('sector');
                  }}
                  className="w-full py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#18263A]/50 px-1 rounded"
                >
                  <span className="text-slate-300 truncate">{z.zone.name}</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <RiskCategoryLabel category={z.riskCategory} score={z.compositeScore} />
                    {simMatch && (
                      <span className="font-mono text-[10px] text-[#F5A623] tabular-nums">
                        →{simMatch.compositeScore}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Data-Source Updates */}
        <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold text-[#E8EEF5]">Data-Source Updates</span>
            <button
              type="button"
              onClick={() => onNavigate('evidence-vault')}
              className="text-[11px] text-[#22D3EE] hover:underline"
            >
              Vault
            </button>
          </div>
          <div className="divide-y divide-[#1E2E46] text-xs">
            {allSources.slice(0, 4).map((s) => (
              <div key={s.name} className="py-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-slate-300 truncate">{s.name}</div>
                  <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                    Obs: {formatObservationLabel(s.observationDate)}
                  </div>
                </div>
                <AvailabilityLabel status={s.status} />
              </div>
            ))}
          </div>
        </section>

        {/* 3. Infrastructure Impact Summary */}
        <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold text-[#E8EEF5]">Infrastructure Impact</span>
            <button
              type="button"
              onClick={() => onNavigate('infrastructure')}
              className="text-[11px] text-[#22D3EE] hover:underline"
            >
              Inspect
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono">
            <div className="bg-[#18263A] rounded p-2">
              <div className="text-sm font-bold text-[#E8EEF5] tabular-nums">{activeInfra.length}</div>
              <div className="text-[10px] text-slate-400">OSM Total</div>
            </div>
            <div className="bg-[#18263A] rounded p-2">
              <div className="text-sm font-bold text-[#F5A623] tabular-nums">{constrainedCount}</div>
              <div className="text-[10px] text-slate-400">Constrained</div>
            </div>
            <div className="bg-[#18263A] rounded p-2">
              <div className="text-sm font-bold text-[#F05D5E] tabular-nums">{isolatedCount}</div>
              <div className="text-[10px] text-slate-400">Isolated</div>
            </div>
          </div>
          <div className="text-[11px] text-slate-400">
            Live OpenStreetMap Overpass hospitals, shelters &amp; stations.
          </div>
        </section>

        {/* 4. Scenario Lab Status */}
        <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold text-[#E8EEF5]">Scenario Lab Status</span>
            <button
              type="button"
              onClick={() => onNavigate('scenario-lab')}
              className="text-[11px] text-[#22D3EE] hover:underline"
            >
              Open Lab
            </button>
          </div>
          {activeScenario ? (
            <div className="space-y-1 text-xs">
              <div className="font-mono text-[11px] text-[#F5A623] font-semibold">
                SIMULATED · {activeScenario.targetSimulated.zone.name}
              </div>
              <div className="text-slate-300 font-mono tabular-nums">
                Hazard: {activeScenario.targetBaseline.compositeScore} →{' '}
                <span className="text-[#F5A623] font-bold">
                  {activeScenario.targetSimulated.compositeScore}/100
                </span>{' '}
                ({activeScenario.scoreDelta >= 0 ? '+' : ''}
                {activeScenario.scoreDelta})
              </div>
              <div className="text-[11px] text-slate-400">
                +{activeScenario.newlyIsolatedCount} newly isolated facilities · Priorities updated
              </div>
            </div>
          ) : (
            <div className="space-y-1.5 text-xs text-slate-400">
              <div>No active hypothetical simulation applied.</div>
              <button
                type="button"
                onClick={() => onNavigate('scenario-lab')}
                className="text-[#22D3EE] hover:underline font-medium"
              >
                Run rainfall &amp; road-closure simulation →
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
