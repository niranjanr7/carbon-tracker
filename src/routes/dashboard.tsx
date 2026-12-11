import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Leaf,
  Calendar,
  Globe,
  Award,
  Car,
  TrendingDown,
  TrendingUp,
  Factory,
  Trophy,
  Sparkles,
} from "lucide-react";
import {
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { AppShell, Panel } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Donut, Bars, Trend } from "@/components/Charts";
import { useMonthlyGoal, useUser, stats, useRecords } from "@/lib/carbon";
import {
  watchAccount,
  watchFacilityReports,
  watchLeaderboard,
  type FacilityReport,
  type LeaderboardEntry,
} from "@/lib/cloud-data";
import { auth } from "@/lib/firebase";
import { scoreForPeriod } from "@/lib/leaderboard";
import { toast } from "sonner";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/dashboard")({
  head: () => seo("Dashboard", "Your carbon footprint at a glance."),
  component: Dashboard,
});

function Stat({
  icon: I,
  label,
  value,
  sub,
  sparkline,
  change,
}: {
  icon: typeof Leaf;
  label: string;
  value: string;
  sub: string;
  sparkline: number[];
  change: number;
}) {
  return (
    <Panel className="flex items-center gap-4">
      <div className="rounded-lg bg-secondary p-3">
        <I className="h-6 w-6 text-primary" />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-display text-xl font-bold">{value}</p>
        <div className="flex items-center gap-2">
          <p className="text-xs text-primary">{sub}</p>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] ${change <= 0 ? "bg-secondary text-primary" : "bg-destructive/10 text-destructive"}`}
          >
            {change > 0 ? "+" : ""}
            {change}%
          </span>
        </div>
        <div className="mt-1 h-8 w-24">
          <Sparkline values={sparkline} />
        </div>
      </div>
    </Panel>
  );
}

function Dashboard() {
  return <DashboardContent />;
}

function DashboardContent() {
  const records = useRecords();
  const s = stats(records);
  const user = useUser();
  const monthlyGoal = useMonthlyGoal();
  const navigate = useNavigate();
  const [reports, setReports] = useState<FacilityReport[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardPublicId, setLeaderboardPublicId] = useState<string | null>(
    null,
  );
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const down = s.change <= 0;
  const uid = auth.currentUser?.uid;
  const goalProgress = Math.min(
    100,
    (s.thisMonth / Math.max(1, monthlyGoal)) * 100,
  );
  const myLeaderboardEntry = leaderboard.find(
    (entry) => entry.id === leaderboardPublicId,
  );
  const ranked = [...leaderboard].sort(
    (a, b) => scoreForPeriod(b, "month") - scoreForPeriod(a, "month"),
  );
  const myRank = leaderboardPublicId
    ? ranked.findIndex((entry) => entry.id === leaderboardPublicId) + 1
    : 0;

  useEffect(() => {
    if (!uid) return;
    const stopReports =
      user.accountType === "industry"
        ? watchFacilityReports(uid, setReports, (error) =>
            toast.error(`Unable to load industry preview: ${error.message}`),
          )
        : undefined;
    const stopLeaderboard = watchLeaderboard(setLeaderboard, (error) =>
      toast.error(`Unable to load leaderboard preview: ${error.message}`),
    );
    const stopAccount = watchAccount(
      uid,
      (account) => setLeaderboardPublicId(account.leaderboardPublicId ?? null),
      (error) =>
        toast.error(`Unable to load leaderboard status: ${error.message}`),
    );
    return () => {
      stopReports?.();
      stopLeaderboard();
      stopAccount();
    };
  }, [uid, user.accountType]);

  const askAssistant = () => {
    if (assistantQuestion.trim()) {
      localStorage.setItem(
        `carbontracker.${encodeURIComponent(uid ?? "")}.assistant.prefill`,
        assistantQuestion.trim(),
      );
    }
    void navigate({ to: "/assistant" });
  };

  return (
    <AppShell
      title={`Welcome back, ${user.name}!`}
      subtitle="Let's make a positive impact today."
      artwork="dashboard"
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={Leaf}
          label="Latest Footprint"
          value={`${s.latest} kg CO₂e`}
          sub="Most recent entry"
          sparkline={s.daily.map((item) => item.value)}
          change={s.change}
        />
        <Stat
          icon={Calendar}
          label="This Month"
          value={`${s.thisMonth} kg CO₂e`}
          sub={`${Math.abs(s.change)}% ${down ? "below" : "above"} last month`}
          sparkline={s.monthly.map((item) => item.value)}
          change={s.change}
        />
        <Stat
          icon={Globe}
          label="Total Emissions"
          value={`${s.total} kg`}
          sub={`${records.length} records`}
          sparkline={s.daily.map((item) => item.value)}
          change={s.change}
        />
        <Stat
          icon={Award}
          label="Environmental Score"
          value={`${s.score}/100`}
          sub={s.score > 60 ? "Good progress!" : "Room to improve"}
          sparkline={s.monthly.map((item) => item.value)}
          change={s.change}
        />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Emission Sources">
          <Donut data={s.breakdown} total={s.thisMonth} />
        </Panel>
        <Panel title="Daily Emissions">
          <Bars data={s.daily} x="day" />
        </Panel>
        <Panel title="Monthly Trend">
          {records.length ? (
            <Trend data={s.monthly} />
          ) : (
            <div className="flex h-56 flex-col items-center justify-center text-center text-sm text-muted-foreground">
              <Leaf className="mb-2 h-8 w-8 text-primary/50" />
              <p>Your monthly trend will appear after your first entry.</p>
              <Link to="/calculator" className="mt-2 text-primary underline">
                Add your first footprint
              </Link>
            </div>
          )}
        </Panel>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Category footprint · radar">
          <div className="h-56">
            <ResponsiveContainer>
              <RadarChart data={s.breakdown}>
                <PolarGrid />
                <PolarAngleAxis dataKey="name" fontSize={11} />
                <Tooltip />
                <Radar
                  dataKey="value"
                  stroke="#008c45"
                  fill="#00a650"
                  fillOpacity={0.28}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Environmental score">
          <div className="flex h-56 flex-col items-center justify-center">
            <div
              className="relative flex h-36 w-36 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#008c45 ${s.score * 3.6}deg, var(--muted) 0deg)`,
              }}
            >
              <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-card">
                <span className="font-display text-3xl font-bold">
                  {s.score}
                </span>
                <span className="text-xs text-muted-foreground">
                  out of 100
                </span>
              </div>
            </div>
          </div>
        </Panel>
        <Panel title="Monthly goal progress">
          <div className="flex h-56 flex-col items-center justify-center">
            <div
              className="relative flex h-36 w-36 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#f5b000 ${goalProgress * 3.6}deg, var(--muted) 0deg)`,
              }}
            >
              <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-card">
                <span className="font-display text-2xl font-bold">
                  {goalProgress.toFixed(0)}%
                </span>
                <span className="text-xs text-muted-foreground">
                  of {monthlyGoal} kg
                </span>
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {s.thisMonth} kg this month
            </p>
          </div>
        </Panel>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Panel className="flex items-center gap-4">
          <Car className="h-10 w-10 text-chart-2" />
          <div>
            <p className="text-sm text-muted-foreground">
              Your Highest Emission Category
            </p>
            <p className="font-semibold text-primary">
              {s.top?.name} ({s.top?.pct}%)
            </p>
          </div>
        </Panel>
        <Panel className="flex items-center gap-4">
          {down ? (
            <TrendingDown className="h-10 w-10 text-primary" />
          ) : (
            <TrendingUp className="h-10 w-10 text-destructive" />
          )}
          <div>
            <p className="text-sm text-muted-foreground">
              This Month vs Last Month
            </p>
            <p className="font-display text-2xl font-bold">{s.change}%</p>
          </div>
        </Panel>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {user.accountType === "industry" && (
          <Panel className="flex items-center gap-4">
            <Factory className="h-9 w-9 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Industry reporting</p>
              <p className="truncate text-sm text-muted-foreground">
                {reports.length
                  ? `${reports[0]?.facilityName ?? "Facility"} · ${reports[0]?.emissionsKg ?? 0} kg CO₂e`
                  : "No facility reports yet"}
              </p>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link to="/industry">Open</Link>
            </Button>
          </Panel>
        )}
        <Panel className="flex items-center gap-4">
          <Trophy className="h-9 w-9 text-chart-2" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Leaderboard</p>
            <p className="truncate text-sm text-muted-foreground">
              {myLeaderboardEntry
                ? `Your rank: #${myRank} · ${scoreForPeriod(myLeaderboardEntry, "month")} points`
                : "Opt in to see your rank"}
            </p>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link to="/leaderboard">View</Link>
          </Button>
        </Panel>
        <Panel>
          <div className="mb-2 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <p className="font-semibold">Ask EcoBot</p>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              askAssistant();
            }}
            className="flex gap-2"
          >
            <Input
              value={assistantQuestion}
              onChange={(event) => setAssistantQuestion(event.target.value)}
              placeholder="Ask about your footprint…"
            />
            <Button type="submit">Ask</Button>
          </form>
        </Panel>
      </div>
    </AppShell>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const data = values.map((value, index) => ({ index, value }));
  return (
    <ResponsiveContainer>
      <LineChart data={data}>
        <Line dataKey="value" stroke="#00a650" strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
