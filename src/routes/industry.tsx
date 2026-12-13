import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  Building2,
  Cloud,
  Download,
  Factory,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell, Panel } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth } from "@/lib/firebase";
import { useUser } from "@/lib/carbon";
import {
  deleteFacilityReport,
  saveFacilityReport,
  syncIndustryLeaderboard,
  watchFacilityReports,
  type FacilityReport,
} from "@/lib/cloud-data";
import { createIndustryLeaderboardEntries } from "@/lib/leaderboard";
import { seo } from "@/lib/seo";
import { toast } from "sonner";

export const Route = createFileRoute("/industry")({
  head: () =>
    seo("Industry Reporting", "Log facility emissions and track operations."),
  component: Industry,
});

const sectors = [
  "Textiles",
  "Steel & Metals",
  "Cement",
  "Chemicals",
  "Food & Beverage",
  "Paper & Pulp",
  "Automotive",
  "Electronics",
  "Energy & Power",
  "Mining",
  "Logistics",
  "Other",
];
const colors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];
const currentPeriod = new Date().toISOString().slice(0, 7);
const emptyForm = {
  facilityName: "",
  sector: sectors[0] ?? "Textiles",
  period: currentPeriod,
  emissionsKg: "",
  electricityKwh: "",
  productionTonnes: "",
};

