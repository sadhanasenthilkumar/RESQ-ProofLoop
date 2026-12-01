import {
  CHENNAI_ZONES,
  NILGIRIS_ZONES,
  ROAD_CLOSURE_OPTIONS,
} from './tamilNaduData.ts';
import type {
  ChennaiFloodPayload,
  ConfidenceTier,
  DataQualityLevel,
  EvidenceClassification,
  EvidenceVerificationSummary,
  ExternalSourceStatus,
  InfrastructureImpactItem,
  NilgirisLandslidePayload,
  PriorityLocationRank,
  RescueFacility,
  ResqHazardType,
  RiskCategory,
  ScenarioComparisonResult,
  SimulatedScenarioInput,
  WeightedFactorContribution,
  ZoneRiskAssessment,
} from './types.ts';

export const INSUFFICIENT_EVIDENCE_MESSAGE =
  'INSUFFICIENT EVIDENCE – RELIABLE ASSESSMENT NOT AVAILABLE.';

export function classifyRiskScore(score: number): RiskCategory {
  if (score >= 75) return 'VERY HIGH';
  if (score >= 52) return 'HIGH';
  if (score >= 30) return 'MODERATE';
  return 'LOW';
}

/* ============================================================================
   1. EVIDENCE VERIFICATION ENGINE
   ============================================================================ */

export function verifyAssessmentEvidence(
  sources: ExternalSourceStatus[],
  hasCoreMeteorologicalData: boolean,
  hasTerrainOrElevationData: boolean
): EvidenceVerificationSummary {
  const availableCount = sources.filter((s) => s.status === 'Available').length;
  const partialCount = sources.filter((s) => s.status === 'Partial').length;
  const unavailableCount = sources.filter((s) => s.status === 'Unavailable').length;

  const staleLiveSources = sources.filter((s) => {
    if (s.classification !== 'Live' || s.status !== 'Available') return false;
    const obsMs = Date.parse(s.observationDate);
    const retMs = Date.parse(s.retrievedAt);
    if (!Number.isFinite(obsMs) || !Number.isFinite(retMs)) return false;
    return retMs - obsMs > 48 * 3600 * 1000;
  });

  const missingOrOutdatedSummary = [
    ...sources
      .filter((s) => s.status !== 'Available' || Boolean(s.missingOrOutdated))
      .map((s) => `${s.name}: ${s.missingOrOutdated || s.detail}`),
    ...staleLiveSources.map(
      (s) => `${s.name}: Observation timestamp (${s.observationDate}) is >48h stale relative to sync time.`
    ),
  ];

  const sufficientEvidence =
    hasCoreMeteorologicalData &&
    hasTerrainOrElevationData &&
    availableCount >= 1 &&
    staleLiveSources.length < availableCount;

  let overallConfidence: ConfidenceTier = 'Moderate';
  let overallQuality: DataQualityLevel = 'Moderate';

  if (!sufficientEvidence) {
    overallConfidence = 'Insufficient';
    overallQuality = 'Missing';
  } else if (staleLiveSources.length > 0 || unavailableCount > availableCount) {
    overallConfidence = 'Low';
    overallQuality = 'Low';
  } else if (availableCount >= 3 && unavailableCount === 0) {
    overallConfidence = 'High';
    overallQuality = 'High';
  }

  const recommendedVerificationActions: string[] = [];
  if (!sufficientEvidence) {
    recommendedVerificationActions.push(
      'Restore live meteorological and elevation feeds before relying on computed risk tiers.'
    );
  }
  if (staleLiveSources.length > 0) {
    recommendedVerificationActions.push(
      'Refresh stale live feeds (>48h old observation) before using scores for operational decisions.'
    );
  }
  if (unavailableCount > 0) {
    recommendedVerificationActions.push(
      'Cross-verify unavailable satellite/portal layers (ISRO Bhuvan, Sentinel-1 SAR, or GSI Bhukosh) via official agency bulletins.'
    );
  }
  recommendedVerificationActions.push(
    'Confirm street-level water depth or slope tension cracks with municipal field engineers before operational deployment.'
  );

  return {
    sufficientEvidence,
    insufficientBannerText: sufficientEvidence ? null : INSUFFICIENT_EVIDENCE_MESSAGE,
    overallConfidence,
    overallQuality,
    availableCount,
    partialCount,
    unavailableCount,
    sources,
    missingOrOutdatedSummary,
    recommendedVerificationActions,
  };
}

