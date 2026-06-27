
import { Link, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { ArshiLogo } from "@/components/ArshiLogo";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard, ScanBarcode, Package, FileText, Settings as SettingsIcon, Receipt, LogOut, Menu, Sun, Moon, Clock,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

type NavItem = { to: string; label: string; icon: any; admin?: boolean; hideForAdmin?: boolean; isSub?: boolean };

const NAV: NavItem[] = [
  { to: "/billing", label: "Billing", icon: ScanBarcode, hideForAdmin: true },
  { to: "/bills", label: "Bills", icon: Receipt, hideForAdmin: true },
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, admin: true },
  { to: "/products", label: "Inventory", icon: Package, admin: true },
  { to: "/settings/session-items", label: "Session Items", icon: Clock, admin: true, isSub: true },
  { to: "/reports", label: "Reports", icon: FileText, admin: true },
  { to: "/settings", label: "Settings", icon: SettingsIcon, admin: true },
];

export function AppLayout({ children }: { children: ReactNode }) {
  const { role, fullName, signOut, user } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [now, setNow] = useState(new Date());
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem("theme") as "light" | "dark") || "light";
    }
    return "light";
  });

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("theme", theme);
  }, [theme]);

  const items = NAV.filter((i) => {
    if (i.admin && role !== "admin") return false;
    if (i.hideForAdmin && role === "admin") return false;
    return true;
  });

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar */}
      <aside className={`${open ? "fixed inset-y-0 left-0 z-40" : "hidden"} md:relative md:flex md:flex-col w-64 surface-jet border-r border-sidebar-border`}>
        <div className="p-5 border-b border-sidebar-border flex items-center gap-3">
          <div className="rounded-full p-1 surface-gold"><ArshiLogo size={32} /></div>
          <div>
            <div className="font-display text-lg text-cream">Arshi Naturals</div>
            <div className="text-[10px] uppercase tracking-widest text-gold">Counter POS</div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {items.map((it) => {
            const active = it.to === "/settings" ? pathname === "/settings" : pathname.startsWith(it.to);
            return (
              <Link key={it.to} to={it.to} onClick={() => setOpen(false)}
                className={`flex items-center gap-3 py-2.5 rounded-lg transition text-sm font-medium ${
                  it.isSub ? "pl-9 pr-3 text-cream/70" : "px-3"
                } ${
                  active
                    ? "surface-gold text-jet shadow-gold-glow"
                    : "text-cream/80 hover:bg-sidebar-accent hover:text-cream"
                }`}>
                <it.icon className="h-4 w-4" />{it.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-sidebar-border text-xs text-cream/70">
          <div className="font-semibold text-cream">{fullName || user?.email}</div>
          <div className="uppercase tracking-wider text-gold mt-0.5">{role}</div>
          <Button onClick={signOut} variant="ghost" size="sm" className="mt-3 w-full justify-start text-cream/80 hover:text-cream hover:bg-sidebar-accent">
            <LogOut className="h-4 w-4 mr-2" /> Sign out
          </Button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print h-14 border-b bg-card flex items-center justify-between px-4 gap-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen((v) => !v)}><Menu className="h-5 w-5" /></Button>
            <div className="font-display text-lg hidden sm:block">{capitalize(pathname.replace(/^\/+/, "") || "Billing")}</div>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full h-9 w-9"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              aria-label="Toggle theme"
            >
              {theme === "light" ? <Moon className="h-5 w-5 text-gold-dark" /> : <Sun className="h-5 w-5 text-gold" />}
            </Button>
            <div className="hidden sm:flex flex-col items-end leading-tight">
              <div className="font-medium">{now.toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" })}</div>
              <div className="text-xs text-muted-foreground">{now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</div>
            </div>
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-leaf/10 text-leaf text-xs font-medium">
              <span className="h-2 w-2 rounded-full bg-leaf inline-block animate-pulse" /> Synced
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-auto relative">
          <EdgeOrnaments />
          <div className="relative z-10">{children}</div>
        </main>
      </div>
    </div>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ");
}

function LeafVine({ className = "", flip = false }: { className?: string; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 160 160"
      className={className}
      style={{ transform: flip ? "scaleX(-1)" : undefined }}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
    >
      <path d="M4 156 C 30 130, 50 110, 70 80 C 88 52, 110 30, 156 6" />
      <path d="M40 116 C 56 110, 68 100, 72 82" />
      <path d="M68 84 C 84 78, 96 70, 100 54" opacity="0.85" />
      <path d="M96 56 C 112 50, 124 42, 130 28" opacity="0.7" />
      {/* leaves */}
      <path d="M44 112 q -10 -2 -14 -12 q 10 -2 18 6 z" fill="currentColor" opacity="0.55" />
      <path d="M72 82 q -10 -4 -12 -16 q 12 0 18 10 z" fill="currentColor" opacity="0.55" />
      <path d="M100 54 q -10 -4 -12 -16 q 12 0 18 10 z" fill="currentColor" opacity="0.55" />
      <path d="M130 28 q -10 -4 -12 -16 q 12 0 18 10 z" fill="currentColor" opacity="0.5" />
      <circle cx="22" cy="138" r="1.6" fill="currentColor" />
      <circle cx="148" cy="14" r="1.6" fill="currentColor" />
    </svg>
  );
}

function EdgeOrnaments() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* warm cream wash */}
      <div
        className="absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "radial-gradient(circle at 0% 0%, color-mix(in oklab, var(--gold) 10%, transparent) 0, transparent 32%), radial-gradient(circle at 100% 100%, color-mix(in oklab, var(--leaf) 9%, transparent) 0, transparent 36%)",
        }}
      />
      {/* hairline gold frame */}
      <div className="absolute inset-3 rounded-2xl border border-gold opacity-40" />
      {/* corner vines */}
      <LeafVine className="absolute top-2 left-2 h-28 w-28 text-gold opacity-55" />
      <LeafVine className="absolute top-2 right-2 h-28 w-28 text-gold opacity-55" flip />
      <LeafVine
        className="absolute bottom-2 left-2 h-28 w-28 text-leaf opacity-45"
        flip
      />
      <LeafVine className="absolute bottom-2 right-2 h-28 w-28 text-leaf opacity-45" />
    </div>
  );
}