function Industry() {
  const profile = useUser();
  const [reports, setReports] = useState<FacilityReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sectorFilter, setSectorFilter] = useState("All sectors");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<FacilityReport | null>(null);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }
    let syncQueue = Promise.resolve();
    return watchFacilityReports(
      user.uid,
      (nextReports) => {
        setReports(nextReports);
        setLoading(false);
        const entries = createIndustryLeaderboardEntries(
          user.uid,
          nextReports,
          profile.organization || "",
        );
        if (entries.length === 0) return;
        syncQueue = syncQueue
          .then(() => syncIndustryLeaderboard(user.uid, entries))
          .catch((error: unknown) => {
            toast.error(
              error instanceof Error
                ? `Unable to update industry rankings: ${error.message}`
                : "Unable to update industry rankings.",
            );
          });
      },
      (error) => {
        setLoading(false);
        toast.error(`Unable to load facility reports: ${error.message}`);
      },
    );
  }, [profile.name, profile.organization, reloadKey]);

  const filtered = useMemo(
    () =>
      reports.filter((report) => {
        const matchesText = report.facilityName
          .toLowerCase()
          .includes(query.trim().toLowerCase());
        return (
          matchesText &&
          (sectorFilter === "All sectors" || report.sector === sectorFilter)
        );
      }),
    [query, reports, sectorFilter],
  );
  const pageSize = 6;
  const visibleReports = filtered.slice(page * pageSize, (page + 1) * pageSize);
  const totalEmissions = reports.reduce(
    (sum, report) => sum + report.emissionsKg,
    0,
  );
  const totalElectricity = reports.reduce(
    (sum, report) => sum + report.electricityKwh,
    0,
  );
  const totalProduction = reports.reduce(
    (sum, report) => sum + report.productionTonnes,
    0,
  );
  const intensity = totalProduction > 0 ? totalEmissions / totalProduction : 0;
  const facilities = new Set(
    reports.map((report) => report.facilityName.toLowerCase()),
  ).size;
  const sectorsData = Object.entries(
    reports.reduce<Record<string, number>>((result, report) => {
      result[report.sector] = (result[report.sector] ?? 0) + report.emissionsKg;
      return result;
    }, {}),
  ).map(([name, value]) => ({ name, value: +value.toFixed(1) }));
  const monthlyData = Object.entries(
    reports.reduce<Record<string, number>>((result, report) => {
      result[report.period] = (result[report.period] ?? 0) + report.emissionsKg;
      return result;
    }, {}),
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([period, emissions]) => ({
      month: new Date(`${period}-01T00:00:00`).toLocaleDateString("en", {
        month: "short",
        year: "2-digit",
      }),
      emissions: +emissions.toFixed(1),
    }));
  const facilityIntensity = [...reports]
    .filter((report) => report.productionTonnes > 0)
    .sort((a, b) => b.intensity - a.intensity)
    .slice(0, 6)
    .map((report) => ({
      facility: report.facilityName,
      intensity: +report.intensity.toFixed(1),
    }));
  const carbonScore =
    reports.length === 0
      ? 0
      : Math.max(0, Math.min(100, Math.round(100 - intensity / 10)));

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user) {
      toast.error("Sign in again before saving a facility report.");
      return;
    }
    const name = form.facilityName.trim();
    const emissionsKg = Number(form.emissionsKg);
    const electricityKwh = Number(form.electricityKwh);
    const productionTonnes = Number(form.productionTonnes);
    if (
      !name ||
      !form.period ||
      ![emissionsKg, electricityKwh, productionTonnes].every(
        (value) => Number.isFinite(value) && value >= 0,
      )
    ) {
      toast.error(
        "Enter a facility, reporting period, and non-negative values.",
      );
      return;
    }
    const duplicate = reports.find(
      (report) =>
        report.id !== editingId &&
        report.facilityName.trim().toLowerCase() === name.toLowerCase() &&
        report.period === form.period,
    );
    if (duplicate) {
      const update = window.confirm(
        `A report for ${name} in ${form.period} already exists. Update it?`,
      );
      if (!update) return;
      setEditingId(duplicate.id);
    }
    const reportId = editingId ?? duplicate?.id ?? crypto.randomUUID();
    const report: FacilityReport = {
      id: reportId,
      facilityName: name,
      sector: form.sector,
      period: form.period,
      emissionsKg,
      electricityKwh,
      productionTonnes,
      intensity: productionTonnes > 0 ? emissionsKg / productionTonnes : 0,
      createdAt:
        reports.find((existing) => existing.id === reportId)?.createdAt ??
        new Date().toISOString(),
    };
    try {
      await saveFacilityReport(user.uid, report);
      toast.success(
        editingId || duplicate
          ? "Facility report updated."
          : "Facility report saved.",
      );
      resetForm();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Unable to save facility report: ${error.message}`
          : "Unable to save facility report.",
      );
    }
  };

  const edit = (report: FacilityReport) => {
    setEditingId(report.id);
    setForm({
      facilityName: report.facilityName,
      sector: report.sector,
      period: report.period,
      emissionsKg: String(report.emissionsKg),
      electricityKwh: String(report.electricityKwh),
      productionTonnes: String(report.productionTonnes),
    });
    document.getElementById("facility-report-form")?.scrollIntoView({
      behavior: "smooth",
    });
  };

  const remove = async (report: FacilityReport) => {
    const user = auth.currentUser;
    if (
      !user ||
      !window.confirm(
        `Delete the ${report.period} report for ${report.facilityName}?`,
      )
    ) {
      return;
    }
    try {
      await deleteFacilityReport(user.uid, report.id);
      toast.success("Facility report deleted.");
      if (selected?.id === report.id) setSelected(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Unable to delete facility report: ${error.message}`
          : "Unable to delete facility report.",
      );
    }
  };

  const exportCsv = () => {
    const header = [
      "Facility",
      "Sector",
      "Period",
      "Emissions (kg CO2e)",
      "Electricity (kWh)",
      "Production (tonnes)",
      "Intensity (kg CO2e/tonne)",
    ];
    const rows = reports.map((report) =>
      [
        report.facilityName,
        report.sector,
        report.period,
        report.emissionsKg,
        report.electricityKwh,
        report.productionTonnes,
        report.intensity.toFixed(2),
      ]
        .map((value) => `"${String(value).replaceAll('"', '""')}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "carbontracker-industry-reports.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      title="Industry Intelligence"
      subtitle="Facility reporting desk · Track operational emissions by period."
      artwork="industry"
      requiredAccountType="industry"
    >
      <section className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-[#062d1f] via-[#064c3d] to-[#08755d] p-6 text-white shadow-soft sm:p-8">
        <div className="absolute -right-14 -top-20 h-64 w-64 rounded-full border border-emerald-200/20" />
        <div className="absolute -right-3 -top-9 h-48 w-48 rounded-full border border-emerald-200/20" />
        <div className="relative grid items-center gap-8 md:grid-cols-[1.4fr_0.6fr]">
          <div>
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-emerald-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#00F5B4]" />
              INDUSTRY INTELLIGENCE / REPORTING DESK
            </p>
            <h2 className="font-display text-3xl font-bold sm:text-4xl">
              Make every{" "}
              <span className="text-[#00F5B4]">operation count.</span>
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-emerald-50/80">
              Bring facility activity and carbon impact into one clear picture.
              Log a reporting period to build your live emissions record.
            </p>
            <a
              href="#facility-report-form"
              className="mt-5 inline-flex rounded-full border border-emerald-100/30 bg-white/10 px-4 py-2 text-sm font-medium hover:bg-white/20"
            >
              Start a facility report ↓
            </a>
          </div>
          <div className="hidden min-h-44 items-center justify-center md:flex">
            <div className="relative flex h-36 w-36 items-center justify-center rounded-[2rem] border border-[#00F5B4]/40 bg-emerald-200/10 shadow-[0_0_60px_rgba(0,245,180,0.2)]">
              <Factory className="h-16 w-16 text-[#00F5B4]" />
              <span className="absolute -right-12 top-3 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] tracking-wide">
                OPERATIONS
              </span>
              <span className="absolute -bottom-3 -left-12 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] tracking-wide">
                LOWER IMPACT
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          icon={Building2}
          label="Reporting facilities"
          value={String(facilities)}
          caption="Unique sites submitted"
        />
        <Metric
          icon={Cloud}
          label="Reported emissions"
          value={`${(totalEmissions / 1000).toFixed(2)} t`}
          caption={`${totalEmissions.toLocaleString()} kg CO₂e across reports`}
        />
        <Metric
          icon={Activity}
          label="Emissions intensity"
          value={`${intensity.toFixed(1)} kg/t`}
          caption="kg CO₂e per tonne produced"
        />
        <Metric
          icon={Zap}
          label="Energy reported"
          value={`${(totalElectricity / 1000).toFixed(1)} MWh`}
          caption={`${totalElectricity.toLocaleString()} kWh electricity`}
        />
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <Panel
          className="scroll-mt-4"
          title="01 / SUBMIT DATA · Facility report"
        >
          <div
            id="facility-report-form"
            className="mb-4 flex items-center justify-between"
          >
            <span className="text-sm text-muted-foreground">
              Report data is private to your account.
            </span>
            <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
              Private report
            </span>
          </div>
          <form onSubmit={(event) => void submit(event)} className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Step 01 · Facility profile
            </p>
            <div>
              <Label htmlFor="facility-name">Facility name</Label>
              <Input
                id="facility-name"
                required
                maxLength={100}
                value={form.facilityName}
                onChange={(event) =>
                  setForm({ ...form, facilityName: event.target.value })
                }
                placeholder="e.g. Bengaluru Plant"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="facility-sector">Industry sector</Label>
                <select
                  id="facility-sector"
                  className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={form.sector}
                  onChange={(event) =>
                    setForm({ ...form, sector: event.target.value })
                  }
                >
                  {sectors.map((sector) => (
                    <option key={sector}>{sector}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="facility-period">Reporting period</Label>
                <Input
                  id="facility-period"
                  type="month"
                  required
                  value={form.period}
                  onChange={(event) =>
                    setForm({ ...form, period: event.target.value })
                  }
                />
              </div>
            </div>
            <p className="pt-1 text-xs font-semibold uppercase tracking-wide text-primary">
              Step 02 · Operational activity
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <NumberField
                id="report-emissions"
                label="Emissions (kg CO₂e)"
                value={form.emissionsKg}
                onChange={(value) => setForm({ ...form, emissionsKg: value })}
              />
              <NumberField
                id="report-energy"
                label="Electricity (kWh)"
                value={form.electricityKwh}
                onChange={(value) =>
                  setForm({ ...form, electricityKwh: value })
                }
              />
              <NumberField
                id="report-output"
                label="Output (tonnes)"
                value={form.productionTonnes}
                onChange={(value) =>
                  setForm({ ...form, productionTonnes: value })
                }
              />
            </div>
            <p className="-mt-2 text-xs text-muted-foreground">
              Output is used to calculate emissions intensity. Enter 0 if the
              site had no production this period.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">
                {editingId
                  ? "Update facility report →"
                  : "Save facility report →"}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel edit
                </Button>
              )}
            </div>
          </form>
        </Panel>

        <Panel title="02 / ACTIVITY LOG · Recent reports">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
              Live reporting ledger · {reports.length} reports
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="icon"
                aria-label="Refresh reports"
                onClick={() => {
                  setLoading(true);
                  setReloadKey((key) => key + 1);
                }}
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                onClick={exportCsv}
                disabled={!reports.length}
              >
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
            </div>
          </div>
          <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_auto]">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search facility..."
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(0);
                }}
              />
            </div>
            <select
              aria-label="Filter by sector"
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={sectorFilter}
              onChange={(event) => {
                setSectorFilter(event.target.value);
                setPage(0);
              }}
            >
              <option>All sectors</option>
              {sectors.map((sector) => (
                <option key={sector}>{sector}</option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="border-b text-xs text-muted-foreground">
                <tr>
                  <th className="py-2">Facility</th>
                  <th>Period</th>
                  <th>Output</th>
                  <th>Emissions</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {loading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-muted-foreground"
                    >
                      Loading private reports…
                    </td>
                  </tr>
                ) : (
                  visibleReports.map((report) => (
                    <tr key={report.id}>
                      <td className="py-3">
                        <span className="font-medium">
                          {report.facilityName}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {report.sector}
                        </span>
                      </td>
                      <td>{report.period}</td>
                      <td>{report.productionTonnes.toLocaleString()} t</td>
                      <td className="font-semibold text-primary">
                        {report.emissionsKg.toLocaleString()} kg
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`View ${report.facilityName}`}
                            onClick={() => setSelected(report)}
                          >
                            <Search className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${report.facilityName}`}
                            onClick={() => edit(report)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${report.facilityName}`}
                            onClick={() => void remove(report)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
                {!loading && visibleReports.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-muted-foreground"
                    >
                      {reports.length
                        ? "No reports match your filters."
                        : "Your facility reports will appear here after you save one."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {selected && (
            <div className="mt-3 rounded-lg border bg-secondary/40 p-3 text-sm">
              <div className="flex items-center justify-between">
                <strong>
                  {selected.facilityName} · {selected.period}
                </strong>
                <button
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => setSelected(null)}
                >
                  Close
                </button>
              </div>
              <p className="mt-1 text-muted-foreground">
                {selected.sector} · {selected.emissionsKg.toLocaleString()} kg
                CO₂e · {selected.electricityKwh.toLocaleString()} kWh ·
                Intensity {selected.intensity.toFixed(1)} kg/t
              </p>
            </div>
          )}
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>{filtered.length} matching reports</span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={(page + 1) * pageSize >= filtered.length}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Emissions by sector">
          {sectorsData.length ? (
            <div className="h-64">
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={sectorsData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={90}
                    paddingAngle={2}
                  >
                    {sectorsData.map((item, index) => (
                      <Cell
                        key={item.name}
                        fill={colors[index % colors.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyChart />
          )}
        </Panel>
        <Panel title="Monthly emissions trend">
          {monthlyData.length ? (
            <div className="h-64">
              <ResponsiveContainer>
                <AreaChart data={monthlyData}>
                  <defs>
                    <linearGradient
                      id="industryEmissions"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#00a650"
                        stopOpacity={0.35}
                      />
                      <stop
                        offset="95%"
                        stopColor="#00a650"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="emissions"
                    stroke="#008c45"
                    strokeWidth={2}
                    fill="url(#industryEmissions)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyChart />
          )}
        </Panel>
        <Panel title="Emissions intensity by facility">
          {facilityIntensity.length ? (
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart
                  data={facilityIntensity}
                  layout="vertical"
                  margin={{ left: 12 }}
                >
                  <CartesianGrid horizontal={false} stroke="var(--border)" />
                  <XAxis type="number" fontSize={12} />
                  <YAxis
                    type="category"
                    dataKey="facility"
                    width={95}
                    fontSize={11}
                  />
                  <Tooltip />
                  <ReferenceLine
                    x={100}
                    stroke="#f5b000"
                    strokeDasharray="4 4"
                  />
                  <Bar
                    dataKey="intensity"
                    name="kg CO₂e / tonne"
                    fill="#008c45"
                    radius={[0, 6, 6, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyChart />
          )}
        </Panel>
        <Panel title="Energy vs emissions">
          {reports.length ? (
            <div className="h-64">
              <ResponsiveContainer>
                <ScatterChart margin={{ left: 8, right: 12 }}>
                  <CartesianGrid stroke="var(--border)" />
                  <XAxis
                    type="number"
                    dataKey="electricityKwh"
                    name="Electricity"
                    unit=" kWh"
                    fontSize={11}
                  />
                  <YAxis
                    type="number"
                    dataKey="emissionsKg"
                    name="Emissions"
                    unit=" kg"
                    fontSize={11}
                  />
                  <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                  <Scatter data={reports} fill="#008c45" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyChart />
          )}
        </Panel>
        <Panel title="Industry Carbon Score">
          {reports.length ? (
            <div className="flex h-64 items-center justify-center">
              <div
                className="relative flex h-44 w-44 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(#00a650 ${carbonScore * 3.6}deg, var(--muted) 0deg)`,
                }}
              >
                <div className="flex h-36 w-36 flex-col items-center justify-center rounded-full bg-card">
                  <span className="font-display text-4xl font-bold">
                    {carbonScore}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    out of 100
                  </span>
                </div>
              </div>
              <div className="ml-6 max-w-40 text-sm text-muted-foreground">
                {carbonScore >= 70
                  ? "Good"
                  : carbonScore >= 40
                    ? "Average"
                    : "Needs improvement"}
                <p className="mt-1 text-xs">
                  Indicative score based on reported emissions intensity; lower
                  intensity scores higher.
                </p>
              </div>
            </div>
          ) : (
            <EmptyChart />
          )}
        </Panel>
      </div>
    </AppShell>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  caption,
}: {
  icon: typeof Building2;
  label: string;
  value: string;
  caption: string;
}) {
  return (
    <Panel className="transition-transform hover:-translate-y-0.5">
      <div className="flex items-center gap-3">
        <span className="rounded-xl bg-secondary p-3 text-primary">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="font-display text-xl font-bold">{value}</p>
          <p className="truncate text-xs text-muted-foreground">{caption}</p>
        </div>
      </div>
    </Panel>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={0}
        step="any"
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function EmptyChart() {
  return (
    <div className="flex h-64 flex-col items-center justify-center text-center text-sm text-muted-foreground">
      <Factory className="mb-2 h-8 w-8 opacity-40" />
      <p>Log a facility report to see this insight.</p>
    </div>
  );
}
