import { Link, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  LayoutDashboard,
  Calculator,
  History,
  BarChart3,
  Lightbulb,
  Target,
  Trophy,
  FileText,
  User,
  LogOut,
  Leaf,
  Menu,
  Factory,
  Sparkles,
  Sun,
  Moon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { signOut } from "firebase/auth";
import { toast } from "sonner";
import { auth } from "@/lib/firebase";
import { RequireAuth } from "@/components/RequireAuth";
import { useUser, type AccountType } from "@/lib/carbon";

const nav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/calculator", label: "Calculator", icon: Calculator },
  { to: "/history", label: "History", icon: History },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/recommendations", label: "Recommendations", icon: Lightbulb },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/achievements", label: "Achievements", icon: Trophy },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/industry", label: "Industry", icon: Factory },
  { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { to: "/assistant", label: "AI Assistant", icon: Sparkles },
  { to: "/profile", label: "Profile", icon: User },
] as const;

type SectionArtwork =
  | "dashboard"
  | "calculator"
  | "history"
  | "analytics"
  | "recommendations"
  | "goals"
  | "achievements"
  | "reports"
  | "profile"
  | "industry"
  | "leaderboard"
  | "assistant";

export function Logo({ light }: { light?: boolean }) {
  return (
    <span
      className={`flex items-center gap-2 font-display text-lg font-bold ${light ? "text-sidebar-foreground" : "text-foreground"}`}
    >
      <Leaf className="h-6 w-6 text-primary" /> CarbonTracker
    </span>
  );
}

export function AppShell({
  title,
  subtitle,
  artwork,
  children,
  requiredAccountType,
}: {
  title: string;
  subtitle?: string;
  artwork: SectionArtwork;
  children: ReactNode;
  requiredAccountType?: AccountType;
}) {
  return (
    <RequireAuth {...(requiredAccountType ? { requiredAccountType } : {})}>
      <AppShellContent title={title} subtitle={subtitle} artwork={artwork}>
        {children}
      </AppShellContent>
    </RequireAuth>
  );
}

function AppShellContent({
  title,
  subtitle,
  artwork,
  children,
}: {
  title: string;
  subtitle: string | undefined;
  artwork: SectionArtwork;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const user = useUser();
  const visibleNav = nav.filter(
    (item) => item.to !== "/industry" || user.accountType === "industry",
  );
  const logout = async () => {
    try {
      await signOut(auth);
      await navigate({
        to: user.accountType === "industry" ? "/industry-login" : "/login",
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Unable to log out: ${error.message}`
          : "Unable to log out.",
      );
    }
  };
  return (
    <div className="flex min-h-screen bg-muted/40">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-sidebar p-4 transition-transform md:static md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="mb-8 px-2">
          <Logo light />
        </div>
        <nav className="space-y-1">
          {visibleNav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent"
              activeProps={{
                className:
                  "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary",
              }}
            >
              <n.icon className="h-4 w-4" /> {n.label}
            </Link>
          ))}
          <button
            onClick={() => void logout()}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </nav>
      </aside>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-foreground/40 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <header className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#062d1f] via-[#064c3d] to-[#08755d] text-white shadow-soft">
          <div className="relative z-10 flex items-start gap-3 p-5 pr-16 sm:absolute sm:inset-y-0 sm:left-0 sm:w-[62%] sm:items-center sm:p-8 sm:pr-20">
            <button
              className="shrink-0 rounded-lg border border-white/20 bg-white/10 p-2 text-white transition-colors hover:bg-white/20 md:hidden"
              onClick={() => setOpen(true)}
              aria-label="Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-emerald-100/75">
                Carbon footprint tracker
              </p>
              <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-sm text-emerald-50/80">{subtitle}</p>
              )}
            </div>
          </div>
          <ThemeToggle className="absolute right-4 top-4 z-20 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white" />
          <div className="relative ml-auto aspect-video w-full overflow-hidden sm:h-56 sm:w-[44%] sm:aspect-auto">
            <img
              src={`/images/section-art/${artwork}.svg`}
              alt=""
              className="h-full w-full object-cover object-[72%_center]"
              loading="eager"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#062d1f] via-[#062d1f]/35 to-transparent"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#062d1f]/30 to-transparent sm:hidden"
            />
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}

function ThemeToggle({ className = "" }: { className?: string }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("carbontracker.theme") === "dark";
    setDark(saved);
    document.documentElement.classList.toggle("dark", saved);
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    localStorage.setItem("carbontracker.theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  };

  return (
    <button
      type="button"
      className={`rounded-full border bg-card p-2 text-muted-foreground transition-colors hover:text-foreground ${className}`}
      aria-label={`Switch to ${dark ? "light" : "dark"} theme`}
      title={`Switch to ${dark ? "light" : "dark"} theme`}
      onClick={toggle}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export function Panel({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border bg-card p-5 shadow-soft ${className}`}
    >
      {title && <h2 className="mb-4 font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
];
