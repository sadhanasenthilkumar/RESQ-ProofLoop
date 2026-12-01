export type NavPageId =
  | 'mission-control'
  | 'geospatial-map'
  | 'flood-intelligence'
  | 'landslide-intelligence'
  | 'infrastructure'
  | 'scenario-lab'
  | 'evidence-vault'
  | 'reports'
  | 'settings';

export type ResqHazardType = 'chennai-flood' | 'nilgiris-landslide';

export type RiskCategory = 'LOW' | 'MODERATE' | 'HIGH' | 'VERY HIGH';

export type SeverityLevel = 'Critical' | 'High' | 'Moderate' | 'Low';

export type EvidenceClassification =
  | 'Live'
  | 'Recently Updated'
  | 'Historical'
  | 'Simulated'
  | 'Demonstration';

export type EvidenceVerificationStatus =
  | 'Unverified'
  | 'Corroborated'
  | 'Disputed'
  | 'Outdated';

export type EvidenceCategory =
  | 'Field Observation'
  | 'Weather Telemetry'
  | 'Infrastructure Report'
  | 'Municipal Bulletin'
  | 'Satellite / SAR Reference'
  | 'Historical Record';

export type DataAvailabilityStatus = 'Available' | 'Partial' | 'Unavailable';
export type DataQualityLevel = 'High' | 'Moderate' | 'Low' | 'Missing';
export type ConfidenceTier = 'High' | 'Moderate' | 'Low' | 'Insufficient';

export interface ExternalSourceStatus {
  name: string;
  classification: EvidenceClassification;
  status: DataAvailabilityStatus;
  retrievedAt: string;
  observationDate: string;
  geographicCoverage: string;
  dataQuality: DataQualityLevel;
  confidenceLevel: ConfidenceTier;
  detail: string;
  missingOrOutdated?: string;
}

export interface EvidenceVerificationSummary {
  sufficientEvidence: boolean;
  insufficientBannerText: string | null;
  overallConfidence: ConfidenceTier;
  overallQuality: DataQualityLevel;
  availableCount: number;
  partialCount: number;
  unavailableCount: number;
  sources: ExternalSourceStatus[];
  missingOrOutdatedSummary: string[];
  recommendedVerificationActions: string[];
}

export interface ProofLoopBreakdown {
  observed: string;
  supportingEvidence: string[];
  verificationStatusSummary: string;
  isVerified: boolean;
  uncertainties: string[];
  prioritizationRationale: string;
  recommendedNextAction: string;
}

export interface WeightedFactorContribution {
  factorId: string;
  label: string;
  weightPercent: number;
  rawMeasurement: string;
  normalizedScore: number; // 0..1
  weightedContribution: number; // 0..weightPercent
  justification: string;
}

export interface RainfallSeriesPoint {
  date: string;
  rainfallMm: number;
  period: 'Antecedent' | 'Forecast';
}

export interface HistoricalHazardEvent {
  id: string;
  hazard: ResqHazardType;
  title: string;
  sectorName: string;
  dateIso: string;
  rainfallContext: string;
  observedImpact: string;
  latitude: number;
  longitude: number;
  source: string;
  classification: 'Historical';
}

export interface WaterBodyOrCorridor {
  id: string;
  name: string;
  region: 'chennai' | 'nilgiris';
  type: 'drainage_basin' | 'river_canal' | 'marshland' | 'ghat_road' | 'arterial_road';
  coordinates: [number, number][];
  vulnerabilityNote: string;
}

export interface RescueFacility {
  id: string;
  name: string;
  category: RescueFacilityCategory;
  latitude: number;
  longitude: number;
  distanceKm: number;
  address: string;
  phone?: string;
  operator?: string;
  dataNote: string;
}

export type RescueFacilityCategory =
  | 'hospital'
  | 'clinic'
  | 'school'
  | 'shelter'
  | 'assembly_point'
  | 'fire_station'
  | 'police';

export interface RescueFacilitiesResponse {
  center: { latitude: number; longitude: number; label: string };
  radiusMeters: number;
  source: string;
  retrievedAt: string;
  disclaimer: string;
  facilities: RescueFacility[];
}

