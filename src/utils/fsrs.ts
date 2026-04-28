export function isFiniteFsrsMetric(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function formatFsrsMetric(
  value: number | null | undefined,
  digits = 4,
  fallback = "--",
) {
  return isFiniteFsrsMetric(value) ? value.toFixed(digits) : fallback;
}

export function diffFsrsMetric(
  current: number | null | undefined,
  baseline: number | null | undefined,
) {
  if (!isFiniteFsrsMetric(current) || !isFiniteFsrsMetric(baseline)) {
    return null;
  }

  return current - baseline;
}

export function describeFsrsMetric(value: number | null | undefined) {
  return isFiniteFsrsMetric(value) ? `为 ${value.toFixed(4)}` : "暂不可用";
}
