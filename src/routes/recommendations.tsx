import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Bus,
  Car,
  Bike,
  Lightbulb,
  Salad,
  Flame,
  AlertTriangle,
  Factory,
  Gauge,
  Truck,
  Zap,
} from "lucide-react";
import { AppShell, Panel } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { stats, useRecords, useUser } from "@/lib/carbon";
import { auth } from "@/lib/firebase";
import { watchFacilityReports, type FacilityReport } from "@/lib/cloud-data";
import { seo } from "@/lib/seo";
import { toast } from "sonner";

export const Route = createFileRoute("/recommendations")({
  head: () =>
    seo(
      "Recommendations",
      "Personalized tips to reduce your carbon footprint.",
    ),
  component: Recs,
});

const tips = [
  {
    cat: "Transport",
    icon: Bus,
    t: "Use Public Transport",
    d: "Switch to buses, trains or metro for longer distances.",
    lvl: "Easy",
    save: "-2.5",
  },
  {
    cat: "Transport",
    icon: Car,
    t: "Carpool or Share Rides",
    d: "Share your ride with colleagues or friends.",
    lvl: "Medium",
    save: "-1.8",
  },
  {
    cat: "Transport",
    icon: Bike,
    t: "Walk or Cycle for Short Distances",
    d: "Use walking or cycling for trips under 5 km.",
    lvl: "Easy",
    save: "-1.2",
  },
  {
    cat: "Energy",
    icon: Lightbulb,
    t: "Switch to LED & Unplug Devices",
    d: "Cut standby power and use efficient lighting.",
    lvl: "Easy",
    save: "-0.8",
  },
  {
    cat: "LPG",
    icon: Flame,
    t: "Cook Efficiently",
    d: "Use pressure cookers and lids to save LPG.",
    lvl: "Easy",
    save: "-0.4",
  },
  {
    cat: "Food",
    icon: Salad,
    t: "Eat More Plant-Based Meals",
    d: "Replace a few meat meals per week.",
    lvl: "Medium",
    save: "-0.9",
  },
];