/* ============================================================================
   2. CHENNAI FLOOD WEIGHTED RISK ASSESSMENT (JUSTIFIED TRANSPARENT WEIGHTS)
   Weights sum to 100%:
   - 30% Forecast/Scenario 24h Rainfall Intensity (normalized to IMD/CMWSSB 150 mm/24h severe threshold)
   - 25% 7-Day Antecedent Rainfall & Soil Saturation (normalized to 180 mm/7d basin saturation)
   - 25% Low-Lying Terrain Elevation Deficit (Chennai coastal plain 0–10 m MSL sensitivity)
   - 20% Historical Flood Recurrence & Drainage Basin Exposure (2015 / 2021 / 2023 ward calibration)
   ============================================================================ */

export function evaluateChennaiFloodZones(
  payload: ChennaiFloodPayload | null,
  overrides?: {
    targetZoneId?: string;
    simulatedRainfall24hMm?: number;
    simulatedAntecedent7dMm?: number;
    closedRoadId?: string | 'none';
  }
): ZoneRiskAssessment[] {
  const isSimulated = Boolean(overrides);
  const insufficient = !payload;

  const baseAntecedent = payload?.antecedent7dMm ?? 0;
  const baseForecast24h = payload?.forecast24hMm ?? 0;

  return CHENNAI_ZONES.map((zone) => {
    const isTargetSim = isSimulated && (!overrides?.targetZoneId || overrides.targetZoneId === zone.id);
    const antMm = isTargetSim && overrides?.simulatedAntecedent7dMm !== undefined
      ? overrides.simulatedAntecedent7dMm
      : baseAntecedent;
    const f24Mm = isTargetSim && overrides?.simulatedRainfall24hMm !== undefined
      ? overrides.simulatedRainfall24hMm
      : baseForecast24h;

    const normRain24 = Math.min(1, Math.max(0, f24Mm / 150));
    const normAnt7d = Math.min(1, Math.max(0, antMm / 180));
    // Lower elevation in Chennai (2.8m vs 7.4m) yields higher waterlogging susceptibility
    const normLowElev = Math.min(1, Math.max(0.2, (10 - zone.meanElevationM) / 8));
    const normHist = Math.min(1, Math.max(0, zone.historicalVulnerabilityScore));

    const factors: WeightedFactorContribution[] = [
      {
        factorId: 'rain-24h',
        label: '24-Hour Rainfall Intensity',
        weightPercent: 30,
        rawMeasurement: `${f24Mm.toFixed(1)} mm / 24h${isTargetSim ? ' (SIMULATED)' : ''}`,
        normalizedScore: normRain24,
        weightedContribution: Math.round(normRain24 * 30 * 10) / 10,
        justification: 'Normalized against 150 mm/24h Chennai urban drainage design exceedance proxy.',
      },
      {
        factorId: 'ant-7d',
        label: '7-Day Antecedent Saturation',
        weightPercent: 25,
        rawMeasurement: `${antMm.toFixed(1)} mm / 7d${isTargetSim ? ' (SIMULATED)' : ''}`,
        normalizedScore: normAnt7d,
        weightedContribution: Math.round(normAnt7d * 25 * 10) / 10,
        justification: 'Normalized against 180 mm/7d soil & marshland saturation threshold.',
      },
      {
        factorId: 'low-elevation',
        label: 'Low-Lying Terrain Elevation Deficit',
        weightPercent: 25,
        rawMeasurement: `${zone.meanElevationM.toFixed(1)} m MSL (${zone.typicalSlopeDeg.toFixed(1)}° slope)`,
        normalizedScore: normLowElev,
        weightedContribution: Math.round(normLowElev * 25 * 10) / 10,
        justification: 'Coastal plain elevation below 10 m MSL reduces gravitational stormwater runoff.',
      },
      {
        factorId: 'hist-drainage',
        label: 'Historical Flood Recurrence & Basin Proxy',
        weightPercent: 20,
        rawMeasurement: `${Math.round(normHist * 100)}/100 historical exposure index`,
        normalizedScore: normHist,
        weightedContribution: Math.round(normHist * 20 * 10) / 10,
        justification: 'Grounded in 2015, 2021 & 2023 Chennai inundation ward inventories.',
      },
    ];

    const compositeScore = insufficient
      ? 0
      : Math.round(factors.reduce((sum, f) => sum + f.weightedContribution, 0));
    const riskCategory = classifyRiskScore(compositeScore);
    const classification: EvidenceClassification = isTargetSim ? 'Simulated' : 'Live';

    return {
      zone,
      compositeScore,
      riskCategory,
      factors,
      dataClassification: classification,
      isSimulated: isTargetSim,
      insufficientEvidence: insufficient,
      explanation: insufficient
        ? INSUFFICIENT_EVIDENCE_MESSAGE
        : `${zone.name} scores ${compositeScore}/100 (${riskCategory}) from ${f24Mm.toFixed(1)} mm 24h rain, ${antMm.toFixed(1)} mm 7d saturation, ${zone.meanElevationM}m elevation, and basin history. Rainfall alone does not confirm inundation.`,
    };
  }).sort((a, b) => b.compositeScore - a.compositeScore);
}

