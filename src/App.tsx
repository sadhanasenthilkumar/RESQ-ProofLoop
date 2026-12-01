import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Layout,
  type HeaderAlertItem,
  type OperationalRegionFilter,
} from './components/Layout.tsx';
import { EvidenceVaultPage } from './pages/EvidenceVaultPage.tsx';
import { FloodIntelligencePage } from './pages/FloodIntelligencePage.tsx';
import { InfrastructureImpactPage } from './pages/InfrastructureImpactPage.tsx';
import { LandslideIntelligencePage } from './pages/LandslideIntelligencePage.tsx';
import { LiveGeospatialMapPage } from './pages/LiveGeospatialMapPage.tsx';
import { MissionControlPage } from './pages/MissionControlPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { ScenarioLabPage } from './pages/ScenarioLabPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import {
  fetchApiHealth,
  fetchChennaiFloodApi,
  fetchNilgirisLandslideApi,
  fetchRegionInfrastructureApi,
  runCooperatingAgentsApi,
} from './services/api.ts';
import {
  loadAuditTrail,
  loadEvidence,
  loadResources,
  loadSavedScenarios,
  resetAllDemoState,
  saveAuditTrail,
  saveEvidence,
  saveResources,
  saveSavedScenarios,
} from './services/storage.ts';
import {
  analyzeInfrastructureImpact,
  buildScenarioComparison,
  evaluateChennaiFloodZones,
  evaluateNilgirisLandslideSectors,
  prioritizeResponseLocations,
  verifyAssessmentEvidence,
} from './shared/resqEngine.ts';
import { CHENNAI_ZONES } from './shared/tamilNaduData.ts';
import type {
  AuditLogEntry,
  ChennaiFloodPayload,
  CooperatingAgentsReport,
  EvidenceItem,
  EvidenceVerificationStatus,
  NavPageId,
  NilgirisLandslidePayload,
  RescueFacilitiesResponse,
  ResourceItem,
  ResqHazardType,
  SimulatedScenarioInput,
} from './shared/types.ts';

