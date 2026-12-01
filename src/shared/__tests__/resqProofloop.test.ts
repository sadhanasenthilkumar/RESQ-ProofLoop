import { describe, expect, it } from 'vitest';
import {
  INSUFFICIENT_EVIDENCE_MESSAGE,
  analyzeInfrastructureImpact,
  buildScenarioComparison,
  evaluateChennaiFloodZones,
  evaluateNilgirisLandslideSectors,
  prioritizeResponseLocations,
  verifyAssessmentEvidence,
} from '../resqEngine.ts';
import {
  CHENNAI_CENTER,
  CHENNAI_ZONES,
  HISTORICAL_CHENNAI_FLOOD_EVENTS,
  HISTORICAL_NILGIRIS_LANDSLIDE_FALLBACK,
  NILGIRIS_CENTER,
  NILGIRIS_ZONES,
  TAMIL_NADU_HISTORICAL_VALIDATION_SET,
} from '../tamilNaduData.ts';
import type {
  ChennaiFloodPayload,
  ExternalSourceStatus,
  NilgirisLandslidePayload,
  RescueFacility,
} from '../types.ts';
import {
  buildDeterministicAgentsReport,
  runCooperatingAiAgentsWithGemini,
  validateAndSanitizeAgentsInput,
} from '../../server/resqAgents.ts';
import {
  sanitizePlainText,
  validateCoordinates,
  validateEvidenceInput,
  validateResourceInput,
  validateSearchQuery,
} from '../validation.ts';
import { evaluateValidationDataset } from '../validationMetrics.ts';

function makeMockSources(): ExternalSourceStatus[] {
  return [
    {
      name: 'Open-Meteo Rainfall & DEM',
      classification: 'Live',
      status: 'Available',
      retrievedAt: '2026-11-30T10:00:00Z',
      observationDate: '2026-11-30',
      geographicCoverage: 'Tamil Nadu',
      dataQuality: 'High',
      confidenceLevel: 'High',
      detail: 'Live meteorological feed active.',
    },
    {
      name: 'NASA POWER GPM',
      classification: 'Recently Updated',
      status: 'Available',
      retrievedAt: '2026-11-30T10:00:00Z',
      observationDate: '2026-11-28',
      geographicCoverage: 'Tamil Nadu',
      dataQuality: 'High',
      confidenceLevel: 'High',
      detail: 'GPM precipitation verified.',
    },
  ];
}

function makeChennaiPayload(forecast24hMm = 35, antecedent7dMm = 60): ChennaiFloodPayload {
  return {
    region: 'Chennai, Tamil Nadu, India',
    center: { latitude: CHENNAI_CENTER.latitude, longitude: CHENNAI_CENTER.longitude },
    retrievedAt: '2026-11-30T10:00:00Z',
    antecedent7dMm,
    forecast24hMm,
    forecast72hMm: forecast24hMm * 1.4,
    peakHourlyMm: forecast24hMm / 6,
    currentTempC: 28,
    currentHumidityPercent: 82,
    currentWindKmh: 16,
    elevationMeters: 8,
    rainfallSeries: [],
    nasaPowerPrecipitationMm7d: antecedent7dMm,
    historicalEvents: HISTORICAL_CHENNAI_FLOOD_EVENTS,
    gdacsFloodAlertsNearby: [],
    sarAndBhuvanStatus: [],
    sources: makeMockSources(),
    disclaimer: 'Rainfall alone never confirms flooding.',
  };
}

function makeNilgirisPayload(forecast24hMm = 25, antecedent7dMm = 50): NilgirisLandslidePayload {
  return {
    region: 'The Nilgiris, Tamil Nadu, India',
    center: { latitude: NILGIRIS_CENTER.latitude, longitude: NILGIRIS_CENTER.longitude },
    retrievedAt: '2026-11-30T10:00:00Z',
    elevationMeters: 1920,
    estimatedSlopeDegrees: 24.5,
    antecedent7dMm,
    forecast24hMm,
    forecast72hMm: forecast24hMm * 1.5,
    soilMoistureTopLayer: 0.34,
    soilMoistureRootZone: 0.36,
    nasaPowerRain7dMm: antecedent7dMm,
    nasaPowerSoilWetness: 0.72,
    rainfallSeries: [],
    historicalLandslides: HISTORICAL_NILGIRIS_LANDSLIDE_FALLBACK,
    gsiAndBhuvanStatus: [],
    sources: makeMockSources(),
    disclaimer: 'Susceptibility never confirms an imminent landslide.',
  };
}