/* ============================================================================
   3. NILGIRIS LANDSLIDE WEIGHTED SUSCEPTIBILITY & TRIGGER ASSESSMENT
   Weights sum to 100%:
   - 35% Terrain Slope Steepness (static DEM slope angle relative to 30° failure threshold)
   - 25% 7-Day Antecedent Rainfall & Soil Wetness (pore-water saturation driver)
   - 20% Forecast/Scenario 24h Rainfall Trigger (normalized to 110 mm/24h ghat trigger)
   - 20% Historical NASA GLC / GSI Susceptibility & Road-Cut Exposure
   ============================================================================ */

export function evaluateNilgirisLandslideSectors(
  payload: NilgirisLandslidePayload | null,
  overrides?: {
    targetZoneId?: string;
    simulatedRainfall24hMm?: number;
    simulatedAntecedent7dMm?: number;
    nilgirisSlopeSaturationOverride?: 'normal' | 'saturated' | 'cut-slope-disturbed';
  }
): ZoneRiskAssessment[] {
  const isSimulated = Boolean(overrides);
  const insufficient = !payload;

  const baseAntecedent = payload?.antecedent7dMm ?? 0;
  const baseForecast24h = payload?.forecast24hMm ?? 0;
  const baseSoilMoisture = payload?.soilMoistureTopLayer ?? 0.25;

  return NILGIRIS_ZONES.map((zone) => {
    const isTargetSim = isSimulated && (!overrides?.targetZoneId || overrides.targetZoneId === zone.id);
    const antMm = isTargetSim && overrides?.simulatedAntecedent7dMm !== undefined
      ? overrides.simulatedAntecedent7dMm
      : baseAntecedent;
    const f24Mm = isTargetSim && overrides?.simulatedRainfall24hMm !== undefined
      ? overrides.simulatedRainfall24hMm
      : baseForecast24h;

    const satBoost =
      isTargetSim && overrides?.nilgirisSlopeSaturationOverride === 'saturated'
        ? 0.2
        : isTargetSim && overrides?.nilgirisSlopeSaturationOverride === 'cut-slope-disturbed'
          ? 0.3
          : 0;

    // Blend live DEM slope from payload with sector escarpment slope baseline
    const effectiveSlope =
      payload?.estimatedSlopeDegrees !== null && payload?.estimatedSlopeDegrees !== undefined
        ? Math.max(zone.typicalSlopeDeg, (zone.typicalSlopeDeg * 0.7 + payload.estimatedSlopeDegrees * 0.3))
        : zone.typicalSlopeDeg;

    const normSlope = Math.min(1, Math.max(0, effectiveSlope / 30 + (overrides?.nilgirisSlopeSaturationOverride === 'cut-slope-disturbed' && isTargetSim ? 0.15 : 0)));
    const normAntMoisture = Math.min(1, Math.max(0, (antMm / 140) * 0.65 + Math.min(1, baseSoilMoisture / 0.45) * 0.35 + satBoost));
    const normTrigger24 = Math.min(1, Math.max(0, f24Mm / 110));
    const historicalCountNear = (payload?.historicalLandslides ?? []).filter((h) => {
      const dLat = h.latitude - zone.latitude;
      const dLon = h.longitude - zone.longitude;
      return Math.sqrt(dLat * dLat + dLon * dLon) <= 0.4;
    }).length;
    const normHist = Math.min(1, Math.max(0, zone.historicalVulnerabilityScore * 0.8 + Math.min(0.2, historicalCountNear * 0.05)));

    const factors: WeightedFactorContribution[] = [
      {
        factorId: 'dem-slope',
        label: 'DEM Slope & Escarpment Steepness',
        weightPercent: 35,
        rawMeasurement: `${effectiveSlope.toFixed(1)}° slope · ${zone.meanElevationM} m elev.`,
        normalizedScore: normSlope,
        weightedContribution: Math.round(normSlope * 35 * 10) / 10,
        justification: 'Steep charnockite/gneiss slopes (>=20–30°) govern static gravitational instability.',
      },
      {
        factorId: 'ant-moisture',
        label: 'Antecedent Rain & Soil Saturation',
        weightPercent: 25,
        rawMeasurement: `${antMm.toFixed(1)} mm / 7d · Soil ${baseSoilMoisture.toFixed(2)} m³/m³`,
        normalizedScore: normAntMoisture,
        weightedContribution: Math.round(normAntMoisture * 25 * 10) / 10,
        justification: 'Antecedent wetness increases pore-water pressure in weathered regolith.',
      },
      {
        factorId: 'rain-trigger',
        label: '24-Hour Rainfall Trigger Potential',
        weightPercent: 20,
        rawMeasurement: `${f24Mm.toFixed(1)} mm / 24h${isTargetSim ? ' (SIMULATED)' : ''}`,
        normalizedScore: normTrigger24,
        weightedContribution: Math.round(normTrigger24 * 20 * 10) / 10,
        justification: 'Normalized against 110 mm/24h regional monsoon slope-trigger threshold.',
      },
      {
        factorId: 'hist-glc',
        label: 'Historical Inventory & Cut-Slope Cover',
        weightPercent: 20,
        rawMeasurement: `${historicalCountNear} nearby historical records · index ${Math.round(normHist * 100)}`,
        normalizedScore: normHist,
        weightedContribution: Math.round(normHist * 20 * 10) / 10,
        justification: 'Derived from GSI/NASA GLC Nilgiris slide history and road-cut escarpment exposure.',
      },
    ];

    const compositeScore = insufficient
      ? 0
      : Math.round(factors.reduce((sum, f) => sum + f.weightedContribution, 0));
    const riskCategory = classifyRiskScore(compositeScore);
    const classification: EvidenceClassification = isTargetSim ? 'Simulated' : 'Live';

    return {
      zone,
      compositeScore,
      riskCategory,
      factors,
      dataClassification: classification,
      isSimulated: isTargetSim,
      insufficientEvidence: insufficient,
      explanation: insufficient
        ? INSUFFICIENT_EVIDENCE_MESSAGE
        : `${zone.name} has ${riskCategory} susceptibility (${compositeScore}/100) from ~${effectiveSlope.toFixed(1)}° slope, ${antMm.toFixed(1)} mm antecedent rain, and ${f24Mm.toFixed(1)} mm forecast/scenario trigger. Susceptibility is NOT a confirmed landslide prediction.`,
    };
  }).sort((a, b) => b.compositeScore - a.compositeScore);
}

