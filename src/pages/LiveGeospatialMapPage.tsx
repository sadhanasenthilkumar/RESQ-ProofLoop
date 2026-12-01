import { Layers, MapPin, Navigation, Search } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  LeafletMap,
  type MapMarkerItem,
  type MapPolylineItem,
} from '../components/LeafletMap.tsx';
import {
  AvailabilityLabel,
  ClassificationLabel,
  RiskCategoryLabel,
} from '../components/StatusIndicators.tsx';
import { searchLocationsApi } from '../services/api.ts';
import {
  ALL_RESQ_ZONES,
  CHENNAI_CENTER,
  CHENNAI_WATER_AND_CORRIDORS,
  NILGIRIS_CENTER,
  NILGIRIS_CORRIDORS,
  ROAD_CLOSURE_OPTIONS,
} from '../shared/tamilNaduData.ts';
import type {
  ChennaiFloodPayload,
  GeocodedLocation,
  InfrastructureImpactItem,
  NilgirisLandslidePayload,
  ScenarioComparisonResult,
  ZoneRiskAssessment,
} from '../shared/types.ts';
import { formatObservationLabel } from '../shared/validation.ts';

interface LiveGeospatialMapPageProps {
  chennaiPayload: ChennaiFloodPayload | null;
  nilgirisPayload: NilgirisLandslidePayload | null;
  chennaiZones: ZoneRiskAssessment[];
  nilgirisZones: ZoneRiskAssessment[];
  chennaiInfra: InfrastructureImpactItem[];
  nilgirisInfra: InfrastructureImpactItem[];
  activeScenario: ScenarioComparisonResult | null;
  darkOpsStyle: boolean;
  onToggleDarkOpsStyle: (next: boolean) => void;
}

