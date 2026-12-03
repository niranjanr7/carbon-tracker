import { describe, expect, it } from "vitest";
import { scoreForPeriod } from "./leaderboard";
import type { LeaderboardEntry } from "./cloud-data";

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
