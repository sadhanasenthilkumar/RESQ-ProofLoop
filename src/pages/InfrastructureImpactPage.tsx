import { Building2, Plus, Route, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { LeafletMap, type MapMarkerItem, type MapPolylineItem } from '../components/LeafletMap.tsx';
import { fetchEstimatedRouteApi } from '../services/api.ts';
import { computeAvailableQuantity } from '../shared/resources.ts';
import {
  CHENNAI_CENTER,
  CHENNAI_WATER_AND_CORRIDORS,
  NILGIRIS_CENTER,
  NILGIRIS_CORRIDORS,
  ROAD_CLOSURE_OPTIONS,
} from '../shared/tamilNaduData.ts';
import type {
  EstimatedRouteResponse,
  InfrastructureImpactItem,
  RescueFacilitiesResponse,
  RescueFacilityCategory,
  ResourceCategory,
  ResourceItem,
  ScenarioComparisonResult,
  ZoneRiskAssessment,
} from '../shared/types.ts';
import {
  RESOURCE_CATEGORIES,
  sanitizePlainText,
  validateResourceInput,
} from '../shared/validation.ts';

interface InfrastructureImpactPageProps {
  chennaiInfra: InfrastructureImpactItem[];
  nilgirisInfra: InfrastructureImpactItem[];
  chennaiFacilitiesResp: RescueFacilitiesResponse | null;
  nilgirisFacilitiesResp: RescueFacilitiesResponse | null;
  chennaiZones: ZoneRiskAssessment[];
  nilgirisZones: ZoneRiskAssessment[];
  activeScenario: ScenarioComparisonResult | null;
  resources: ResourceItem[];
  includeReferenceData: boolean;
  darkOpsStyle: boolean;
  onAddResource: (item: ResourceItem) => void;
  onDeleteResource: (id: string) => void;
}

export function InfrastructureImpactPage({
  chennaiInfra,
  nilgirisInfra,
  chennaiFacilitiesResp,
  nilgirisFacilitiesResp,
  chennaiZones,
  nilgirisZones,
  activeScenario,
  resources,
  includeReferenceData,
  darkOpsStyle,
  onAddResource,
  onDeleteResource,
}: InfrastructureImpactPageProps) {
  const [region, setRegion] = useState<'chennai' | 'nilgiris'>('chennai');
  const [categoryFilter, setCategoryFilter] = useState<'all' | RescueFacilityCategory>('all');
  const [searchText, setSearchText] = useState('');
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [routeResp, setRouteResp] = useState<EstimatedRouteResponse | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const routeReqIdRef = useRef(0);

  const [resName, setResName] = useState('');
  const [resCategory, setResCategory] = useState<ResourceCategory>('Emergency vehicles');
  const [resTotal, setResTotal] = useState('6');
  const [resAllocated, setResAllocated] = useState('1');
  const [resUnit, setResUnit] = useState('units');
  const [resLocation, setResLocation] = useState('Guindy Staging Hub, Chennai');
  const [resRegion, setResRegion] = useState<'Chennai' | 'Nilgiris'>('Chennai');
  const [resErrors, setResErrors] = useState<Record<string, string>>({});

  // Merge active simulation road closure impact if it matches the currently inspected region
  const scenarioMatchesRegion =
    activeScenario &&
    ((region === 'chennai' && activeScenario.input.hazard === 'chennai-flood') ||
      (region === 'nilgiris' && activeScenario.input.hazard === 'nilgiris-landslide'));

  const baseInfra = region === 'chennai' ? chennaiInfra : nilgirisInfra;
  const activeInfra = scenarioMatchesRegion ? activeScenario.affectedInfrastructure : baseInfra;
  const activeZones = scenarioMatchesRegion
    ? activeScenario.simulatedZones
    : region === 'chennai'
      ? chennaiZones
      : nilgirisZones;
  const activeResp = region === 'chennai' ? chennaiFacilitiesResp : nilgirisFacilitiesResp;
  const originHub = region === 'chennai' ? CHENNAI_CENTER : NILGIRIS_CENTER;

  const filteredInfra = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return activeInfra.filter((item) => {
      if (categoryFilter !== 'all' && item.facility.category !== categoryFilter) return false;
      if (q) {
        const hay = `${item.facility.name} ${item.facility.category.replace('_', ' ')} ${item.facility.address} ${item.nearestZoneName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeInfra, categoryFilter, searchText]);

  const counts = useMemo(() => {
    const isolated = activeInfra.filter(
      (i) => i.accessibilityStatus === 'Potentially Isolated'
    ).length;
    const constrained = activeInfra.filter((i) => i.accessibilityStatus === 'Constrained').length;
    const accessible = activeInfra.filter((i) => i.accessibilityStatus === 'Accessible').length;
    return { isolated, constrained, accessible };
  }, [activeInfra]);

  const corridors = useMemo<MapPolylineItem[]>(() => {
    const base: MapPolylineItem[] =
      region === 'chennai'
        ? CHENNAI_WATER_AND_CORRIDORS.map((c) => ({
            id: c.id,
            name: c.name,
            coordinates: c.coordinates,
            color: '#22D3EE',
            weight: 3,
            classification: 'Observed',
            subtitle: c.vulnerabilityNote,
          }))
        : NILGIRIS_CORRIDORS.map((c) => ({
            id: c.id,
            name: c.name,
            coordinates: c.coordinates,
            color: '#F5A623',
            weight: 3.5,
            classification: 'Observed',
            subtitle: c.vulnerabilityNote,
          }));

    if (scenarioMatchesRegion && activeScenario.input.closedRoadId !== 'none') {
      const road = ROAD_CLOSURE_OPTIONS.find((r) => r.id === activeScenario.input.closedRoadId);
      if (road) {
        base.push({
          id: `inf-sim-${road.id}`,
          name: `SIMULATED DISRUPTION: ${road.name}`,
          coordinates: road.coordinates,
          color: '#F05D5E',
          weight: 5.5,
          dashed: true,
          classification: 'Simulated',
          subtitle: road.impactDescription,
        });
      }
    }
    return base;
  }, [region, scenarioMatchesRegion, activeScenario]);

  const mapMarkers = useMemo<MapMarkerItem[]>(() => {
    return filteredInfra.map((item) => ({
      id: item.facility.id,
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
      selected: item.facility.id === selectedFacilityId,
      onClick: () => setSelectedFacilityId(item.facility.id),
    }));
  }, [filteredInfra, selectedFacilityId]);

  async function handleEstimateRoute(item: InfrastructureImpactItem) {
    const reqId = ++routeReqIdRef.current;
    setSelectedFacilityId(item.facility.id);
    setRouteLoading(true);
    setRouteError(null);
    try {
      const res = await fetchEstimatedRouteApi(
        originHub.latitude,
        originHub.longitude,
        item.facility.latitude,
        item.facility.longitude
      );
      if (reqId === routeReqIdRef.current) {
        setRouteResp(res);
      }
    } catch (err) {
      if (reqId === routeReqIdRef.current) {
        setRouteError(err instanceof Error ? err.message : 'OSRM routing failed.');
      }
    } finally {
      if (reqId === routeReqIdRef.current) {
        setRouteLoading(false);
      }
    }
  }

  const visibleResources = useMemo(
    () => resources.filter((r) => (includeReferenceData ? true : !r.isDemo)),
    [resources, includeReferenceData]
  );

  function handleAddResource(e: FormEvent) {
    e.preventDefault();
    const totalQuantity = Number(resTotal);
    const allocatedQuantity = Number(resAllocated);
    const check = validateResourceInput({
      name: resName,
      category: resCategory,
      totalQuantity,
      allocatedQuantity,
      unit: resUnit,
      location: resLocation,
    });
    if (!check.valid) {
      setResErrors(check.errors);
      return;
    }
    setResErrors({});
    onAddResource({
      id: `res-${Date.now()}`,
      name: sanitizePlainText(resName, 120),
      category: resCategory,
      totalQuantity,
      allocatedQuantity,
      unit: sanitizePlainText(resUnit, 40),
      location: sanitizePlainText(resLocation, 120),
      region: resRegion,
      updatedAt: new Date().toISOString(),
      isDemo: false,
    });
    setResName('');
  }

  return (
    <div className="space-y-4">
      {/* Verified vs Simulated Distinction Banner */}
      <div className="bg-[#111C2D] border border-[#23354F] rounded-md px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
        <div className="flex items-start gap-2.5 text-slate-300">
          <ShieldAlert className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[#E8EEF5]">Verified OSM Facilities vs Simulated Disruption:</strong>{' '}
            Hospitals, schools, shelters, fire &amp; police coordinates are verified OpenStreetMap
            structural nodes. Road blockages marked{' '}
            <span className="font-mono text-[#F5A623]">SIMULATED</span> come from Scenario Lab.
          </span>
        </div>
        {scenarioMatchesRegion && (
          <span className="font-mono text-[11px] text-[#F5A623] font-semibold shrink-0">
            SIMULATED ROAD CLOSURE ACTIVE
          </span>
        )}
      </div>

      {/* Controls Bar */}
      <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setRegion('chennai');
              setRouteResp(null);
            }}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${
              region === 'chennai'
                ? 'bg-[#22D3EE] text-[#0B1220]'
                : 'bg-[#18263A] text-slate-300 border border-[#273B59]'
            }`}
          >
            Chennai Facilities ({chennaiInfra.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setRegion('nilgiris');
              setRouteResp(null);
            }}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${
              region === 'nilgiris'
                ? 'bg-[#22D3EE] text-[#0B1220]'
                : 'bg-[#18263A] text-slate-300 border border-[#273B59]'
            }`}
          >
            Nilgiris Facilities ({nilgirisInfra.length})
          </button>

          <div className="flex items-center gap-3 text-xs font-mono ml-2">
            <span className="text-[#36C99A]">{counts.accessible} Accessible</span>
            <span className="text-slate-600">·</span>
            <span className="text-[#F5A623]">{counts.constrained} Constrained</span>
            <span className="text-slate-600">·</span>
            <span className="text-[#F05D5E]">{counts.isolated} Isolated</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              aria-label="Filter facilities by name, address, or sector"
              placeholder="Filter hospital, school, zone..."
              className="bg-[#18263A] border border-[#273B59] rounded pl-8 pr-3 py-1.5 text-xs text-[#E8EEF5] placeholder:text-slate-400 focus:outline-none focus:border-[#22D3EE]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | RescueFacilityCategory)}
            aria-label="Filter facilities by type"
            className="bg-[#18263A] border border-[#273B59] rounded px-2.5 py-1.5 text-xs text-[#E8EEF5]"
          >
            <option value="all">All Essential Services</option>
            <option value="hospital">Hospitals</option>
            <option value="clinic">Clinics</option>
            <option value="school">Schools</option>
            <option value="shelter">Shelters</option>
            <option value="fire_station">Fire Stations</option>
            <option value="police">Police Stations</option>
          </select>
        </div>
      </div>

      {/* Interactive Map + Compact Infrastructure Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-[#111C2D] border border-[#23354F] rounded-md p-3.5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold text-[#E8EEF5]">
              Infrastructure &amp; Corridor Map
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {activeResp?.source ?? 'OpenStreetMap'}
            </span>
          </div>

          <LeafletMap
            center={[originHub.latitude, originHub.longitude]}
            zoom={11}
            zones={activeZones}
            corridors={corridors}
            markers={mapMarkers}
            routeCoordinates={routeResp?.coordinates}
            heightClass="h-[390px]"
            darkOpsStyle={darkOpsStyle}
          />

          {routeLoading && (
            <div className="text-xs text-[#22D3EE]">Calculating OSRM road route...</div>
          )}
          {routeError && (
            <div className="text-xs text-[#F05D5E] bg-[#F05D5E]/10 border border-[#F05D5E]/40 rounded p-2">
              {routeError}
            </div>
          )}
          {routeResp && (
            <div className="bg-[#18263A] border border-[#22D3EE]/40 rounded p-3 text-xs space-y-1">
              <div className="font-semibold text-[#22D3EE] flex items-center gap-1.5 font-mono">
                <Route className="w-3.5 h-3.5" />
                <span>
                  OSRM Route: {routeResp.distanceKm} km · ~{routeResp.durationMinutes} min
                </span>
              </div>
              <p className="text-[11px] text-slate-400">{routeResp.disclaimer}</p>
            </div>
          )}
        </div>

        <section className="lg:col-span-7 bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#20324B] pb-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#22D3EE]" />
              <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
                Roads, Hospitals, Schools &amp; Essential Services ({filteredInfra.length})
              </h2>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[450px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#111C2D]">
                <tr className="border-b border-[#20324B] text-slate-400">
                  <th className="py-2 pr-2">Facility (Verified OSM)</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 px-2">Corridor / Sector</th>
                  <th className="py-2 px-2">Accessibility</th>
                  <th className="py-2 pl-2">Route</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2E46]">
                {filteredInfra.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No OpenStreetMap facilities match the active search or category filter.
                    </td>
                  </tr>
                ) : (
                  filteredInfra.map((item) => (
                    <tr
                      key={item.facility.id}
                      className={
                        item.facility.id === selectedFacilityId
                          ? 'bg-[#18263A]'
                          : 'hover:bg-[#18263A]/50'
                      }
                    >
                      <td className="py-2 pr-2">
                        <div className="font-medium text-[#E8EEF5]">{item.facility.name}</div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[210px]">
                          {item.facility.address}
                        </div>
                      </td>
                      <td className="py-2 px-2 font-mono text-[11px] uppercase text-slate-300">
                        {item.facility.category.replace('_', ' ')}
                      </td>
                      <td className="py-2 px-2 text-slate-300">
                        <div>{item.nearestZoneName}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {item.nearestCorridorId} · {item.facility.distanceKm} km
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        <div
                          className={`font-semibold ${
                            item.accessibilityStatus === 'Potentially Isolated'
                              ? 'text-[#F05D5E]'
                              : item.accessibilityStatus === 'Constrained'
                                ? 'text-[#F5A623]'
                                : 'text-[#36C99A]'
                          }`}
                        >
                          {item.accessibilityStatus}
                        </div>
                        <div className="text-[11px] text-slate-400 max-w-[190px]">
                          {item.blockingReason}
                        </div>
                      </td>
                      <td className="py-2 pl-2">
                        <button
                          type="button"
                          onClick={() => handleEstimateRoute(item)}
                          aria-label={`Estimate OSRM route to ${item.facility.name}`}
                          className="px-2.5 py-1 rounded bg-[#18263A] hover:bg-[#20324B] border border-[#273B59] text-[#22D3EE] text-[11px] font-semibold whitespace-nowrap"
                        >
                          OSRM Route
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Emergency Resource Staging Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="lg:col-span-2 bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
          <div className="border-b border-[#20324B] pb-2">
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
              Staging Resource Ledger (Demonstration / Local Planning)
            </h2>
          </div>

          <div className="divide-y divide-[#1E2E46]">
            {visibleResources.map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-[#E8EEF5]">
                    {r.name}{' '}
                    {r.isDemo && (
                      <span className="font-mono text-[10px] text-[#F5A623] ml-1">
                        [DEMONSTRATION]
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {r.region} · {r.category} · {r.location}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono font-semibold text-[#22D3EE] tabular-nums">
                    {computeAvailableQuantity(r.totalQuantity, r.allocatedQuantity)}/{r.totalQuantity}{' '}
                    {r.unit}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteResource(r.id)}
                    className="p-1 text-slate-400 hover:text-[#F05D5E]"
                    aria-label={`Remove ${r.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
          <h2 className="font-display font-semibold text-sm text-[#E8EEF5] border-b border-[#20324B] pb-2">
            Log Staging Asset
          </h2>
          <form onSubmit={handleAddResource} className="space-y-2.5 text-xs">
            <div>
              <label htmlFor="res-name" className="block text-[11px] text-slate-300 mb-1">
                Asset Name
              </label>
              <input
                id="res-name"
                type="text"
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                placeholder="Resource name..."
                aria-invalid={Boolean(resErrors.name)}
                className="w-full bg-[#18263A] border border-[#273B59] rounded px-3 py-1.5 text-[#E8EEF5]"
              />
              {resErrors.name && <p className="text-[#F05D5E] text-[11px] mt-0.5">{resErrors.name}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="res-region" className="block text-[11px] text-slate-300 mb-1">
                  Region
                </label>
                <select
                  id="res-region"
                  value={resRegion}
                  onChange={(e) => setResRegion(e.target.value as 'Chennai' | 'Nilgiris')}
                  className="w-full bg-[#18263A] border border-[#273B59] rounded px-2 py-1.5 text-[#E8EEF5]"
                >
                  <option value="Chennai">Chennai</option>
                  <option value="Nilgiris">Nilgiris</option>
                </select>
              </div>
              <div>
                <label htmlFor="res-category" className="block text-[11px] text-slate-300 mb-1">
                  Category
                </label>
                <select
                  id="res-category"
                  value={resCategory}
                  onChange={(e) => setResCategory(e.target.value as ResourceCategory)}
                  className="w-full bg-[#18263A] border border-[#273B59] rounded px-2 py-1.5 text-[#E8EEF5]"
                >
                  {RESOURCE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="res-total" className="block text-[11px] text-slate-300 mb-1">
                  Total
                </label>
                <input
                  id="res-total"
                  type="number"
                  min={0}
                  value={resTotal}
                  onChange={(e) => setResTotal(e.target.value)}
                  className="w-full bg-[#18263A] border border-[#273B59] rounded px-2 py-1.5 font-mono text-[#E8EEF5]"
                />
              </div>
              <div>
                <label htmlFor="res-allocated" className="block text-[11px] text-slate-300 mb-1">
                  Allocated
                </label>
                <input
                  id="res-allocated"
                  type="number"
                  min={0}
                  value={resAllocated}
                  onChange={(e) => setResAllocated(e.target.value)}
                  className="w-full bg-[#18263A] border border-[#273B59] rounded px-2 py-1.5 font-mono text-[#E8EEF5]"
                />
              </div>
              <div>
                <label htmlFor="res-unit" className="block text-[11px] text-slate-300 mb-1">
                  Unit
                </label>
                <input
                  id="res-unit"
                  type="text"
                  value={resUnit}
                  onChange={(e) => setResUnit(e.target.value)}
                  className="w-full bg-[#18263A] border border-[#273B59] rounded px-2 py-1.5 text-[#E8EEF5]"
                />
              </div>
            </div>
            {resErrors.allocatedQuantity && (
              <p className="text-[#F05D5E] text-[11px]">{resErrors.allocatedQuantity}</p>
            )}

            <div>
              <label htmlFor="res-location" className="block text-[11px] text-slate-300 mb-1">
                Staging Hub Location
              </label>
              <input
                id="res-location"
                type="text"
                value={resLocation}
                onChange={(e) => setResLocation(e.target.value)}
                placeholder="Staging hub location..."
                className="w-full bg-[#18263A] border border-[#273B59] rounded px-3 py-1.5 text-[#E8EEF5]"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[#22D3EE] hover:bg-cyan-300 text-[#0B1220] font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Asset Record</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