function Recs() {
  const s = stats(useRecords());
  const user = useUser();
  const [facilityReports, setFacilityReports] = useState<FacilityReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const sorted = [...tips].sort(
    (a, b) =>
      (a.cat === s.top?.name ? -1 : 0) - (b.cat === s.top?.name ? -1 : 0),
  );
  const industrySummary = useMemo(() => {
    const emissions = facilityReports.reduce(
      (total, report) => total + report.emissionsKg,
      0,
    );
    const production = facilityReports.reduce(
      (total, report) => total + report.productionTonnes,
      0,
    );
    const electricity = facilityReports.reduce(
      (total, report) => total + report.electricityKwh,
      0,
    );
    const highestIntensity = [...facilityReports]
      .filter((report) => report.productionTonnes > 0)
      .sort((a, b) => b.intensity - a.intensity)[0];
    const highestElectricity = [...facilityReports].sort(
      (a, b) => b.electricityKwh - a.electricityKwh,
    )[0];

    return {
      emissions,
      production,
      electricity,
      intensity: production > 0 ? emissions / production : null,
      highestIntensity,
      highestElectricity:
        highestElectricity && highestElectricity.electricityKwh > 0
          ? highestElectricity
          : undefined,
    };
  }, [facilityReports]);
  const industryTips = [
    {
      title: industrySummary.highestIntensity
        ? `Review ${industrySummary.highestIntensity.facilityName}'s emissions intensity`
        : "Record production output for every reporting period",
      description: industrySummary.highestIntensity
        ? `${industrySummary.highestIntensity.facilityName} reported ${industrySummary.highestIntensity.intensity.toFixed(1)} kg CO₂e per tonne for ${industrySummary.highestIntensity.period}. Check its highest-emitting processes and compare the next reporting period.`
        : "Production volume makes it possible to compare facilities fairly. Include tonnes produced with each report to track kg CO₂e per tonne.",
      priority: "Operations",
      icon: Gauge,
    },
    {
      title: industrySummary.highestElectricity
        ? `Investigate electricity use at ${industrySummary.highestElectricity.facilityName}`
        : "Find electricity hotspots",
      description: industrySummary.highestElectricity
        ? `This facility reported ${industrySummary.highestElectricity.electricityKwh.toLocaleString()} kWh. Compare meter readings by shift and inspect motors, compressed air, and equipment left running when idle.`
        : "Sub-meter energy-intensive equipment and compare usage across shifts to find avoidable idle loads.",
      priority: "Energy",
      icon: Zap,
    },
    {
      title: "Improve process and heat efficiency",
      description:
        "Review boiler, furnace, and steam-system performance. Check insulation, maintenance, operating temperatures, and opportunities to recover waste heat.",
      priority: "Process",
      icon: Factory,
    },
    {
      title: "Reduce material and freight waste",
      description:
        "Track scrap and rework alongside production. Improve material yield and consolidate deliveries or optimize loads to reduce avoidable freight emissions.",
      priority: "Supply chain",
      icon: Truck,
    },
  ];

  useEffect(() => {
    if (user.accountType !== "industry") {
      setReportsLoading(false);
      return;
    }
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setReportsLoading(false);
      return;
    }
    setReportsLoading(true);
    return watchFacilityReports(
      uid,
      (reports) => {
        setFacilityReports(reports);
        setReportsLoading(false);
      },
      (error) => {
        setReportsLoading(false);
        toast.error(
          `Unable to load industry recommendations: ${error.message}`,
        );
      },
    );
  }, [user.accountType]);

  return (
    <AppShell
      title={
        user.accountType === "industry"
          ? "Industry Recommendations"
          : "Personalized Recommendations"
      }
      subtitle={
        user.accountType === "industry"
          ? "Operational actions to reduce facility emissions and improve production efficiency."
          : "Based on your data, here are some suggestions to reduce your footprint."
      }
      artwork="recommendations"
    >
      {user.accountType === "industry" ? (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-3">
            <Panel>
              <p className="text-sm text-muted-foreground">
                Reported emissions
              </p>
              <p className="mt-1 font-display text-2xl font-bold">
                {industrySummary.emissions.toFixed(1)} kg CO₂e
              </p>
              <p className="text-xs text-muted-foreground">
                {facilityReports.length} facility report
                {facilityReports.length === 1 ? "" : "s"}
              </p>
            </Panel>
            <Panel>
              <p className="text-sm text-muted-foreground">
                Emissions intensity
              </p>
              <p className="mt-1 font-display text-2xl font-bold">
                {industrySummary.intensity === null
                  ? "—"
                  : `${industrySummary.intensity.toFixed(1)} kg/t`}
              </p>
              <p className="text-xs text-muted-foreground">
                {industrySummary.production.toLocaleString()} tonnes reported
              </p>
            </Panel>
            <Panel>
              <p className="text-sm text-muted-foreground">
                Electricity reported
              </p>
              <p className="mt-1 font-display text-2xl font-bold">
                {industrySummary.electricity.toLocaleString()} kWh
              </p>
              <p className="text-xs text-muted-foreground">
                Across submitted facility reports
              </p>
            </Panel>
          </div>
          {reportsLoading && (
            <p className="mb-4 text-sm text-muted-foreground">
              Loading facility data…
            </p>
          )}
          <div className="space-y-3">
            {industryTips.map((tip) => (
              <Panel key={tip.title} className="flex items-center gap-4">
                <div className="rounded-lg bg-secondary p-3">
                  <tip.icon className="h-6 w-6 text-primary" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold">{tip.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {tip.description}
                  </p>
                  <div className="mt-2">
                    <Badge variant="secondary">{tip.priority}</Badge>
                  </div>
                </div>
              </Panel>
            ))}
          </div>
        </>
      ) : (
        <>
          <Panel className="mb-4 flex items-center gap-4 bg-accent">
            <AlertTriangle className="h-8 w-8 text-chart-3" />
            <div>
              <p className="text-sm text-muted-foreground">
                Highest Emission Category
              </p>
              <p className="font-semibold">
                {s.top?.name} ({s.top?.pct}%)
              </p>
            </div>
          </Panel>
          <div className="space-y-3">
            {sorted.map((t) => (
              <Panel key={t.t} className="flex items-center gap-4">
                <div className="rounded-lg bg-secondary p-3">
                  <t.icon className="h-6 w-6 text-primary" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold">{t.t}</p>
                  <p className="text-sm text-muted-foreground">{t.d}</p>
                  <div className="mt-2 flex gap-2">
                    <Badge variant="secondary">{t.lvl}</Badge>
                    <span className="text-xs text-primary">
                      {t.save} kg CO₂e/day
                    </span>
                  </div>
                </div>
              </Panel>
            ))}
          </div>
        </>
      )}
    </AppShell>
  );
}
