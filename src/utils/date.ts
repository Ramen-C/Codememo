import type { CardState, StudyActivity } from "../types";

export interface HeatmapCell {
  date: string;
  count: number;
  outsideYear: boolean;
}

export function formatDateTime(value: string | null) {
  if (!value) {
    return "暂无";
  }
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

export function formatDueLabel(
  value: string,
  nextDayStart: string,
  cardState?: CardState | null,
) {
  if (cardState !== "review") {
    return formatDateTime(value);
  }

  const diffDays = differenceInStudyDays(
    getStudyDayDate(new Date(value), nextDayStart),
    getStudyDayDate(new Date(), nextDayStart),
  );

  if (diffDays <= 0) {
    return "今天到期";
  }
  if (diffDays === 1) {
    return "明天到期";
  }
  return `${diffDays} 天后到期`;
}

export function calculateStudyStreak(points: StudyActivity["points"], nextDayStart: string) {
  if (points.length === 0) {
    return 0;
  }

  const activeDates = new Set(points.filter((point) => point.count > 0).map((point) => point.date));

  let cursor = getStudyDayDate(new Date(), nextDayStart);
  let streak = 0;

  while (activeDates.has(formatDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export function buildHeatmapCells(year: number, points: StudyActivity["points"]): HeatmapCell[] {
  const pointMap = new Map(points.map((point) => [point.date, point.count]));
  const firstDay = new Date(year, 0, 1);
  const lastDay = new Date(year, 11, 31);
  const start = stripTime(firstDay);
  start.setDate(start.getDate() - start.getDay());
  const end = stripTime(lastDay);
  end.setDate(end.getDate() + (6 - end.getDay()));

  const cells: HeatmapCell[] = [];
  for (const current = new Date(start); current <= end; current.setDate(current.getDate() + 1)) {
    const key = formatDateKey(current);
    cells.push({
      date: key,
      count: pointMap.get(key) ?? 0,
      outsideYear: current.getFullYear() !== year,
    });
  }
  return cells;
}

function stripTime(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function getStudyDayDate(date: Date, nextDayStart: string) {
  const [hours, minutes] = parseNextDayStart(nextDayStart);
  return stripTime(new Date(date.getTime() - (hours * 60 + minutes) * 60_000));
}

function parseNextDayStart(nextDayStart: string) {
  const match = nextDayStart.match(/^(\d{2}):(\d{2})$/);
  if (!match) {
    return [0, 0] as const;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return [0, 0] as const;
  }

  return [hours, minutes] as const;
}

function differenceInStudyDays(left: Date, right: Date) {
  return Math.round((left.getTime() - right.getTime()) / 86_400_000);
}

function formatDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}