export function LiveGeospatialMapPage({
  chennaiPayload,
  nilgirisPayload,
  chennaiZones,
  nilgirisZones,
  chennaiInfra,
  nilgirisInfra,
  activeScenario,
  darkOpsStyle,
  onToggleDarkOpsStyle,
}: LiveGeospatialMapPageProps) {
  const [regionFocus, setRegionFocus] = useState<'chennai' | 'nilgiris'>('chennai');
  const [customCenter, setCustomCenter] = useState<[number, number] | null>(null);
  const [mapZoom, setMapZoom] = useState<number>(11);

  const [showFloodZones, setShowFloodZones] = useState(true);
  const [showLandslideZones, setShowLandslideZones] = useState(true);
  const [showRoadAndWater, setShowRoadAndWater] = useState(true);
  const [showInfrastructure, setShowInfrastructure] = useState(true);
  const [showHistorical, setShowHistorical] = useState(true);
  const [showSimulatedOverlay, setShowSimulatedOverlay] = useState(true);

  const [selectedZoneId, setSelectedZoneId] = useState<string>('chn-velachery');
  const [selectedFeatureTitle, setSelectedFeatureTitle] = useState<string | null>(null);
  const [selectedFeatureDetail, setSelectedFeatureDetail] = useState<string | null>(null);

  // Location Search (Sector + Live Open-Meteo Geocoding)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodedLocation[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const centerCoords: [number, number] =
    customCenter ??
    (regionFocus === 'chennai'
      ? [CHENNAI_CENTER.latitude, CHENNAI_CENTER.longitude]
      : [NILGIRIS_CENTER.latitude, NILGIRIS_CENTER.longitude]);

  const activeZones = useMemo(() => {
    const floodList =
      showSimulatedOverlay && activeScenario?.input.hazard === 'chennai-flood'
        ? activeScenario.simulatedZones
        : chennaiZones;
    const slideList =
      showSimulatedOverlay && activeScenario?.input.hazard === 'nilgiris-landslide'
        ? activeScenario.simulatedZones
        : nilgirisZones;

    return [
      ...(showFloodZones ? floodList : []),
      ...(showLandslideZones ? slideList : []),
    ];
  }, [
    showFloodZones,
    showLandslideZones,
    showSimulatedOverlay,
    activeScenario,
    chennaiZones,
    nilgirisZones,
  ]);

  const corridors = useMemo<MapPolylineItem[]>(() => {
    const list: MapPolylineItem[] = [];
    if (showRoadAndWater) {
      for (const wb of CHENNAI_WATER_AND_CORRIDORS) {
        list.push({
          id: wb.id,
          name: wb.name,
          coordinates: wb.coordinates,
          color: wb.type === 'marshland' ? '#0EA5E9' : '#22D3EE',
          weight: 3.5,
          classification: 'Observed',
          subtitle: wb.vulnerabilityNote,
        });
      }
      for (const cor of NILGIRIS_CORRIDORS) {
        list.push({
          id: cor.id,
          name: cor.name,
          coordinates: cor.coordinates,
          color: '#F5A623',
          weight: 4,
          classification: 'Observed',
          subtitle: cor.vulnerabilityNote,
        });
      }
    }

    if (showSimulatedOverlay && activeScenario && activeScenario.input.closedRoadId !== 'none') {
      const road = ROAD_CLOSURE_OPTIONS.find((r) => r.id === activeScenario.input.closedRoadId);
      if (road) {
        list.push({
          id: `sim-road-${road.id}`,
          name: `SIMULATED ROAD CLOSURE: ${road.name}`,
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
  }, [showRoadAndWater, showSimulatedOverlay, activeScenario]);

  const markers = useMemo<MapMarkerItem[]>(() => {
    const items: MapMarkerItem[] = [];

    if (showInfrastructure) {
      for (const item of [...chennaiInfra, ...nilgirisInfra]) {
        items.push({
          id: `fac-${item.facility.id}`,
          latitude: item.facility.latitude,
          longitude: item.facility.longitude,
          title: `${item.facility.name} (${item.facility.category})`,
          subtitle: `${item.accessibilityStatus} · ${item.nearestZoneName} · ${item.blockingReason}`,
          classification:
            item.accessibilityStatus === 'Potentially Isolated' ? 'Simulated' : 'Observed',
          color:
            item.accessibilityStatus === 'Potentially Isolated'
              ? '#F05D5E'
              : item.accessibilityStatus === 'Constrained'
                ? '#F5A623'
                : '#36C99A',
          radius: 5.5,
          onClick: () => {
            setSelectedFeatureTitle(item.facility.name);
            setSelectedFeatureDetail(
              `${item.facility.category.toUpperCase()} · ${item.accessibilityStatus} · ${item.blockingReason}`
            );
          },
        });
      }
    }

    if (showHistorical) {
      for (const h of chennaiPayload?.historicalEvents ?? []) {
        items.push({
          id: `hist-${h.id}`,
          latitude: h.latitude,
          longitude: h.longitude,
          title: `Historical Flood: ${h.title}`,
          subtitle: `${h.dateIso.slice(0, 10)} · ${h.rainfallContext}`,
          classification: 'Observed',
          color: '#22D3EE',
          radius: 6.5,
          onClick: () => {
            setSelectedFeatureTitle(h.title);
            setSelectedFeatureDetail(`${h.dateIso.slice(0, 10)} · ${h.observedImpact}`);
          },
        });
      }
      for (const h of (nilgirisPayload?.historicalLandslides ?? []).slice(0, 12)) {
        items.push({
          id: `hist-${h.id}`,
          latitude: h.latitude,
          longitude: h.longitude,
          title: `Historical Slide: ${h.title}`,
          subtitle: `${h.dateIso.slice(0, 10)} · ${h.rainfallContext}`,
          classification: 'Observed',
          color: '#F5A623',
          radius: 5.5,
          onClick: () => {
            setSelectedFeatureTitle(h.title);
            setSelectedFeatureDetail(`${h.dateIso.slice(0, 10)} · ${h.observedImpact}`);
          },
        });
      }
    }

    return items;
  }, [
    showInfrastructure,
    showHistorical,
    chennaiInfra,
    nilgirisInfra,
    chennaiPayload,
    nilgirisPayload,
  ]);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearchError(null);

    const localMatch = ALL_RESQ_ZONES.find((z) =>
      z.name.toLowerCase().includes(q.toLowerCase())
    );
    if (localMatch) {
      setSearchResults([]);
      setRegionFocus(localMatch.region);
      setCustomCenter([localMatch.latitude, localMatch.longitude]);
      setMapZoom(13);
      setSelectedZoneId(localMatch.id);
      setSelectedFeatureTitle(localMatch.name);
      setSelectedFeatureDetail(localMatch.drainageOrLandCoverNote);
      return;
    }

    setSearchLoading(true);
    try {
      const res = await searchLocationsApi(q);
      setSearchResults(res.results.slice(0, 5));
      if (res.results.length === 0) {
        setSearchError('No matching sector or Open-Meteo location found.');
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Location search failed.');
    } finally {
      setSearchLoading(false);
    }
  }

  const selectedZone =
    activeZones.find((z) => z.zone.id === selectedZoneId) ?? activeZones[0] ?? null;

  const agencyLayers = [
    ...(chennaiPayload?.sarAndBhuvanStatus ?? []),
    ...(nilgirisPayload?.gsiAndBhuvanStatus ?? []),
  ];

  return (
    <div className="space-y-4">
      {/* Control Toolbar: Region Jump, Search, Layer Controls, Tile Mode */}
      <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5 mr-1">
              <Navigation className="w-3.5 h-3.5 text-[#22D3EE]" />
              Region:
            </span>
            <button
              type="button"
              onClick={() => {
                setRegionFocus('chennai');
                setCustomCenter(null);
                setMapZoom(11);
                setSelectedZoneId('chn-velachery');
              }}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                regionFocus === 'chennai' && !customCenter
                  ? 'bg-[#22D3EE] text-[#0B1220]'
                  : 'bg-[#18263A] text-slate-300 border border-[#273B59] hover:text-white'
              }`}
            >
              Chennai Basin
            </button>
            <button
              type="button"
              onClick={() => {
                setRegionFocus('nilgiris');
                setCustomCenter(null);
                setMapZoom(11);
                setSelectedZoneId('nlg-coonoor');
              }}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                regionFocus === 'nilgiris' && !customCenter
                  ? 'bg-[#22D3EE] text-[#0B1220]'
                  : 'bg-[#18263A] text-slate-300 border border-[#273B59] hover:text-white'
              }`}
            >
              The Nilgiris
            </button>

            <div className="flex items-center border border-[#273B59] rounded overflow-hidden text-xs ml-2">
              <button
                type="button"
                onClick={() => onToggleDarkOpsStyle(true)}
                className={`px-2.5 py-1.5 font-medium ${
                  darkOpsStyle ? 'bg-[#18263A] text-[#22D3EE]' : 'bg-[#0B1220] text-slate-400'
                }`}
              >
                Dark Ops
              </button>
              <button
                type="button"
                onClick={() => onToggleDarkOpsStyle(false)}
                className={`px-2.5 py-1.5 font-medium ${
                  !darkOpsStyle ? 'bg-[#18263A] text-[#22D3EE]' : 'bg-[#0B1220] text-slate-400'
                }`}
              >
                OSM Standard
              </button>
            </div>
          </div>

          {/* Location Search */}
          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search ward, ghat, or Tamil Nadu town"
                placeholder="Search ward, ghat, or Tamil Nadu town..."
                className="w-full bg-[#18263A] border border-[#273B59] rounded pl-8 pr-3 py-1.5 text-xs text-[#E8EEF5] placeholder:text-slate-400 focus:outline-none focus:border-[#22D3EE]"
              />
            </div>
            <button
              type="submit"
              disabled={searchLoading}
              className="px-3 py-1.5 rounded bg-[#22D3EE] hover:bg-cyan-300 text-[#0B1220] text-xs font-bold shrink-0"
            >
              {searchLoading ? 'Finding...' : 'Locate'}
            </button>
          </form>
        </div>

        {searchError && <div className="text-xs text-[#F05D5E]">{searchError}</div>}

        {searchResults.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {searchResults.map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  setCustomCenter([loc.latitude, loc.longitude]);
                  setMapZoom(12);
                  setSelectedFeatureTitle(`${loc.name}, ${loc.admin1 ?? loc.country}`);
                  setSelectedFeatureDetail(
                    `Geocoded coordinates: ${loc.latitude.toFixed(4)}°N, ${loc.longitude.toFixed(4)}°E`
                  );
                  setSearchResults([]);
                }}
                className="px-2.5 py-1 rounded bg-[#18263A] border border-[#273B59] hover:border-[#22D3EE] text-xs text-slate-200"
              >
                {loc.name} ({loc.admin1 ?? loc.country})
              </button>
            ))}
          </div>
        )}

        {/* Layer Switches */}
        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#20324B] text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5 text-slate-400 font-semibold">
            <Layers className="w-3.5 h-3.5 text-[#22D3EE]" />
            Layers:
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showFloodZones}
              onChange={(e) => setShowFloodZones(e.target.checked)}
              className="accent-[#22D3EE]"
            />
            <span>Flood Zones (Calculated)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showLandslideZones}
              onChange={(e) => setShowLandslideZones(e.target.checked)}
              className="accent-[#F5A623]"
            />
            <span>Landslide Sectors (Calculated)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showRoadAndWater}
              onChange={(e) => setShowRoadAndWater(e.target.checked)}
              className="accent-[#22D3EE]"
            />
            <span>Roads &amp; Waterways (Observed)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showInfrastructure}
              onChange={(e) => setShowInfrastructure(e.target.checked)}
              className="accent-[#36C99A]"
            />
            <span>OSM Facilities (Observed)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showHistorical}
              onChange={(e) => setShowHistorical(e.target.checked)}
              className="accent-[#22D3EE]"
            />
            <span>Historical Events</span>
          </label>
          {activeScenario && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#F5A623] font-semibold">
              <input
                type="checkbox"
                checked={showSimulatedOverlay}
                onChange={(e) => setShowSimulatedOverlay(e.target.checked)}
                className="accent-[#F5A623]"
              />
              <span>SIMULATED Overlays</span>
            </label>
          )}
        </div>
      </div>

      {/* Main Map Viewport + Feature Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-[#111C2D] border border-[#23354F] rounded-md p-3.5">
          <LeafletMap
            center={centerCoords}
            zoom={mapZoom}
            zones={activeZones}
            corridors={corridors}
            markers={markers}
            selectedZoneId={selectedZoneId}
            onSelectZone={(id) => {
              setSelectedZoneId(id);
              setSelectedFeatureTitle(null);
            }}
            heightClass="h-[560px]"
            darkOpsStyle={darkOpsStyle}
          />
        </div>

        <aside className="lg:col-span-4 space-y-4">
          <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#20324B] pb-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E8EEF5]">
                <MapPin className="w-4 h-4 text-[#22D3EE]" />
                <span>Selected Location Inspector</span>
              </div>
              {selectedZone && (
                <ClassificationLabel classification={selectedZone.dataClassification} />
              )}
            </div>

            {selectedFeatureTitle && (
              <div className="bg-[#18263A] border border-[#22D3EE]/35 rounded p-3 space-y-1">
                <div className="font-mono text-[10px] text-[#36C99A] uppercase">
                  Clicked Map Feature
                </div>
                <div className="text-xs font-semibold text-[#E8EEF5]">{selectedFeatureTitle}</div>
                <div className="text-xs text-slate-300">{selectedFeatureDetail}</div>
              </div>
            )}

            {selectedZone && (
              <div className="space-y-3">
                <div>
                  <div className="font-display font-bold text-sm text-[#E8EEF5]">
                    {selectedZone.zone.name}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {selectedZone.zone.drainageOrLandCoverNote}
                  </div>
                </div>

                <div className="flex items-center justify-between bg-[#18263A] border border-[#23354F] rounded px-3 py-2">
                  <span className="text-xs text-slate-400">Calculated Risk</span>
                  <RiskCategoryLabel
                    category={selectedZone.riskCategory}
                    score={selectedZone.compositeScore}
                  />
                </div>

                <div className="space-y-1.5">
                  {selectedZone.factors.map((f) => (
                    <div key={f.factorId} className="text-xs space-y-0.5">
                      <div className="flex justify-between">
                        <span className="text-slate-300">
                          {f.label} ({f.weightPercent}%)
                        </span>
                        <span className="font-mono text-[#22D3EE] tabular-nums">
                          +{f.weightedContribution}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {f.rawMeasurement}
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-slate-300 bg-[#18263A] border border-[#23354F] rounded p-2.5">
                  {selectedZone.explanation}
                </p>
              </div>
            )}
          </section>

          {/* Satellite & Agency Portal Status */}
          <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-2.5">
            <h3 className="font-display font-semibold text-xs text-slate-300">
              Satellite &amp; Institutional Layer Feeds
            </h3>
            <div className="space-y-2">
              {agencyLayers.map((layer) => (
                <div
                  key={layer.name}
                  className="bg-[#18263A] border border-[#23354F] rounded p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#E8EEF5] truncate">{layer.name}</span>
                    <AvailabilityLabel status={layer.status} />
                  </div>
                  <div className="text-[11px] text-slate-300">{layer.detail}</div>
                  <div className="text-[10px] font-mono text-slate-400">
                    Obs: {formatObservationLabel(layer.observationDate)} · Quality: {layer.dataQuality}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