/* ============================================================================
   4. INFRASTRUCTURE DEPENDENCY & ISOLATION ANALYSIS
   ============================================================================ */

function approxKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * 111.32;
  const dLon = (lon2 - lon1) * 111.32 * Math.cos((lat1 * Math.PI) / 180);
  return Math.sqrt(dLat * dLat + dLon * dLon);
}

export function analyzeInfrastructureImpact(
  facilities: RescueFacility[],
  zoneAssessments: ZoneRiskAssessment[],
  closedRoadId: string | 'none' = 'none'
): InfrastructureImpactItem[] {
  const closedRoad = ROAD_CLOSURE_OPTIONS.find((r) => r.id === closedRoadId) ?? null;

  return facilities.map((facility) => {
    let nearest = zoneAssessments[0];
    let bestDist = Infinity;
    for (const za of zoneAssessments) {
      const d = approxKm(facility.latitude, facility.longitude, za.zone.latitude, za.zone.longitude);
      if (d < bestDist) {
        bestDist = d;
        nearest = za;
      }
    }

    const insideZoneRadius = bestDist <= (nearest?.zone.radiusMeters ?? 3000) / 1000;
    const isNearClosedRoad = closedRoad
      ? closedRoad.coordinates.some(([lat, lon]) => approxKm(facility.latitude, facility.longitude, lat, lon) <= 3.2) ||
        closedRoad.zoneId === nearest?.zone.id
      : false;

    let accessibilityStatus: InfrastructureImpactItem['accessibilityStatus'] = 'Accessible';
    let blockingReason = 'No active or simulated road blockage intersecting access corridor.';

    if (isNearClosedRoad && closedRoad) {
      accessibilityStatus = 'Potentially Isolated';
      blockingReason = `SIMULATED closure on ${closedRoad.name} restricts primary road approach.`;
    } else if (
      insideZoneRadius &&
      (nearest?.riskCategory === 'VERY HIGH' || nearest?.riskCategory === 'HIGH')
    ) {
      accessibilityStatus = 'Constrained';
      blockingReason = `Located within ${nearest.riskCategory} risk zone (${nearest.zone.name}); approach roads subject to waterlogging/debris delays.`;
    }

    return {
      facility,
      nearestZoneName: nearest?.zone.name ?? 'Regional Perimeter',
      nearestCorridorId: nearest?.zone.criticalRoadCorridors[0] ?? 'Primary Road',
      accessibilityStatus,
      blockingReason,
    };
  });
}

