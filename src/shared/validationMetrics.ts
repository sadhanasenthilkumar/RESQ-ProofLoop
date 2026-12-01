import type {
  CalibrationBin,
  ConfusionMatrixCounts,
  LabeledValidationSample,
  ModelValidationReport,
  ResqHazardType,
} from './types.ts';

export function splitTrainTestSamples(
  samples: LabeledValidationSample[],
  trainRatio = 0.7
): {
  train: LabeledValidationSample[];
  test: LabeledValidationSample[];
} {
  const clampedRatio = Math.max(0.5, Math.min(0.9, trainRatio));
  const splitIdx = Math.floor(samples.length * clampedRatio);
  return {
    train: samples.slice(0, splitIdx),
    test: samples.slice(splitIdx),
  };
}

export function computeConfusionMatrix(samples: LabeledValidationSample[]): ConfusionMatrixCounts {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const s of samples) {
    if (s.predictedPositive && s.actualPositive) tp++;
    else if (s.predictedPositive && !s.actualPositive) fp++;
    else if (!s.predictedPositive && !s.actualPositive) tn++;
    else fn++;
  }

  return { tp, fp, tn, fn };
}

export function computeClassificationMetrics(cm: ConfusionMatrixCounts): {
  precision: number;
  recall: number;
  f1Score: number;
} {
  const precision = cm.tp + cm.fp > 0 ? cm.tp / (cm.tp + cm.fp) : 0;
  const recall = cm.tp + cm.fn > 0 ? cm.tp / (cm.tp + cm.fn) : 0;
  const f1Score =
    precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    precision: Math.round(precision * 1000) / 1000,
    recall: Math.round(recall * 1000) / 1000,
    f1Score: Math.round(f1Score * 1000) / 1000,
  };
}

export function computeRegressionErrors(samples: LabeledValidationSample[]): {
  mae: number | null;
  rmse: number | null;
} {
  const paired = samples.filter(
    (s) =>
      typeof s.actualMagnitudeOrValue === 'number' &&
      Number.isFinite(s.actualMagnitudeOrValue) &&
      typeof s.predictedMagnitudeOrValue === 'number' &&
      Number.isFinite(s.predictedMagnitudeOrValue)
  );

  if (paired.length === 0) {
    return { mae: null, rmse: null };
  }

  let absSum = 0;
  let sqSum = 0;
  for (const p of paired) {
    const err = (p.predictedMagnitudeOrValue as number) - (p.actualMagnitudeOrValue as number);
    absSum += Math.abs(err);
    sqSum += err * err;
  }

  return {
    mae: Math.round((absSum / paired.length) * 1000) / 1000,
    rmse: Math.round(Math.sqrt(sqSum / paired.length) * 1000) / 1000,
  };
}

export function computeCalibrationMetrics(samples: LabeledValidationSample[]): {
  brierScore: number | null;
  calibrationBins: CalibrationBin[];
} {
  const valid = samples.filter(
    (s) => Number.isFinite(s.predictedScore) && s.predictedScore >= 0 && s.predictedScore <= 1
  );
  if (valid.length === 0) {
    return { brierScore: null, calibrationBins: [] };
  }

  let brierSum = 0;
  for (const s of valid) {
    const y = s.actualPositive ? 1 : 0;
    brierSum += Math.pow(s.predictedScore - y, 2);
  }

  const binDefs = [
    { label: '0.00–0.25', min: 0, max: 0.25 },
    { label: '0.25–0.50', min: 0.25, max: 0.5 },
    { label: '0.50–0.75', min: 0.5, max: 0.75 },
    { label: '0.75–1.00', min: 0.75, max: 1.01 },
  ];

  const calibrationBins: CalibrationBin[] = binDefs.map((b) => {
    const inBin = valid.filter((s) => s.predictedScore >= b.min && s.predictedScore < b.max);
    if (inBin.length === 0) {
      return {
        binLabel: b.label,
        count: 0,
        meanPredictedProb: 0,
        observedFrequency: 0,
      };
    }
    const meanPred = inBin.reduce((sum, s) => sum + s.predictedScore, 0) / inBin.length;
    const obsFreq = inBin.filter((s) => s.actualPositive).length / inBin.length;
    return {
      binLabel: b.label,
      count: inBin.length,
      meanPredictedProb: Math.round(meanPred * 1000) / 1000,
      observedFrequency: Math.round(obsFreq * 1000) / 1000,
    };
  });

  return {
    brierScore: Math.round((brierSum / valid.length) * 1000) / 1000,
    calibrationBins,
  };
}

export function evaluateValidationDataset(
  samples: LabeledValidationSample[],
  trainRatio = 0.7,
  isBenchmarkDataset = false
): ModelValidationReport {
  if (samples.length < 10) {
    return {
      status: 'Not yet validated',
      reason:
        samples.length === 0
          ? 'Not yet validated — no historical validation records loaded. Load the Tamil Nadu Historical Benchmark Set or paste labeled observations to compute holdout metrics.'
          : `Not yet validated — only ${samples.length} record(s) supplied; at least 10 labeled samples are required for a holdout split.`,
      totalSamples: samples.length,
      trainCount: 0,
      testCount: 0,
      splitRatioTrain: trainRatio,
      precision: null,
      recall: null,
      f1Score: null,
      confusionMatrix: null,
      mae: null,
      rmse: null,
      brierScore: null,
      calibrationBins: [],
      isBenchmarkDataset,
    };
  }

  const { train, test } = splitTrainTestSamples(samples, trainRatio);
  const cm = computeConfusionMatrix(test);
  const { precision, recall, f1Score } = computeClassificationMetrics(cm);
  const { mae, rmse } = computeRegressionErrors(test);
  const { brierScore, calibrationBins } = computeCalibrationMetrics(test);

  return {
    status: 'Validated',
    reason: isBenchmarkDataset
      ? 'Evaluated strictly on the holdout split of the documented Chennai Flood & Nilgiris Landslide Historical Benchmark Set.'
      : 'Evaluated strictly on the holdout split of your custom labeled dataset.',
    totalSamples: samples.length,
    trainCount: train.length,
    testCount: test.length,
    splitRatioTrain: trainRatio,
    precision,
    recall,
    f1Score,
    confusionMatrix: cm,
    mae,
    rmse,
    brierScore,
    calibrationBins,
    isBenchmarkDataset,
  };
}

export function parseValidationCsv(
  csvText: string,
  defaultHazard: ResqHazardType = 'chennai-flood'
): LabeledValidationSample[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const rows: LabeledValidationSample[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 3) continue;
    const predictedScore = Number(cols[0]);
    const predictedPositive = cols[1] === '1' || cols[1].toLowerCase() === 'true';
    const actualPositive = cols[2] === '1' || cols[2].toLowerCase() === 'true';
    const predVal = cols[3] !== undefined && cols[3] !== '' ? Number(cols[3]) : undefined;
    const actVal = cols[4] !== undefined && cols[4] !== '' ? Number(cols[4]) : undefined;
    if (!Number.isFinite(predictedScore)) continue;

    rows.push({
      id: `csv-row-${i}`,
      hazard: defaultHazard,
      date: new Date().toISOString().slice(0, 10),
      predictedScore: Math.max(0, Math.min(1, predictedScore)),
      predictedPositive,
      actualPositive,
      predictedMagnitudeOrValue: Number.isFinite(predVal) ? predVal : undefined,
      actualMagnitudeOrValue: Number.isFinite(actVal) ? actVal : undefined,
      eventLabel: cols[5] || `Record #${i}`,
    });
  }
  return rows;
}