describe('RESQ ProofLoop Evidence Verification Engine', () => {
  it('triggers INSUFFICIENT EVIDENCE banner when core weather or terrain feeds are missing', () => {
    const missing = verifyAssessmentEvidence([], false, false);
    expect(missing.sufficientEvidence).toBe(false);
    expect(missing.insufficientBannerText).toBe(INSUFFICIENT_EVIDENCE_MESSAGE);
    expect(missing.overallConfidence).toBe('Insufficient');
    expect(missing.overallQuality).toBe('Missing');
  });

  it('passes verification when live weather, terrain, and sources are available', () => {
    const ok = verifyAssessmentEvidence(makeMockSources(), true, true);
    expect(ok.sufficientEvidence).toBe(true);
    expect(ok.insufficientBannerText).toBeNull();
    expect(ok.availableCount).toBe(2);
  });

  it('flags stale live observations (>48h old) and marks insufficient when no fresh live feed remains', () => {
    const staleSources: ExternalSourceStatus[] = [
      {
        name: 'Open-Meteo Rainfall & DEM',
        classification: 'Live',
        status: 'Available',
        retrievedAt: '2026-11-30T10:00:00Z',
        observationDate: '2026-11-25T10:00:00Z',
        geographicCoverage: 'Tamil Nadu',
        dataQuality: 'High',
        confidenceLevel: 'High',
        detail: 'Stale live observation.',
      },
    ];
    const stale = verifyAssessmentEvidence(staleSources, true, true);
    expect(stale.sufficientEvidence).toBe(false);
    expect(stale.overallConfidence).toBe('Insufficient');
  });
});

describe('RESQ ProofLoop Weighted Disaster Models (Chennai & Nilgiris)', () => {
  it('Chennai Flood factor weights sum strictly to 100% and explain scores transparently', () => {
    const zones = evaluateChennaiFloodZones(makeChennaiPayload(120, 140));
    expect(zones).toHaveLength(CHENNAI_ZONES.length);
    for (const z of zones) {
      const weightSum = z.factors.reduce((s, f) => s + f.weightPercent, 0);
      expect(weightSum).toBe(100);
      expect(z.compositeScore).toBeGreaterThan(0);
      expect(z.compositeScore).toBeLessThanOrEqual(100);
      expect(z.explanation).toContain('Rainfall alone does not confirm');
    }
  });

  it('Nilgiris Landslide factor weights sum strictly to 100% and disclaim imminent prediction', () => {
    const zones = evaluateNilgirisLandslideSectors(makeNilgirisPayload(90, 110));
    expect(zones).toHaveLength(NILGIRIS_ZONES.length);
    for (const z of zones) {
      const weightSum = z.factors.reduce((s, f) => s + f.weightPercent, 0);
      expect(weightSum).toBe(100);
      expect(z.explanation).toContain('NOT a confirmed landslide prediction');
    }
  });

  it('withholds scores when payload is null (missing core evidence)', () => {
    const zones = evaluateChennaiFloodZones(null);
    expect(zones.every((z) => z.insufficientEvidence && z.compositeScore === 0)).toBe(true);
  });

  it('increases Nilgiris susceptibility cleanly under cut-slope disturbed override and stays bounded <= 100', () => {
    const nlg = makeNilgirisPayload(35, 65);
    const sim = buildScenarioComparison(
      'nilgiris-landslide',
      {
        hazard: 'nilgiris-landslide',
        targetZoneId: 'nlg-coonoor',
        simulatedRainfall24hMm: 180,
        simulatedAntecedent7dMm: 210,
        closedRoadId: 'rc-coonoor-burliyar',
        nilgirisSlopeSaturationOverride: 'cut-slope-disturbed',
      },
      null,
      nlg,
      []
    );
    expect(sim.targetSimulated.compositeScore).toBeGreaterThan(sim.targetBaseline.compositeScore);
    expect(sim.targetSimulated.compositeScore).toBeLessThanOrEqual(100);
    expect(sim.affectedInfrastructure).toHaveLength(0);
  });
});

