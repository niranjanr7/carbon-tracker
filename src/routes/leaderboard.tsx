import { createFileRoute, Link } from "@tanstack/react-router";
import { Award, Crown, Medal, Share2, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell, Panel } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/firebase";
import { useRecords } from "@/lib/carbon";
import {
  publishLeaderboardEntry,
  saveCloudAccount,
  watchAccount,
  watchLeaderboard,
  type LeaderboardEntry,
} from "@/lib/cloud-data";
import { createLeaderboardEntry, scoreForPeriod } from "@/lib/leaderboard";
import { seo } from "@/lib/seo";
import { toast } from "sonner";

export const Route = createFileRoute("/leaderboard")({
  head: () =>
    seo("Leaderboard", "Celebrate lower footprints and eco progress."),
  component: Leaderboard,
});

type Period = "week" | "month" | "all";
type BoardType = "Individuals" | "Industries" | "Friends";
const badges = [
  "Green Starter",
  "7-Day Streak",
  "Low-Carbon Commuter",
  "Energy Saver",
  "Planet Hero",
];
const medals = ["#d9a51b", "#9aa7ad", "#b96b3d"];

function Leaderboard() {
  const records = useRecords();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [publicOptIn, setPublicOptIn] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [period, setPeriod] = useState<Period>("month");
  const [boardType, setBoardType] = useState<BoardType>("Individuals");
  const [remaining, setRemaining] = useState("");
  const uid = auth.currentUser?.uid;
  const [publicId, setPublicId] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    const stopAccount = watchAccount(
      uid,
      (account) => {
        setPublicOptIn(account.leaderboardPublic ?? false);
        setAnonymous(account.leaderboardAnonymous ?? false);
        setPublicId(account.leaderboardPublicId ?? null);
        if (account.leaderboardPublic) {
          const entryId = account.leaderboardPublicId ?? crypto.randomUUID();
          const saveEntry = async () => {
            if (!account.leaderboardPublicId) {
              await saveCloudAccount(uid, { leaderboardPublicId: entryId });
            }
            await publishLeaderboardEntry(
              createLeaderboardEntry(
                entryId,
                account.leaderboardAnonymous
                  ? "Anonymous eco warrior"
                  : account.profile?.name ||
                      auth.currentUser?.displayName ||
                      "CarbonTracker user",
                account.leaderboardAnonymous ?? false,
                records,
              ),
            );
          };
          void saveEntry().catch((error: unknown) =>
            toast.error(
              error instanceof Error
                ? `Unable to refresh your leaderboard score: ${error.message}`
                : "Unable to refresh your leaderboard score.",
            ),
          );
        }
      },
      (error) =>
        toast.error(`Unable to load leaderboard preferences: ${error.message}`),
    );
    const stopLeaderboard = watchLeaderboard(setEntries, (error) =>
      toast.error(`Unable to load leaderboard: ${error.message}`),
    );
    return () => {
      stopAccount();
      stopLeaderboard();
    };
  }, [records, uid]);

  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      const daysUntilSunday = (7 - now.getDay()) % 7 || 7;
      const end = new Date(now);
      end.setDate(now.getDate() + daysUntilSunday);
      end.setHours(0, 0, 0, 0);
      const seconds = Math.max(
        0,
        Math.floor((end.getTime() - now.getTime()) / 1000),
      );
      const days = Math.floor(seconds / 86400);
      const hours = Math.floor((seconds % 86400) / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      setRemaining(`${days}d ${hours}h ${minutes}m`);
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const ranked = useMemo(
    () =>
      [...entries]
        .map((entry) => ({
          ...entry,
          periodScore: scoreForPeriod(entry, period),
        }))
        .sort(
          (a, b) =>
            b.periodScore - a.periodScore ||
            (period === "week"
              ? a.weeklyKg - b.weeklyKg
              : period === "month"
                ? a.monthlyKg - b.monthlyKg
                : a.allTimeKg - b.allTimeKg),
        ),
    [entries, period],
  );
  const myRank = publicId
    ? ranked.findIndex((entry) => entry.id === publicId) + 1
    : 0;
  const myEntry = publicId
    ? entries.find((entry) => entry.id === publicId)
    : undefined;
  const nextRank = myRank > 1 ? ranked[myRank - 2] : undefined;
  const rankGap =
    nextRank && myEntry
      ? Math.max(0, nextRank.periodScore - scoreForPeriod(myEntry, period))
      : 0;
  const chartData = useMemo(() => {
    const totals = new Map<string, number>();
    for (const record of records) {
      const month = record.date.slice(0, 7);
      totals.set(
        month,
        (totals.get(month) ?? 0) +
          record.transport +
          record.energy +
          record.lpg +
          record.food,
      );
    }
    return [...totals.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, value]) => ({
        month: new Date(`${month}-01T00:00:00`).toLocaleDateString("en", {
          month: "short",
        }),
        value: +value.toFixed(1),
      }));
  }, [records]);
  const periodEmissions = (entry: LeaderboardEntry) =>
    period === "week"
      ? entry.weeklyKg
      : period === "month"
        ? entry.monthlyKg
        : entry.allTimeKg;
  const comparisonData = [
    { name: "You", value: myEntry ? periodEmissions(myEntry) : 0 },
    {
      name: "Opted-in average",
      value: entries.length
        ? +(
            entries.reduce((sum, entry) => sum + periodEmissions(entry), 0) /
            entries.length
          ).toFixed(1)
        : 0,
    },
  ];

  const shareRank = async (challenge = false) => {
    const rankText = challenge
      ? `Join me for a low-carbon challenge on CarbonTracker! My current rank is ${myRank ? `#${myRank}` : "not ranked yet"}.`
      : myRank
        ? `I'm #${myRank} on CarbonTracker's eco leaderboard!`
        : "I'm reducing my footprint with CarbonTracker!";
    try {
      if (navigator.share) {
        await navigator.share({ title: "CarbonTracker rank", text: rankText });
      } else {
        await navigator.clipboard.writeText(rankText);
        toast.success("Rank copied to clipboard.");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") {
        toast.error(`Unable to share rank: ${error.message}`);
      }
    }
  };

  return (
    <AppShell
      title="Leaderboard"
      subtitle="Lowest footprint wins. Climb the ranks!"
      artwork="leaderboard"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(["Individuals", "Industries", "Friends"] as const).map((type) => (
            <Button
              key={type}
              variant={boardType === type ? "default" : "outline"}
              onClick={() => setBoardType(type)}
            >
              {type}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["week", "This Week"],
              ["month", "This Month"],
              ["all", "All Time"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={period === value ? "secondary" : "outline"}
              onClick={() => setPeriod(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      <Panel className="mb-4 bg-gradient-to-r from-[#e7f8ec] to-[#f7fcf8]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary">
              {myRank ? `You are #${myRank}` : "Your rank is private"}
            </p>
            <p className="text-sm text-muted-foreground">
              {myRank
                ? myRank === 1
                  ? "You're at the top of the board!"
                  : `${rankGap} points from the next rank`
                : "Opt in to share a summarized score and join the rankings."}
            </p>
          </div>
          <div className="flex gap-2">
            {!publicOptIn && (
              <Button asChild variant="outline">
                <Link to="/profile">Manage privacy</Link>
              </Button>
            )}
            <Button variant="outline" onClick={() => void shareRank()}>
              <Share2 className="mr-2 h-4 w-4" /> Share rank
            </Button>
            <Button variant="outline" onClick={() => void shareRank(true)}>
              <Users className="mr-2 h-4 w-4" /> Challenge a friend
            </Button>
          </div>
        </div>
      </Panel>

      {boardType === "Individuals" ? (
        <>
          {ranked.length === 0 ? (
            <Panel className="mb-4 flex min-h-52 flex-col items-center justify-center text-center">
              <Users className="mb-3 h-10 w-10 text-primary" />
              <h2 className="font-semibold">No public rankings yet</h2>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                Rankings include only people who opt in from Profile. Your
                footprint history is never shared.
              </p>
            </Panel>
          ) : (
            <>
              <div className="mb-4 grid items-end gap-3 sm:grid-cols-3">
                {ranked.slice(0, 3).map((entry, index) => (
                  <PodiumCard
                    key={entry.id}
                    entry={entry}
                    rank={index + 1}
                    score={entry.periodScore}
                    current={entry.id === publicId}
                    className={
                      index === 0
                        ? "sm:order-2 sm:pb-5"
                        : index === 1
                          ? "sm:order-1"
                          : "sm:order-3"
                    }
                  />
                ))}
              </div>
              <Panel className="mb-4 overflow-x-auto">
                <table className="w-full min-w-[690px] text-left text-sm">
                  <thead className="border-b text-xs text-muted-foreground">
                    <tr>
                      <th className="py-3">Rank</th>
                      <th>Name</th>
                      <th>Eco score</th>
                      <th>Total CO₂e</th>
                      <th>Streak</th>
                      <th>Badges</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {ranked.slice(3).map((entry, index) => {
                      const rank = index + 4;
                      const current = entry.id === publicId;
                      const emissions =
                        period === "week"
                          ? entry.weeklyKg
                          : period === "month"
                            ? entry.monthlyKg
                            : entry.allTimeKg;
                      return (
                        <tr
                          key={entry.id}
                          className={current ? "bg-secondary/70" : ""}
                        >
                          <td className="py-3 font-semibold">
                            {rank}{" "}
                            <span
                              className="ml-1 text-xs text-muted-foreground"
                              title="Movement history is not available yet"
                            >
                              —
                            </span>
                          </td>
                          <td>
                            {entry.anonymous
                              ? "Anonymous eco warrior"
                              : entry.displayName}
                            {current && (
                              <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">
                                YOU
                              </span>
                            )}
                          </td>
                          <td>
                            <Score value={entry.periodScore} />
                          </td>
                          <td>{emissions.toLocaleString()} kg</td>
                          <td>{entry.streakDays} days</td>
                          <td>{entry.badges}/5</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {ranked.length <= 3 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    More community members will appear here as they opt in.
                  </p>
                )}
              </Panel>
            </>
          )}
        </>
      ) : (
        <Panel className="mb-4 flex min-h-48 flex-col items-center justify-center text-center">
          <Users className="mb-3 h-9 w-9 text-primary" />
          <h2 className="font-semibold">
            {boardType} rankings are not available yet
          </h2>
          <p className="mt-1 max-w-lg text-sm text-muted-foreground">
            {boardType === "Industries"
              ? "Facility reports are private to each account; organization-wide rankings need a verified shared reporting workspace."
              : "Friend connections are not configured. Individual public rankings are available when users opt in."}
          </p>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Your emissions history">
          {chartData.length ? (
            <div className="h-56">
              <ResponsiveContainer>
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient
                      id="rankHistory"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#008c45" stopOpacity={0.3} />
                      <stop
                        offset="95%"
                        stopColor="#008c45"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Area
                    dataKey="value"
                    name="kg CO₂e"
                    stroke="#008c45"
                    fill="url(#rankHistory)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <ChartEmpty />
          )}
        </Panel>
        <Panel title="You vs opted-in average">
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={comparisonData}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="name" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Bar
                  dataKey="value"
                  name="Monthly kg CO₂e"
                  radius={[6, 6, 0, 0]}
                >
                  {comparisonData.map((item, index) => (
                    <Cell
                      key={item.name}
                      fill={index ? "#f5b000" : "#008c45"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel title="Eco badge showcase">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {badges.map((badge, index) => {
              const unlocked = (myEntry?.badges ?? 0) > index;
              return (
                <div
                  key={badge}
                  className={`flex items-center gap-3 rounded-xl border p-3 ${unlocked ? "bg-secondary/50" : "opacity-50"}`}
                >
                  <Award className="h-7 w-7 text-primary" />
                  <div>
                    <p className="text-sm font-medium">{badge}</p>
                    <p className="text-xs text-muted-foreground">
                      {unlocked ? "Unlocked" : "Keep building your eco habits"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
        <Panel className="bg-gradient-to-br from-[#064b35] to-[#078659] text-white">
          <p className="text-xs font-semibold tracking-widest text-emerald-100">
            WEEKLY CHALLENGE
          </p>
          <h2 className="mt-3 font-display text-2xl font-bold">
            Make this week count
          </h2>
          <p className="mt-2 text-sm text-emerald-50/80">
            Log your footprint consistently and work toward a lower-carbon
            routine.
          </p>
          <div className="mt-5 flex items-center justify-between border-t border-white/20 pt-4">
            <span className="text-sm">Resets in</span>
            <strong>{remaining || "—"}</strong>
          </div>
        </Panel>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        Eco score = 100 − normalized reported footprint + capped streak and
        badge bonuses. Scores are calculated from each opted-in user’s
        summarized emissions. Your detailed records remain private.
      </p>
    </AppShell>
  );
}

function PodiumCard({
  entry,
  rank,
  score,
  current,
  className,
}: {
  entry: LeaderboardEntry & { periodScore: number };
  rank: number;
  score: number;
  current: boolean;
  className: string;
}) {
  const Icon = rank === 1 ? Crown : rank === 2 ? Medal : Award;
  return (
    <div
      className={`rounded-2xl border bg-card p-4 text-center shadow-soft ${className} ${current ? "ring-2 ring-primary/40" : ""}`}
    >
      <Icon className="mx-auto h-7 w-7" style={{ color: medals[rank - 1] }} />
      <div className="mx-auto mt-2 flex h-12 w-12 items-center justify-center rounded-full bg-secondary font-display text-lg font-bold text-primary">
        {entry.anonymous ? "?" : entry.displayName.charAt(0).toUpperCase()}
      </div>
      <p className="mt-2 truncate font-semibold">
        {entry.anonymous ? "Anonymous eco warrior" : entry.displayName}
      </p>
      <p className="text-xs text-muted-foreground">
        #{rank} · {score} eco points
      </p>
      <div className="mt-3 h-2 rounded-full bg-muted">
        <div
          className="h-2 rounded-full bg-primary"
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
}

function Score({ value }: { value: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 w-20 overflow-hidden rounded-full bg-muted">
        <span
          className="block h-full rounded-full bg-primary"
          style={{ width: `${value}%` }}
        />
      </span>
      <strong>{value}</strong>
    </span>
  );
}

function ChartEmpty() {
  return (
    <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">
      Log carbon records to build your history chart.
    </div>
  );
}
