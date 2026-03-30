/**
 * Diagnostics layer — interprets diagnostics-rules.json.
 * Computes metric values based on drivers, correlations, and vessel state.
 */

export interface MetricRange { min: number; max: number }

export interface Correlation {
  sourceMetric: string;
  factor: number;
}

export interface MetricDriver {
  type: 'speed-proportional' | 'decay' | 'noise' | 'constant';
  // speed-proportional
  baseRatio?: number;
  speedRatio?: number;
  refSpeed?: number;
  // decay
  ratePerSecond?: number;
  speedMultiplier?: number;
  startValue?: number;
  // noise
  center?: number;
  // constant
  value?: number;
  // common
  noise?: number;
}

export interface MetricRule {
  id: string;
  category: string;
  label: string;
  unit: string;
  nominal: MetricRange;
  warning: MetricRange;
  critical: MetricRange;
  driver: MetricDriver;
  correlations?: Correlation[];
}

export interface DiagnosticsConfig {
  updateRate: number; // probability per frame to update (0-1)
  metrics: MetricRule[];
}

function gaussianNoise(stddev: number): number {
  if (stddev === 0) return 0;
  const u1 = Math.random();
  const u2 = Math.random();
  return stddev * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Compute the raw value for a metric given the current vessel state.
 */
export function computeMetricValue(
  rule: MetricRule,
  vesselSpeed: number,
  simulationTime: number,
  currentReadings: Record<string, number>,
): number {
  const d = rule.driver;
  const midNominal = (rule.nominal.min + rule.nominal.max) / 2;
  let value: number;

  switch (d.type) {
    case 'speed-proportional': {
      const base = d.baseRatio ?? 0.3;
      const speedR = d.speedRatio ?? 0.7;
      const ref = d.refSpeed ?? 15;
      value = midNominal * (base + speedR * (vesselSpeed / ref));
      break;
    }
    case 'decay': {
      const start = d.startValue ?? midNominal;
      const rate = d.ratePerSecond ?? 0.01;
      const speedMult = 1 + ((d.speedMultiplier ?? 1) - 1) * (vesselSpeed / (d.refSpeed ?? 15));
      value = start - rate * speedMult * simulationTime;
      break;
    }
    case 'noise': {
      const center = d.center ?? midNominal;
      value = center;
      break;
    }
    case 'constant': {
      value = d.value ?? midNominal;
      break;
    }
    default:
      value = midNominal;
  }

  // Apply noise
  const noiseLevel = d.noise ?? 0.02;
  value += gaussianNoise(Math.abs(value) * noiseLevel);

  // Apply correlations: adjust based on other metric values
  if (rule.correlations) {
    for (const corr of rule.correlations) {
      const sourceValue = currentReadings[corr.sourceMetric];
      if (sourceValue !== undefined) {
        // Get source metric's nominal midpoint for normalization
        const deviation = sourceValue * corr.factor;
        value += deviation;
      }
    }
  }

  // Clamp to non-negative
  return Math.max(0, value);
}

/**
 * Determine status from value and thresholds.
 */
export function getMetricStatus(
  value: number, rule: MetricRule,
): 'nominal' | 'warning' | 'critical' {
  if (value < rule.critical.min || value > rule.critical.max) return 'critical';
  if (value < rule.warning.min || value > rule.warning.max) return 'warning';
  return 'nominal';
}