describe('RESQ ProofLoop Infrastructure Isolation, Prioritization & Scenario Simulation', () => {
  const sampleFacilities: RescueFacility[] = [
    {
      id: 'hosp-velachery',
      name: 'Velachery Emergency Hospital',
      category: 'hospital',
      latitude: 12.9815,
      longitude: 80.2185,
      distanceKm: 1.2,
      address: 'Velachery Bypass Road, Chennai',
      dataNote: 'OSM structural node',
    },
    {
      id: 'hosp-north',
      name: 'Ennore General Clinic',
      category: 'clinic',
      latitude: 13.185,
      longitude: 80.299,
      distanceKm: 4.5,
      address: 'Ennore High Road, Chennai',
      dataNote: 'OSM structural node',
    },
  ];

  it('flags OSM facilities as Potentially Isolated under simulated road closures and marks scenario as SIMULATED', () => {
    const chn = makeChennaiPayload(25, 45);
    const sim = buildScenarioComparison(
      'chennai-flood',
      {
        hazard: 'chennai-flood',
        targetZoneId: 'chn-velachery',
        simulatedRainfall24hMm: 220,
        simulatedAntecedent7dMm: 180,
        closedRoadId: 'rc-velachery-bypass',
      },
      chn,
      null,
      sampleFacilities
    );

    expect(sim.isSimulated).toBe(true);
    expect(sim.label).toBe('SIMULATED SCENARIO');
    expect(sim.scoreDelta).toBeGreaterThan(0);
    expect(sim.newlyIsolatedCount).toBeGreaterThanOrEqual(1);
    const velHosp = sim.affectedInfrastructure.find((i) => i.facility.id === 'hosp-velachery');
    expect(velHosp?.accessibilityStatus).toBe('Potentially Isolated');
  });

  it('ranks priority locations deterministically with consistent hazardScore and topFactors', () => {
    const zones = evaluateChennaiFloodZones(makeChennaiPayload(140, 150));
    const infra = analyzeInfrastructureImpact(sampleFacilities, zones, 'rc-velachery-bypass');
    const ranked = prioritizeResponseLocations(zones, infra);
    expect(ranked[0].rank).toBe(1);
    expect(ranked[0].priorityScore).toBeGreaterThanOrEqual(ranked[1].priorityScore);
    const matchingZone = zones.find((z) => z.zone.id === ranked[0].zoneId);
    expect(ranked[0].hazardScore).toBe(matchingZone?.compositeScore);
    expect(ranked[0].topFactors.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Cooperating 4-Agent Validation & Insufficient-Evidence Guardrails', () => {
  it('withholds Agent 2 and Agent 4 guidance when sufficientEvidence is false (even in Gemini path)', async () => {
    const missing = verifyAssessmentEvidence([], false, false);
    const zones = evaluateChennaiFloodZones(null);
    const priorities = prioritizeResponseLocations(zones, []);

    const det = buildDeterministicAgentsReport({
      hazard: 'chennai-flood',
      verification: missing,
      zones,
      infrastructure: [],
      priorities,
    });
    expect(det.insufficientEvidenceTriggered).toBe(true);
    expect(det.agents).toHaveLength(4);
    expect(det.agents[0].summary).toContain('INSUFFICIENT EVIDENCE');
    expect(det.agents[1].summary).toContain('withheld');
    expect(det.agents[3].summary).toContain('withheld');

    const gemLocked = await runCooperatingAiAgentsWithGemini({
      hazard: 'chennai-flood',
      verification: missing,
      zones,
      infrastructure: [],
      priorities,
    });
    expect(gemLocked.insufficientEvidenceTriggered).toBe(true);
    expect(gemLocked.engineMode).toBe('deterministic-fallback');
  });

  it('rejects malformed /api/resq/agents payloads and sanitizes untrusted text + clamps out-of-range scores', () => {
    expect(validateAndSanitizeAgentsInput(null).valid).toBe(false);
    expect(validateAndSanitizeAgentsInput({ hazard: 'cyclone', verification: {}, zones: [] }).valid).toBe(
      false
    );

    const verification = verifyAssessmentEvidence(makeMockSources(), true, true);
    const zones = evaluateChennaiFloodZones(makeChennaiPayload(40, 50));
    zones[0].zone.name = '<script>alert(1)</script>Velachery Basin';
    zones[0].compositeScore = 999;

    const sanitized = validateAndSanitizeAgentsInput({
      hazard: 'chennai-flood',
      verification,
      zones,
      infrastructure: [],
      priorities: [],
    });

    expect(sanitized.valid).toBe(true);
    if (sanitized.valid) {
      expect(sanitized.input.zones[0].zone.name).not.toContain('<script>');
      expect(sanitized.input.zones[0].compositeScore).toBe(100);
    }
  });
});

describe('Validation Benchmark & Input Guardrails', () => {
  it('computes honest holdout precision/recall/F1/Brier on Tamil Nadu Historical Benchmark Set', () => {
    const report = evaluateValidationDataset(TAMIL_NADU_HISTORICAL_VALIDATION_SET, 0.7, true);
    expect(report.status).toBe('Validated');
    expect(report.totalSamples).toBe(20);
    expect(report.trainCount).toBe(14);
    expect(report.testCount).toBe(6);
    expect(report.precision).not.toBeNull();
    expect(report.brierScore).not.toBeNull();
  });

  it('validates coordinates, search queries, evidence inputs, resource quantities, and sanitizes XSS characters', () => {
    expect(validateCoordinates(13.0827, 80.2707)).toBe(true);
    expect(validateCoordinates(99, 80)).toBe(false);
    expect(validateSearchQuery('a').valid).toBe(false);
    expect(validateSearchQuery('<script>Chennai</script>').sanitized).toBe('scriptChennai/script');
    expect(sanitizePlainText('<script>alert(1)</script>Velachery')).toBe(
      'scriptalert(1)/scriptVelachery'
    );

    const evCheck = validateEvidenceInput({
      title: 'Drainage weir inspection',
      source: 'CMWSSB Engineer',
      region: 'Chennai',
      category: 'Field Observation',
      status: 'Corroborated',
    });
    expect(evCheck.valid).toBe(true);

    const resCheck = validateResourceInput({
      name: 'Pumps',
      category: 'Emergency vehicles',
      totalQuantity: 5,
      allocatedQuantity: 8,
      unit: 'units',
      location: 'Guindy',
    });
    expect(resCheck.valid).toBe(false);
  });
});