function buildInitialDeterministicAgents(
  hazard: ResqHazardType,
  verification: ReturnType<typeof verifyAssessmentEvidence>,
  zones: ReturnType<typeof evaluateChennaiFloodZones>,
  infra: ReturnType<typeof analyzeInfrastructureImpact>,
  priorities: ReturnType<typeof prioritizeResponseLocations>
): CooperatingAgentsReport {
  const regionLabel =
    hazard === 'chennai-flood' ? 'Chennai Urban Flooding' : 'Nilgiris Landslides';
  const topZone = zones[0];
  const topPriority = priorities[0];
  const isolated = infra.filter((i) => i.accessibilityStatus === 'Potentially Isolated');
  const constrained = infra.filter((i) => i.accessibilityStatus === 'Constrained');
  const insufficient = !verification.sufficientEvidence;

  return {
    generatedAt: new Date().toISOString(),
    hazard,
    engineMode: 'deterministic-fallback',
    insufficientEvidenceTriggered: insufficient,
    agents: [
      {
        agentNumber: 1,
        agentName: 'Agent 1 – Data Verification Agent',
        roleTitle: 'Source Reliability, Freshness & Coverage Auditor',
        summary: !insufficient
          ? `Verified ${verification.availableCount} available and ${verification.partialCount} partial feeds (${verification.overallConfidence} confidence) for ${regionLabel}.`
          : 'INSUFFICIENT EVIDENCE – RELIABLE ASSESSMENT NOT AVAILABLE. Core telemetry missing.',
        findings: [
          `Available: ${verification.availableCount} · Partial: ${verification.partialCount} · Unavailable: ${verification.unavailableCount}.`,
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
            ? `${topZone.zone.name} scores ${topZone.compositeScore}/100 (${topZone.riskCategory}). ${
                hazard === 'chennai-flood'
                  ? 'Rainfall alone never confirms urban flooding without drainage depth.'
                  : 'Terrain susceptibility never guarantees imminent slope failure.'
              }`
            : 'No computed zone scores available.',
        findings: insufficient
          ? ['Hazard factor weights withheld until core meteorological and elevation telemetry is restored.']
          : topZone
            ? topZone.factors.map(
                (f) => `${f.label} (${f.weightPercent}%): ${f.rawMeasurement} -> +${f.weightedContribution}`
              )
            : ['Missing live weather or terrain baseline.'],
        actionableGuidance: insufficient
          ? 'Restore live weather and elevation feeds before relying on automated susceptibility indices.'
          : hazard === 'chennai-flood'
            ? 'Monitor 24h stormwater intensity alongside marsh & river outfall levels.'
            : 'Track 7-day antecedent wetness against steep cut-slope ghat sectors.',
        groundedInputsUsed: insufficient
          ? ['Withheld due to insufficient telemetry']
          : zones.slice(0, 3).map((z) => `${z.zone.name}: ${z.compositeScore}/100`),
      },
      {
        agentNumber: 3,
        agentName: 'Agent 3 – Infrastructure Impact Agent',
        roleTitle: 'OpenStreetMap Facilities & Road Dependency Analyst',
        summary: `Evaluated ${infra.length} OpenStreetMap essential facilities: ${isolated.length} potentially isolated and ${constrained.length} access-constrained.`,
        findings: [
          isolated.length > 0
            ? `Potentially isolated: ${isolated.slice(0, 3).map((i) => i.facility.name).join('; ')}.`
            : 'Zero facilities flagged as isolated under current road state.',
          `${constrained.length} facilities lie inside HIGH/VERY HIGH susceptibility cores.`,
        ],
        actionableGuidance:
          isolated.length > 0
            ? 'Verify OSRM alternate detours and confirm hospital backup power.'
            : 'Maintain corridor readiness checks along primary arterial/ghat routes.',
        groundedInputsUsed: [`Total OSM: ${infra.length}`, `Constrained: ${constrained.length}`],
      },
      {
        agentNumber: 4,
        agentName: 'Agent 4 – Response Planning Agent',
        roleTitle: 'Adaptive Prioritization & Human Advisory Planner',
        summary: insufficient
          ? 'Priority dispatch guidance withheld until missing meteorological/DEM feeds are verified.'
          : topPriority
            ? `Top Priority #1: ${topPriority.zoneName} (${topPriority.priorityScore}/100, ${topPriority.riskCategory}).`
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
          : priorities.slice(0, 3).map((p) => `#${p.rank} ${p.zoneName}`),
      },
    ],
    advisoryNotice:
      'Advisory decision support only. All 4 agents operate strictly on computed algorithm metrics and verified source metadata; RESQ ProofLoop does NOT dispatch real emergency teams.',
  };
}

function formatIstObservation(isoString?: string | null): string {
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) return 'Pending Sync';
  return (
    date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }) + ' IST'
  );
}