export interface EstimatedRouteResponse {
  distanceKm: number;
  durationMinutes: number;
  coordinates: [number, number][];
  source: string;
  retrievedAt: string;
  disclaimer: string;
}

export interface ZoneGeoDefinition {
  id: string;
  name: string;
  region: 'chennai' | 'nilgiris';
  hazard: ResqHazardType;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  meanElevationM: number;
  typicalSlopeDeg: number;
  populationProxy: number;
  drainageOrLandCoverNote: string;
  historicalVulnerabilityScore: number; // 0..1 based on documented Tamil Nadu events
  criticalRoadCorridors: string[];
}

export interface ZoneRiskAssessment {
  zone: ZoneGeoDefinition;
  compositeScore: number; // 0..100 transparent weighted sum
  riskCategory: RiskCategory;
  factors: WeightedFactorContribution[];
  dataClassification: EvidenceClassification;
  isSimulated: boolean;
  insufficientEvidence: boolean;
  explanation: string;
}

export interface InfrastructureImpactItem {
  facility: RescueFacility;
  nearestZoneName: string;
  nearestCorridorId: string;
  accessibilityStatus: 'Accessible' | 'Constrained' | 'Potentially Isolated';
  blockingReason: string;
}

export interface PriorityLocationRank {
  rank: number;
  zoneId: string;
  zoneName: string;
  hazard: ResqHazardType;
  priorityScore: number; // 0..100 (55% Hazard + 25% Pop + 20% Access)
  hazardScore: number; // 0..100 (weighted hazard susceptibility compositeScore)
  riskCategory: RiskCategory;
  populationProxy: number;
  affectedFacilitiesCount: number;
  constrainedFacilitiesCount: number;
  isolatedFacilitiesCount: number;
  topFactors: string[];
  rationale: string;
  recommendedAdvisory: string;
  isSimulated: boolean;
}

export interface ChennaiFloodPayload {
  region: 'Chennai, Tamil Nadu, India';
  center: { latitude: number; longitude: number };
  retrievedAt: string;
  antecedent7dMm: number;
  forecast24hMm: number;
  forecast72hMm: number;
  peakHourlyMm: number;
  currentTempC: number;
  currentHumidityPercent: number;
  currentWindKmh: number;
  elevationMeters: number | null;
  rainfallSeries: RainfallSeriesPoint[];
  nasaPowerPrecipitationMm7d: number | null;
  historicalEvents: HistoricalHazardEvent[];
  gdacsFloodAlertsNearby: Array<{
    id: string;
    title: string;
    alertLevel: string;
    distanceKm: number;
    fromDate: string;
    source: string;
  }>;
  sarAndBhuvanStatus: ExternalSourceStatus[];
  sources: ExternalSourceStatus[];
  disclaimer: string;
}

export interface NilgirisLandslidePayload {
  region: 'The Nilgiris, Tamil Nadu, India';
  center: { latitude: number; longitude: number };
  retrievedAt: string;
  elevationMeters: number | null;
  estimatedSlopeDegrees: number | null;
  antecedent7dMm: number;
  forecast24hMm: number;
  forecast72hMm: number;
  soilMoistureTopLayer: number | null;
  soilMoistureRootZone: number | null;
  nasaPowerRain7dMm: number | null;
  nasaPowerSoilWetness: number | null;
  rainfallSeries: RainfallSeriesPoint[];
  historicalLandslides: HistoricalHazardEvent[];
  gsiAndBhuvanStatus: ExternalSourceStatus[];
  sources: ExternalSourceStatus[];
  disclaimer: string;
}

export interface RoadClosureOption {
  id: string;
  name: string;
  region: 'chennai' | 'nilgiris';
  zoneId: string;
  coordinates: [number, number][];
  impactDescription: string;
}

export interface SimulatedScenarioInput {
  hazard: ResqHazardType;
  targetZoneId: string;
  simulatedRainfall24hMm: number;
  simulatedAntecedent7dMm: number;
  closedRoadId: string | 'none';
  nilgirisSlopeSaturationOverride?: 'normal' | 'saturated' | 'cut-slope-disturbed';
}

