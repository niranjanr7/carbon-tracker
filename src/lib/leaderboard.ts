import { totalOf, type CarbonRecord } from "@/lib/carbon";
import type {
  FacilityReport,
  IndustryLeaderboardEntry,
  LeaderboardEntry,
} from "@/lib/cloud-data";

export function createIndustryLeaderboardEntries(
  uid: string,
  reports: FacilityReport[],
  fallbackFacilityName: string,
): IndustryLeaderboardEntry[] {
  const facilities = new Map<
    string,
    { displayName: string; emissionsKg: number; productionTonnes: number }
  >();

  for (const report of reports) {
    const displayName = report.facilityName.trim();
    const key = displayName.toLocaleLowerCase();
    if (!key) continue;
    const facility = facilities.get(key) ?? {
      displayName,
      emissionsKg: 0,
      productionTonnes: 0,
    };
    facility.emissionsKg += report.emissionsKg;
    facility.productionTonnes += report.productionTonnes;
    facilities.set(key, facility);
  }

  if (facilities.size === 0 && fallbackFacilityName.trim()) {
    const displayName = fallbackFacilityName.trim();
    facilities.set(displayName.toLocaleLowerCase(), {
      displayName,
      emissionsKg: 0,
      productionTonnes: 0,
    });
  }

  const updatedAt = new Date().toISOString();
  return [...facilities.entries()].map(([key, facility]) => {
    const hasData = facility.productionTonnes > 0;
    const intensity = hasData
      ? facility.emissionsKg / facility.productionTonnes
      : 0;
    return {
      id: `${uid}_${encodeURIComponent(key)}`,
      ownerId: uid,
      displayName: facility.displayName,
      score: hasData
        ? Math.max(0, Math.min(100, Math.round(100 - intensity / 10)))
        : 0,
      hasData,
      updatedAt,
    };
  });
}

export function createLeaderboardEntry(
  id: string,
  displayName: string,
  anonymous: boolean,
  records: CarbonRecord[],
): LeaderboardEntry {
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);
  const monthPrefix = now.toISOString().slice(0, 7);
  const weeklyKg = records
    .filter((record) => new Date(`${record.date}T00:00:00`) >= weekStart)
    .reduce((sum, record) => sum + totalOf(record), 0);
  const monthlyKg = records
    .filter((record) => record.date.startsWith(monthPrefix))
    .reduce((sum, record) => sum + totalOf(record), 0);
  const allTimeKg = records.reduce((sum, record) => sum + totalOf(record), 0);
  const recordDays = new Set(records.map((record) => record.date));
  const today = new Date();
  if (!recordDays.has(today.toISOString().slice(0, 10))) {
    today.setUTCDate(today.getUTCDate() - 1);
  }
  let streakDays = 0;
  const day = today;
  while (recordDays.has(day.toISOString().slice(0, 10))) {
    streakDays += 1;
    day.setUTCDate(day.getUTCDate() - 1);
  }
  const badgeConditions = [
    records.length > 0,
    streakDays >= 7,
    monthlyKg <= 100 && monthlyKg > 0,
    records.length > 0 && records.every((record) => record.energy < 2),
    allTimeKg > 0 && monthlyKg <= allTimeKg / Math.max(1, records.length),
  ];
  let badges = 0;
  for (const isEarned of badgeConditions) {
    if (!isEarned) break;
    badges += 1;
  }
  const score = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        100 - (monthlyKg / 300) * 100 + Math.min(streakDays, 20) + badges * 2,
      ),
    ),
  );
  return {
    id,
    displayName,
    anonymous,
    score,
    weeklyKg: +weeklyKg.toFixed(1),
    monthlyKg: +monthlyKg.toFixed(1),
    allTimeKg: +allTimeKg.toFixed(1),
    streakDays,
    badges,
    updatedAt: new Date().toISOString(),
  };
}

export function scoreForPeriod(
  entry: LeaderboardEntry,
  period: "week" | "month" | "all",
) {
  const emissions =
    period === "week"
      ? entry.weeklyKg
      : period === "month"
        ? entry.monthlyKg
        : entry.allTimeKg;
  const baseline = period === "week" ? 75 : period === "month" ? 300 : 5000;
  return Math.max(
    0,
    Math.min(
      100,
      Math.round(
        100 -
          (emissions / baseline) * 100 +
          Math.min(entry.streakDays, 20) +
          entry.badges * 2,
      ),
    ),
  );
}
