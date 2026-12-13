import { describe, expect, it } from "vitest";
import {
  createIndustryLeaderboardEntries,
  scoreForPeriod,
} from "./leaderboard";
import type { LeaderboardEntry } from "./cloud-data";
import type { FacilityReport } from "./cloud-data";

const entry = (monthlyKg: number): LeaderboardEntry => ({
  id: "public-entry",
  displayName: "Participant",
  anonymous: true,
  score: 0,
  weeklyKg: 0,
  monthlyKg,
  allTimeKg: monthlyKg,
  streakDays: 0,
  badges: 0,
  updatedAt: "2026-01-01T00:00:00.000Z",
});

describe("leaderboard scores", () => {
  it("ranks a lower monthly footprint above a higher one", () => {
    expect(scoreForPeriod(entry(50), "month")).toBeGreaterThan(
      scoreForPeriod(entry(200), "month"),
    );
  });

  it("keeps all period scores within the 0–100 range", () => {
    expect(scoreForPeriod(entry(100_000), "month")).toBe(0);
    expect(scoreForPeriod(entry(0), "month")).toBe(100);
  });
});

describe("industry leaderboard entries", () => {
  it("aggregates each facility and scores its emissions intensity", () => {
    const reports: FacilityReport[] = [
      {
        id: "north-jan",
        facilityName: "North Plant",
        sector: "Steel & Metals",
        period: "2026-01",
        emissionsKg: 200,
        electricityKwh: 0,
        productionTonnes: 10,
        intensity: 20,
        createdAt: "2026-01-31T00:00:00.000Z",
      },
      {
        id: "north-feb",
        facilityName: " north plant ",
        sector: "Steel & Metals",
        period: "2026-02",
        emissionsKg: 300,
        electricityKwh: 0,
        productionTonnes: 20,
        intensity: 15,
        createdAt: "2026-02-28T00:00:00.000Z",
      },
    ];

    expect(
      createIndustryLeaderboardEntries("industry-1", reports, ""),
    ).toMatchObject([
      {
        ownerId: "industry-1",
        displayName: "North Plant",
        score: 98,
        hasData: true,
      },
    ]);
  });

  it("keeps an industry account listed without ranking a facility lacking production data", () => {
    expect(
      createIndustryLeaderboardEntries("industry-1", [], "Bengaluru Plant"),
    ).toMatchObject([
      {
        displayName: "Bengaluru Plant",
        score: 0,
        hasData: false,
      },
    ]);
  });
});