export interface ScenarioComparisonResult {
  isSimulated: true;
  label: 'SIMULATED SCENARIO';
  input: SimulatedScenarioInput;
  baselineZones: ZoneRiskAssessment[];
  simulatedZones: ZoneRiskAssessment[];
  targetBaseline: ZoneRiskAssessment;
  targetSimulated: ZoneRiskAssessment;
  scoreDelta: number;
  affectedInfrastructure: InfrastructureImpactItem[];
  newlyIsolatedCount: number;
  priorityShifts: PriorityLocationRank[];
}

export interface EvidenceItem {
  id: string;
  title: string;
  source: string;
  region: 'Chennai' | 'Nilgiris';
  hazard: ResqHazardType;
  timestamp: string;
  category: EvidenceCategory;
  classification: EvidenceClassification;
  status: EvidenceVerificationStatus;
  geographicCoverage: string;
  notes: string;
  isDemo: boolean;
}

export type ResourceCategory =
  | 'Medical teams'
  | 'Rescue teams'
  | 'Emergency vehicles'
  | 'Water supplies'
  | 'Food supplies'
  | 'Emergency kits';

export interface ResourceItem {
  id: string;
  name: string;
  category: ResourceCategory;
  totalQuantity: number;
  allocatedQuantity: number;
  unit: string;
  location: string;
  region: 'Chennai' | 'Nilgiris';
  updatedAt: string;
  isDemo: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  target: string;
  details: string;
}

export interface AgentOutputCard {
  agentNumber: 1 | 2 | 3 | 4;
  agentName: string;
  roleTitle: string;
  summary: string;
  findings: string[];
  actionableGuidance: string;
  groundedInputsUsed: string[];
}

export interface CooperatingAgentsReport {
  generatedAt: string;
  hazard: ResqHazardType;
  engineMode: 'gemini-cooperating-agents' | 'deterministic-fallback';
  modelUsed?: string;
  insufficientEvidenceTriggered: boolean;
  agents: AgentOutputCard[];
  advisoryNotice: string;
}

export interface LabeledValidationSample {
  id: string;
  hazard: ResqHazardType;
  eventLabel: string;
  date: string;
  predictedScore: number;
  predictedPositive: boolean;
  actualPositive: boolean;
  predictedMagnitudeOrValue?: number;
  actualMagnitudeOrValue?: number;
}

export interface ConfusionMatrixCounts {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export interface CalibrationBin {
  binLabel: string;
  count: number;
  meanPredictedProb: number;
  observedFrequency: number;
}

export interface ModelValidationReport {
  status: 'Validated' | 'Not yet validated';
  reason: string;
  totalSamples: number;
  trainCount: number;
  testCount: number;
  splitRatioTrain: number;
  precision: number | null;
  recall: number | null;
  f1Score: number | null;
  confusionMatrix: ConfusionMatrixCounts | null;
  mae: number | null;
  rmse: number | null;
  brierScore: number | null;
  calibrationBins: CalibrationBin[];
  isBenchmarkDataset: boolean;
}

export interface WeatherCurrent {
  temperatureC: number;
  humidityPercent: number;
  precipitationMm: number;
  windSpeedKmh: number;
  windGustsKmh?: number;
  weatherCode: number;
  weatherLabel: string;
  observationTime: string;
}

export interface WeatherHourlyPoint {
  time: string;
  hourLabel: string;
  temperatureC: number;
  precipitationProbability: number;
  precipitationMm: number;
  windSpeedKmh: number;
  windGustsKmh?: number;
}

export interface WeatherDailyPoint {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationSumMm: number;
  windSpeedMaxKmh: number;
  windGustsMaxKmh?: number;
}

export interface WeatherReport {
  locationName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  source: string;
  retrievedAt: string;
  current: WeatherCurrent;
  hourly: WeatherHourlyPoint[];
  daily: WeatherDailyPoint[];
}

export interface GeocodedLocation {
  id: number;
  name: string;
  admin1?: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  population?: number;
}