/* ============================================================================
   5. ADAPTIVE RESPONSE PRIORITIZATION ENGINE
   ============================================================================ */

export function prioritizeResponseLocations(
  zoneAssessments: ZoneRiskAssessment[],
  infrastructureImpacts: InfrastructureImpactItem[]
): PriorityLocationRank[] {
  const ranked = zoneAssessments.map((za) => {
    const inZoneInfra = infrastructureImpacts.filter((item) => item.nearestZoneName === za.zone.name);
    const isolatedCount = inZoneInfra.filter((i) => i.accessibilityStatus === 'Potentially Isolated').length;
    const constrainedCount = inZoneInfra.filter((i) => i.accessibilityStatus === 'Constrained').length;

    const popNorm = Math.min(1, za.zone.populationProxy / 280000);
    const infraPenalty = Math.min(1, (isolatedCount * 2 + constrainedCount) / 8);
    // Transparent priority formula: 55% Hazard Score + 25% Population Exposure Proxy + 20% Access/Infrastructure Vulnerability
    const priorityScore = Math.round(
      za.compositeScore * 0.55 + popNorm * 25 + infraPenalty * 20
    );

    const rationale =
      `Risk ${za.compositeScore}/100 (${za.riskCategory}) · Pop. proxy ~${za.zone.populationProxy.toLocaleString()} · ` +
      `${isolatedCount} isolated & ${constrainedCount} constrained OSM facilities.`;

    const recommendedAdvisory =
      za.zone.hazard === 'chennai-flood'
        ? isolatedCount > 0
          ? `Decision Advisory (No Auto-Dispatch): Verify alternate detours around ${za.zone.criticalRoadCorridors[0]} and confirm hospital backup power in ${za.zone.name}.`
          : `Decision Advisory: Pre-inspect stormwater outfalls and hospital access roads in ${za.zone.name}.`
        : isolatedCount > 0
          ? `Decision Advisory (No Auto-Dispatch): Verify ghat road clearance on ${za.zone.criticalRoadCorridors[0]} and alert local civil engineers for ${za.zone.name}.`
          : `Decision Advisory: Monitor rainfall thresholds and retaining wall seepage in ${za.zone.name}.`;

    const topFactors = [...za.factors]
      .sort((a, b) => b.weightedContribution - a.weightedContribution)
      .slice(0, 2)
      .map((f) => `${f.label} (+${f.weightedContribution})`);

    return {
      rank: 0,
      zoneId: za.zone.id,
      zoneName: za.zone.name,
      hazard: za.zone.hazard,
      priorityScore,
      hazardScore: za.compositeScore,
      riskCategory: za.riskCategory,
      populationProxy: za.zone.populationProxy,
      affectedFacilitiesCount: inZoneInfra.length,
      constrainedFacilitiesCount: constrainedCount,
      isolatedFacilitiesCount: isolatedCount,
      topFactors,
      rationale,
      recommendedAdvisory,
      isSimulated: za.isSimulated || isolatedCount > 0,
    };
  });

  ranked.sort((a, b) => b.priorityScore - a.priorityScore);
  return ranked.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

/* ============================================================================
   6. INTERACTIVE SCENARIO SIMULATOR ENGINE
   ============================================================================ */

export function buildScenarioComparison(
  hazard: ResqHazardType,
  input: SimulatedScenarioInput,
  chennaiPayload: ChennaiFloodPayload | null,
  nilgirisPayload: NilgirisLandslidePayload | null,
  facilities: RescueFacility[]
): ScenarioComparisonResult {
  const baselineZones =
    hazard === 'chennai-flood'
      ? evaluateChennaiFloodZones(chennaiPayload)
      : evaluateNilgirisLandslideSectors(nilgirisPayload);

  const simulatedZones =
    hazard === 'chennai-flood'
      ? evaluateChennaiFloodZones(chennaiPayload, {
          targetZoneId: input.targetZoneId,
          simulatedRainfall24hMm: input.simulatedRainfall24hMm,
          simulatedAntecedent7dMm: input.simulatedAntecedent7dMm,
          closedRoadId: input.closedRoadId,
        })
      : evaluateNilgirisLandslideSectors(nilgirisPayload, {
          targetZoneId: input.targetZoneId,
          simulatedRainfall24hMm: input.simulatedRainfall24hMm,
          simulatedAntecedent7dMm: input.simulatedAntecedent7dMm,
          nilgirisSlopeSaturationOverride: input.nilgirisSlopeSaturationOverride,
        });

  const targetBaseline =
    baselineZones.find((z) => z.zone.id === input.targetZoneId) ?? baselineZones[0];
  const targetSimulated =
    simulatedZones.find((z) => z.zone.id === input.targetZoneId) ?? simulatedZones[0];

  const baselineInfra = analyzeInfrastructureImpact(facilities, baselineZones, 'none');
  const simulatedInfra = analyzeInfrastructureImpact(facilities, simulatedZones, input.closedRoadId);

  const baselineIsolated = baselineInfra.filter(
    (i) => i.accessibilityStatus === 'Potentially Isolated'
  ).length;
  const simulatedIsolated = simulatedInfra.filter(
    (i) => i.accessibilityStatus === 'Potentially Isolated'
  ).length;

  const priorityShifts = prioritizeResponseLocations(simulatedZones, simulatedInfra);

  return {
    isSimulated: true,
    label: 'SIMULATED SCENARIO',
    input,
    baselineZones,
    simulatedZones,
    targetBaseline,
    targetSimulated,
    scoreDelta: targetSimulated.compositeScore - targetBaseline.compositeScore,
    affectedInfrastructure: simulatedInfra,
    newlyIsolatedCount: Math.max(0, simulatedIsolated - baselineIsolated),
    priorityShifts,
  };
}