export default function App() {
  const [activePage, setActivePage] = useState<NavPageId>('mission-control');
  const [selectedRegion, setSelectedRegion] = useState<OperationalRegionFilter>('all');
  const [darkOpsStyle, setDarkOpsStyle] = useState(true);
  const [includeReferenceData, setIncludeReferenceData] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncStatusLabel, setSyncStatusLabel] = useState('Initializing');
  const [observationTimestamp, setObservationTimestamp] = useState('Pending Sync');
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  const [chennaiPayload, setChennaiPayload] = useState<ChennaiFloodPayload | null>(null);
  const [nilgirisPayload, setNilgirisPayload] = useState<NilgirisLandslidePayload | null>(null);
  const [chennaiFacilitiesResp, setChennaiFacilitiesResp] =
    useState<RescueFacilitiesResponse | null>(null);
  const [nilgirisFacilitiesResp, setNilgirisFacilitiesResp] =
    useState<RescueFacilitiesResponse | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [evidenceItems, setEvidenceItems] = useState<EvidenceItem[]>(() => loadEvidence());
  const [resources, setResources] = useState<ResourceItem[]>(() => loadResources());
  const [auditTrail, setAuditTrail] = useState<AuditLogEntry[]>(() => loadAuditTrail());
  const [savedScenarios, setSavedScenarios] = useState(() => loadSavedScenarios());

  const [scenarioInput, setScenarioInput] = useState<SimulatedScenarioInput>({
    hazard: 'chennai-flood',
    targetZoneId: CHENNAI_ZONES[0].id,
    simulatedRainfall24hMm: 165,
    simulatedAntecedent7dMm: 140,
    closedRoadId: 'rc-velachery-bypass',
    nilgirisSlopeSaturationOverride: 'normal',
  });
  const [hasCustomizedScenario, setHasCustomizedScenario] = useState(false);

  const [selectedAgentHazard, setSelectedAgentHazard] =
    useState<ResqHazardType>('chennai-flood');
  const [geminiAgentReport, setGeminiAgentReport] = useState<CooperatingAgentsReport | null>(null);
  const [isLoadingGemini, setIsLoadingGemini] = useState(false);
  const [geminiError, setGeminiError] = useState<string | null>(null);

  const appendAudit = useCallback((action: string, target: string, details: string) => {
    setAuditTrail((prev) => {
      const next: AuditLogEntry[] = [
        {
          id: `audit-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action,
          actor: 'Duty Analyst',
          target,
          details,
        },
        ...prev,
      ];
      saveAuditTrail(next);
      return next;
    });
  }, []);

  const syncAllTelemetry = useCallback(async () => {
    setIsRefreshing(true);
    setFetchError(null);
    try {
      const [healthRes, chnRes, nlgRes, chnInfraRes, nlgInfraRes] = await Promise.allSettled([
        fetchApiHealth(),
        fetchChennaiFloodApi(),
        fetchNilgirisLandslideApi(),
        fetchRegionInfrastructureApi('chennai'),
        fetchRegionInfrastructureApi('nilgiris'),
      ]);

      if (healthRes.status === 'fulfilled') {
        setGeminiConfigured(healthRes.value.geminiConfigured);
      }

      let latestRetrievedAt: string | null = null;
      let okFeeds = 0;

      if (chnRes.status === 'fulfilled') {
        setChennaiPayload(chnRes.value);
        latestRetrievedAt = chnRes.value.retrievedAt;
        okFeeds += 1;
      }
      if (nlgRes.status === 'fulfilled') {
        setNilgirisPayload(nlgRes.value);
        latestRetrievedAt = latestRetrievedAt ?? nlgRes.value.retrievedAt;
        okFeeds += 1;
      }
      if (chnInfraRes.status === 'fulfilled') {
        setChennaiFacilitiesResp(chnInfraRes.value);
        okFeeds += 1;
      }
      if (nlgInfraRes.status === 'fulfilled') {
        setNilgirisFacilitiesResp(nlgInfraRes.value);
        okFeeds += 1;
      }

      if (chnRes.status === 'rejected' && nlgRes.status === 'rejected') {
        setFetchError(
          'Live meteorological feeds could not be reached. Evidence Verification Engine has flagged missing telemetry.'
        );
        setSyncStatusLabel('Feeds Unavailable');
      } else if (okFeeds < 4) {
        setSyncStatusLabel('Partial Sync');
      } else {
        setSyncStatusLabel('Live Feeds Synced');
      }

      setObservationTimestamp(formatIstObservation(latestRetrievedAt));
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void syncAllTelemetry();
  }, [syncAllTelemetry]);

  const chennaiVerification = useMemo(
    () =>
      verifyAssessmentEvidence(
        chennaiPayload?.sources ?? [],
        Boolean(chennaiPayload),
        Boolean(chennaiPayload)
      ),
    [chennaiPayload]
  );

  const nilgirisVerification = useMemo(
    () =>
      verifyAssessmentEvidence(
        nilgirisPayload?.sources ?? [],
        Boolean(nilgirisPayload),
        Boolean(nilgirisPayload && nilgirisPayload.elevationMeters !== null)
      ),
    [nilgirisPayload]
  );

  const chennaiZones = useMemo(() => evaluateChennaiFloodZones(chennaiPayload), [chennaiPayload]);
  const nilgirisZones = useMemo(
    () => evaluateNilgirisLandslideSectors(nilgirisPayload),
    [nilgirisPayload]
  );

  const chennaiInfra = useMemo(
    () => analyzeInfrastructureImpact(chennaiFacilitiesResp?.facilities ?? [], chennaiZones),
    [chennaiFacilitiesResp, chennaiZones]
  );

  const nilgirisInfra = useMemo(
    () => analyzeInfrastructureImpact(nilgirisFacilitiesResp?.facilities ?? [], nilgirisZones),
    [nilgirisFacilitiesResp, nilgirisZones]
  );

  const combinedPriorities = useMemo(
    () =>
      prioritizeResponseLocations(
        [...chennaiZones, ...nilgirisZones],
        [...chennaiInfra, ...nilgirisInfra]
      ),
    [chennaiZones, nilgirisZones, chennaiInfra, nilgirisInfra]
  );

  const scenarioComparison = useMemo(() => {
    const facs =
      scenarioInput.hazard === 'chennai-flood'
        ? (chennaiFacilitiesResp?.facilities ?? [])
        : (nilgirisFacilitiesResp?.facilities ?? []);
    return buildScenarioComparison(
      scenarioInput.hazard,
      scenarioInput,
      chennaiPayload,
      nilgirisPayload,
      facs
    );
  }, [scenarioInput, chennaiPayload, nilgirisPayload, chennaiFacilitiesResp, nilgirisFacilitiesResp]);

  const activeAgentVerification =
    selectedAgentHazard === 'chennai-flood' ? chennaiVerification : nilgirisVerification;
  const activeAgentZones =
    selectedAgentHazard === 'chennai-flood' ? chennaiZones : nilgirisZones;
  const activeAgentInfra =
    selectedAgentHazard === 'chennai-flood' ? chennaiInfra : nilgirisInfra;
  const activeAgentPriorities = useMemo(
    () => prioritizeResponseLocations(activeAgentZones, activeAgentInfra),
    [activeAgentZones, activeAgentInfra]
  );

  const deterministicAgentReport = useMemo(
    () =>
      buildInitialDeterministicAgents(
        selectedAgentHazard,
        activeAgentVerification,
        activeAgentZones,
        activeAgentInfra,
        activeAgentPriorities
      ),
    [
      selectedAgentHazard,
      activeAgentVerification,
      activeAgentZones,
      activeAgentInfra,
      activeAgentPriorities,
    ]
  );

  const displayedAgentReport =
    geminiAgentReport && geminiAgentReport.hazard === selectedAgentHazard
      ? geminiAgentReport
      : deterministicAgentReport;

  const headerAlerts = useMemo<HeaderAlertItem[]>(() => {
    const items: HeaderAlertItem[] = [];

    if (!chennaiVerification.sufficientEvidence) {
      items.push({
        id: 'alert-chn-evidence',
        severity: 'critical',
        title: 'Chennai Telemetry Gap',
        detail: 'Insufficient live evidence for reliable Chennai flood assessment.',
        targetPage: 'evidence-vault',
      });
    }

    if (!nilgirisVerification.sufficientEvidence) {
      items.push({
        id: 'alert-nlg-evidence',
        severity: 'critical',
        title: 'Nilgiris Telemetry Gap',
        detail: 'Insufficient DEM/weather evidence for reliable landslide assessment.',
        targetPage: 'evidence-vault',
      });
    }

    for (const z of [...chennaiZones, ...nilgirisZones]) {
      if (z.riskCategory === 'VERY HIGH' || z.riskCategory === 'HIGH') {
        items.push({
          id: `alert-zone-${z.zone.id}`,
          severity: z.riskCategory === 'VERY HIGH' ? 'critical' : 'warning',
          title: `${z.zone.name}: ${z.riskCategory}`,
          detail: `Composite score ${z.compositeScore}/100 (${
            z.zone.hazard === 'chennai-flood' ? 'Flood Susceptibility' : 'Slope Susceptibility'
          }).`,
          targetPage:
            z.zone.hazard === 'chennai-flood' ? 'flood-intelligence' : 'landslide-intelligence',
        });
      }
    }

    for (const gdacs of chennaiPayload?.gdacsFloodAlertsNearby ?? []) {
      items.push({
        id: `alert-gdacs-${gdacs.id}`,
        severity: gdacs.alertLevel.toLowerCase().includes('red') ? 'critical' : 'warning',
        title: `GDACS: ${gdacs.title}`,
        detail: `${gdacs.alertLevel} alert · ${gdacs.distanceKm} km from Chennai basin.`,
        targetPage: 'flood-intelligence',
      });
    }

    if (hasCustomizedScenario) {
      items.push({
        id: 'alert-sim-active',
        severity: 'warning',
        title: 'SIMULATED Scenario Active',
        detail: `${scenarioComparison.targetSimulated.zone.name}: ${scenarioComparison.targetBaseline.compositeScore} → ${scenarioComparison.targetSimulated.compositeScore}/100 (hypothetical).`,
        targetPage: 'scenario-lab',
      });
    }

    if (items.length === 0 && chennaiPayload && nilgirisPayload) {
      items.push({
        id: 'alert-nominal',
        severity: 'normal',
        title: 'Baseline Feeds Operational',
        detail: 'Open-Meteo, NASA POWER, and OSM feeds verified with no elevated thresholds.',
        targetPage: 'mission-control',
      });
    }

    return items.slice(0, 8);
  }, [
    chennaiVerification,
    nilgirisVerification,
    chennaiZones,
    nilgirisZones,
    chennaiPayload,
    nilgirisPayload,
    hasCustomizedScenario,
    scenarioComparison,
  ]);

  async function handleRunGeminiAgents() {
    setIsLoadingGemini(true);
    setGeminiError(null);
    try {
      const report = await runCooperatingAgentsApi({
        hazard: selectedAgentHazard,
        verification: activeAgentVerification,
        zones: activeAgentZones,
        infrastructure: activeAgentInfra,
        priorities: activeAgentPriorities,
        mode: 'gemini',
      });
      setGeminiAgentReport(report);
      appendAudit(
        'GEMINI_AGENTS_EXECUTED',
        selectedAgentHazard,
        `Executed 4 Cooperating Gemini Agents (${report.modelUsed ?? 'gemini-4-hydrogen'}).`
      );
    } catch (err) {
      setGeminiError(err instanceof Error ? err.message : 'Gemini cooperating agents failed.');
    } finally {
      setIsLoadingGemini(false);
    }
  }

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      selectedRegion={selectedRegion}
      onChangeRegion={setSelectedRegion}
      isRefreshing={isRefreshing}
      onRefreshAll={() => void syncAllTelemetry()}
      observationTimestamp={observationTimestamp}
      syncStatusLabel={syncStatusLabel}
      alerts={headerAlerts}
      geminiConfigured={geminiConfigured}
    >
      {fetchError && (
        <div className="bg-[#F05D5E]/15 border border-[#F05D5E]/40 rounded-md px-4 py-2.5 text-xs text-[#F05D5E] font-medium">
          {fetchError}
        </div>
      )}

      {activePage === 'mission-control' && (
        <MissionControlPage
          selectedRegion={selectedRegion}
          onChangeRegion={setSelectedRegion}
          chennaiPayload={chennaiPayload}
          nilgirisPayload={nilgirisPayload}
          chennaiVerification={chennaiVerification}
          nilgirisVerification={nilgirisVerification}
          chennaiZones={chennaiZones}
          nilgirisZones={nilgirisZones}
          chennaiInfra={chennaiInfra}
          nilgirisInfra={nilgirisInfra}
          combinedPriorities={combinedPriorities}
          activeScenario={hasCustomizedScenario ? scenarioComparison : null}
          darkOpsStyle={darkOpsStyle}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'geospatial-map' && (
        <LiveGeospatialMapPage
          chennaiPayload={chennaiPayload}
          nilgirisPayload={nilgirisPayload}
          chennaiZones={chennaiZones}
          nilgirisZones={nilgirisZones}
          chennaiInfra={chennaiInfra}
          nilgirisInfra={nilgirisInfra}
          activeScenario={hasCustomizedScenario ? scenarioComparison : null}
          darkOpsStyle={darkOpsStyle}
          onToggleDarkOpsStyle={setDarkOpsStyle}
        />
      )}

      {activePage === 'flood-intelligence' && (
        <FloodIntelligencePage
          payload={chennaiPayload}
          verification={chennaiVerification}
          zones={chennaiZones}
          infra={chennaiInfra}
          darkOpsStyle={darkOpsStyle}
          onNavigate={setActivePage}
          onQuickSimulateChennai={(zoneId, rainfall24hMm) => {
            setHasCustomizedScenario(true);
            setScenarioInput({
              hazard: 'chennai-flood',
              targetZoneId: zoneId,
              simulatedRainfall24hMm: rainfall24hMm,
              simulatedAntecedent7dMm: Math.max(
                100,
                Math.round(chennaiPayload?.antecedent7dMm ?? 120)
              ),
              closedRoadId: 'rc-velachery-bypass',
            });
          }}
        />
      )}

      {activePage === 'landslide-intelligence' && (
        <LandslideIntelligencePage
          payload={nilgirisPayload}
          verification={nilgirisVerification}
          zones={nilgirisZones}
          infra={nilgirisInfra}
          darkOpsStyle={darkOpsStyle}
          onNavigate={setActivePage}
          onQuickSimulateNilgiris={(zoneId, rainfall24hMm) => {
            setHasCustomizedScenario(true);
            setScenarioInput({
              hazard: 'nilgiris-landslide',
              targetZoneId: zoneId,
              simulatedRainfall24hMm: rainfall24hMm,
              simulatedAntecedent7dMm: Math.max(
                110,
                Math.round(nilgirisPayload?.antecedent7dMm ?? 130)
              ),
              closedRoadId: 'rc-coonoor-burliyar',
              nilgirisSlopeSaturationOverride: 'saturated',
            });
          }}
        />
      )}

      {activePage === 'infrastructure' && (
        <InfrastructureImpactPage
          chennaiInfra={chennaiInfra}
          nilgirisInfra={nilgirisInfra}
          chennaiFacilitiesResp={chennaiFacilitiesResp}
          nilgirisFacilitiesResp={nilgirisFacilitiesResp}
          chennaiZones={chennaiZones}
          nilgirisZones={nilgirisZones}
          activeScenario={hasCustomizedScenario ? scenarioComparison : null}
          resources={resources}
          includeReferenceData={includeReferenceData}
          darkOpsStyle={darkOpsStyle}
          onAddResource={(item) => {
            const next = [item, ...resources];
            setResources(next);
            saveResources(next);
            appendAudit('RESOURCE_STAGED', item.region, `Added staging resource: ${item.name}`);
          }}
          onDeleteResource={(id) => {
            const next = resources.filter((r) => r.id !== id);
            setResources(next);
            saveResources(next);
            appendAudit('RESOURCE_REMOVED', id, 'Removed staging resource entry.');
          }}
        />
      )}

      {activePage === 'scenario-lab' && (
        <ScenarioLabPage
          committedInput={scenarioInput}
          comparison={scenarioComparison}
          savedScenarios={savedScenarios}
          darkOpsStyle={darkOpsStyle}
          onRunSimulation={(next) => {
            setHasCustomizedScenario(true);
            setScenarioInput(next);
            appendAudit(
              'SCENARIO_EXECUTED',
              next.targetZoneId,
              `Ran SIMULATED ${next.hazard} scenario (24h=${next.simulatedRainfall24hMm}mm, road=${next.closedRoadId}).`
            );
          }}
          onResetScenario={() => {
            setHasCustomizedScenario(false);
            setScenarioInput({
              hazard: 'chennai-flood',
              targetZoneId: CHENNAI_ZONES[0].id,
              simulatedRainfall24hMm: Math.round(chennaiPayload?.forecast24hMm ?? 20),
              simulatedAntecedent7dMm: Math.round(chennaiPayload?.antecedent7dMm ?? 40),
              closedRoadId: 'none',
              nilgirisSlopeSaturationOverride: 'normal',
            });
          }}
          onSaveScenario={(name) => {
            const next = [
              {
                id: `sc-${Date.now()}`,
                name,
                createdAt: new Date().toISOString(),
                input: scenarioInput,
              },
              ...savedScenarios,
            ];
            setSavedScenarios(next);
            saveSavedScenarios(next);
            appendAudit('SCENARIO_SAVED', scenarioInput.hazard, `Saved scenario preset: ${name}`);
          }}
        />
      )}

      {activePage === 'evidence-vault' && (
        <EvidenceVaultPage
          chennaiVerification={chennaiVerification}
          nilgirisVerification={nilgirisVerification}
          evidenceItems={evidenceItems}
          includeReferenceData={includeReferenceData}
          onAddEvidence={(item) => {
            const next = [item, ...evidenceItems];
            setEvidenceItems(next);
            saveEvidence(next);
            appendAudit('EVIDENCE_LOGGED', item.region, `Added evidence: ${item.title}`);
          }}
          onUpdateEvidenceStatus={(id, status: EvidenceVerificationStatus) => {
            const next = evidenceItems.map((e) => (e.id === id ? { ...e, status } : e));
            setEvidenceItems(next);
            saveEvidence(next);
            appendAudit('EVIDENCE_VERIFIED', id, `Updated verification status to ${status}`);
          }}
        />
      )}

      {activePage === 'reports' && (
        <ReportsPage
          selectedAgentHazard={selectedAgentHazard}
          onSelectAgentHazard={(h) => {
            setSelectedAgentHazard(h);
            setGeminiError(null);
          }}
          agentReport={displayedAgentReport}
          isLoadingGemini={isLoadingGemini}
          geminiConfigured={geminiConfigured}
          geminiError={geminiError}
          onRunGeminiAgents={() => void handleRunGeminiAgents()}
          chennaiVerification={chennaiVerification}
          nilgirisVerification={nilgirisVerification}
          chennaiZones={chennaiZones}
          nilgirisZones={nilgirisZones}
          chennaiInfra={chennaiInfra}
          nilgirisInfra={nilgirisInfra}
          combinedPriorities={combinedPriorities}
          activeScenario={hasCustomizedScenario ? scenarioComparison : null}
          auditTrail={auditTrail}
        />
      )}

      {activePage === 'settings' && (
        <SettingsPage
          selectedRegion={selectedRegion}
          onChangeRegion={setSelectedRegion}
          includeReferenceData={includeReferenceData}
          onToggleReferenceData={setIncludeReferenceData}
          darkOpsStyle={darkOpsStyle}
          onToggleDarkOpsStyle={setDarkOpsStyle}
          geminiConfigured={geminiConfigured}
          onResetWorkspace={() => {
            const reset = resetAllDemoState();
            setEvidenceItems(reset.evidence);
            setResources(reset.resources);
            setHasCustomizedScenario(false);
            setGeminiAgentReport(null);
            appendAudit(
              'WORKSPACE_RESET',
              'RESQ ProofLoop',
              'Reset local evidence vault and resource staging ledger to baseline demonstration data.'
            );
          }}
        />
      )}
    </Layout>
  );
}
