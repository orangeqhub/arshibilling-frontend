import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { db as supabase } from "@/lib/local-db";
import { useAuth } from "@/hooks/useAuth";
import { ArshiLogo } from "@/components/ArshiLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Loader2, Eye, EyeOff, ShieldCheck, ShoppingBag, Leaf, Droplet, Sparkles } from "lucide-react";
import { ensureShopAccounts, resetAdminPassword, ADMIN_EMAIL, EMPLOYEE_EMAIL, EMPLOYEE_PASSWORD } from "@/lib/shop-auth.functions";

export const Route = createFileRoute("/auth")({
  validateSearch: (s) => z.object({ redirect: z.string().optional() }).parse(s),
  component: AuthPage,
});

type Tab = "admin" | "employee";

function AuthPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: "/auth" });
  const { user, role, loading } = useAuth();
  const [tab, setTab] = useState<Tab>("admin");
  const [adminEmail, setAdminEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState<null | Tab>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPw, setNewPw] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullNameState, setFullNameState] = useState("");

  // Provision the two shop accounts (admin + employee) idempotently on mount.
  useEffect(() => {
    ensureShopAccounts().then(() => setReady(true)).catch(() => setReady(true));
  }, []);

  useEffect(() => {
    if (loading || !user) return;
    if (!role) return; // wait until role row loads to route correctly
    const dest = search.redirect ?? (role === "admin" ? "/dashboard" : "/billing");
    navigate({ to: dest, replace: true });
  }, [user, role, loading, navigate, search.redirect]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy("admin");
    try {
      if (isSignUp) {
        if (!fullNameState.trim()) {
          setError("Name is required");
          return;
        }
        const { error } = await supabase.auth.signUp({
          email: adminEmail,
          password,
          options: { data: { name: fullNameState } }
        });
        if (error) {
          setError(error?.message || "Failed to register account.");
          return;
        }
        toast.success("Account created successfully!");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: adminEmail, password });
        if (error) {
          setError("Incorrect email or password. Please try again.");
          return;
        }
        toast.success("Welcome back");
      }
    } finally { setBusy(null); }
  };

  const employeeLogin = async () => {
    setError(null);
    setBusy("employee");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: EMPLOYEE_EMAIL, password: EMPLOYEE_PASSWORD });
      if (error) {
        setError("Counter is not ready yet. Please retry in a moment.");
        return;
      }
      toast.success("Counter ready");
    } finally { setBusy(null); }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetMsg(null);
    setResetBusy(true);
    try {
      await resetAdminPassword({ data: { recoveryCode, newPassword: newPw } });
      setResetMsg({ type: "ok", text: "Admin password updated. You can sign in now." });
      setPassword(newPw);
      setRecoveryCode("");
      setNewPw("");
      setTimeout(() => { setShowReset(false); setResetMsg(null); }, 2200);
    } catch (err: any) {
      setResetMsg({ type: "err", text: err?.message || "Could not reset password." });
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full relative overflow-hidden flex items-center justify-center px-4 py-10"
      style={{ background: "radial-gradient(ellipse at 50% 0%, #FFF8E8 0%, #F6EDD8 45%, #ECDFC0 100%)" }}>

      {/* Ambient leaf pattern */}
      <div className="absolute inset-0 leaf-pattern opacity-80 pointer-events-none" />

      {/* Decorative warm orbs */}
      <div className="absolute top-[-10%] left-[-10%] w-[420px] h-[420px] rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle, rgba(215,184,115,0.35) 0%, transparent 65%)" }} />
      <div className="absolute bottom-[-15%] right-[-10%] w-[520px] h-[520px] rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle, rgba(33,77,47,0.18) 0%, transparent 65%)" }} />

      {/* Floating product icons */}
      <Leaf className="absolute top-[18%] left-[8%] w-7 h-7 text-[#214D2F]/70 arshi-float pointer-events-none" style={{ animationDelay: "0s" }} />
      <Droplet className="absolute top-[28%] right-[10%] w-6 h-6 text-[#B8963E] arshi-float pointer-events-none" style={{ animationDelay: "1.5s" }} />
      <Sparkles className="absolute bottom-[22%] left-[12%] w-6 h-6 text-[#B8963E] arshi-float pointer-events-none" style={{ animationDelay: "2.5s" }} />
      <Leaf className="absolute bottom-[15%] right-[14%] w-7 h-7 text-[#214D2F]/70 arshi-float pointer-events-none" style={{ animationDelay: "3.5s" }} />

      {/* Page-edge leaf vines + hairline frame */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute inset-3 sm:inset-4 rounded-2xl"
          style={{ border: "1px solid rgba(184,150,62,0.45)", boxShadow: "inset 0 0 40px -10px rgba(184,150,62,0.18)" }} />
        <EdgeVine className="absolute top-2 left-2 w-36 h-36 sm:w-48 sm:h-48 text-[#B8963E]" />
        <EdgeVine className="absolute top-2 right-2 w-36 h-36 sm:w-48 sm:h-48 text-[#B8963E]" flip />
        <EdgeVine className="absolute bottom-2 left-2 w-36 h-36 sm:w-48 sm:h-48 text-[#214D2F]/80" flip vflip />
        <EdgeVine className="absolute bottom-2 right-2 w-36 h-36 sm:w-48 sm:h-48 text-[#214D2F]/80" vflip />
      </div>

      <div className="relative z-10 w-full max-w-xl arshi-fade-up">
        <LeafCorner className="absolute -top-6 -left-6 w-20 h-20 text-[#B8963E] rotate-0" />
        <LeafCorner className="absolute -top-6 -right-6 w-20 h-20 text-[#B8963E] rotate-90" />
        <LeafCorner className="absolute -bottom-6 -right-6 w-20 h-20 text-[#B8963E] rotate-180" />
        <LeafCorner className="absolute -bottom-6 -left-6 w-20 h-20 text-[#B8963E] -rotate-90" />

        <div className="absolute -inset-px rounded-[28px] pointer-events-none"
          style={{ background: "linear-gradient(135deg, rgba(184,150,62,0.7), rgba(184,150,62,0.1) 40%, rgba(184,150,62,0.7))", padding: 1 }}>
          <div className="w-full h-full rounded-[28px]" />
        </div>

        <div className="relative rounded-[28px] p-8 sm:p-10"
          style={{
            background: "linear-gradient(180deg, rgba(255,253,247,0.95) 0%, rgba(252,245,228,0.95) 100%)",
            backdropFilter: "blur(14px)",
            border: "1px solid rgba(184,150,62,0.3)",
            boxShadow: "0 30px 80px -30px rgba(95,70,20,0.25), inset 0 1px 0 rgba(255,255,255,0.7)",
          }}>

          <div className="flex flex-col items-center text-center">
            <div className="relative arshi-glow rounded-full p-2 mb-5"
              style={{ background: "radial-gradient(circle, rgba(215,184,115,0.35) 0%, transparent 70%)" }}>
              <div className="rounded-full p-1 bg-white" style={{ border: "1px solid rgba(184,150,62,0.45)" }}>
                <ArshiLogo size={148} className="rounded-full" />
              </div>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl arshi-shimmer-text">Welcome to Arshi Naturals</h1>
            <p className="mt-2 text-[11px] sm:text-xs uppercase tracking-[0.32em] text-[#7A5A32]">
              Pure Taste • Traditional Goodness • Naturally Made
            </p>
            <div className="mt-4 flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-[#7A5A32]/70">
              <span className="h-px w-8 bg-[#B8963E]/60" />
              Billing Counter
              <span className="h-px w-8 bg-[#B8963E]/60" />
            </div>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-3">
            <RoleTab active={tab === "admin"} onClick={() => { setTab("admin"); setError(null); }}
              icon={<ShieldCheck className="w-5 h-5" />} label="Portal Access"
              caption="Sign in or register your account." />
            <RoleTab active={tab === "employee"} onClick={() => { setTab("employee"); setError(null); }}
              icon={<ShoppingBag className="w-5 h-5" />} label="Employee Billing"
              caption="Quick billing, receipt printing & today's sales." />
          </div>

          <div className="mt-6 min-h-[180px]">
            {tab === "admin" ? (
              <form onSubmit={handleAuthSubmit} className="space-y-4 arshi-fade-up" key="admin">
                {isSignUp && (
                  <div>
                    <label htmlFor="full-name" className="block text-[11px] uppercase tracking-[0.25em] text-[#7A5A32] mb-2">
                      Full Name
                    </label>
                    <Input id="full-name" type="text"
                      value={fullNameState} onChange={(e) => setFullNameState(e.target.value)}
                      placeholder="Enter your name" autoFocus required
                      className="h-12 bg-white text-[#050403] placeholder:text-[#7A5A32]/40 border-[#B8963E]/50 focus-visible:ring-[#B8963E] focus-visible:border-[#B8963E]" />
                  </div>
                )}

                <div>
                  <label htmlFor="admin-email" className="block text-[11px] uppercase tracking-[0.25em] text-[#7A5A32] mb-2">
                    Email Address
                  </label>
                  <Input id="admin-email" type="email"
                    value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="Enter email address" autoFocus={!isSignUp} required
                    className="h-12 bg-white text-[#050403] placeholder:text-[#7A5A32]/40 border-[#B8963E]/50 focus-visible:ring-[#B8963E] focus-visible:border-[#B8963E]" />
                </div>

                <div>
                  <label htmlFor="admin-pw" className="block text-[11px] uppercase tracking-[0.25em] text-[#7A5A32] mb-2">
                    Password
                  </label>
                  <div className="relative">
                    <Input id="admin-pw" type={showPw ? "text" : "password"}
                      value={password} onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password" required
                      autoComplete={isSignUp ? "new-password" : "current-password"}
                      className="h-12 pr-12 bg-white text-[#050403] placeholder:text-[#7A5A32]/40 border-[#B8963E]/50 focus-visible:ring-[#B8963E] focus-visible:border-[#B8963E]" />
                    <button type="button" onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B8963E] hover:text-[#7A5A32] transition">
                      {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="rounded-md border border-red-500/40 bg-red-50 px-3 py-2 text-sm text-red-700 arshi-fade-up">
                    {error}
                  </div>
                )}

                <Button type="submit" disabled={busy === "admin" || !ready}
                  className="w-full h-12 text-base font-semibold tracking-wide text-[#0a0907] border-0"
                  style={{ background: "linear-gradient(135deg, #D7B873 0%, #B8963E 100%)", boxShadow: "0 10px 30px -10px rgba(184,150,62,0.55)" }}>
                  {busy === "admin" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {isSignUp ? "Create Account & Login" : "Sign In"}
                </Button>

                <div className="text-center mt-3">
                  <button type="button" onClick={() => { setIsSignUp(!isSignUp); setError(null); }}
                    className="text-xs text-[#7A5A32] hover:text-[#B8963E] underline-offset-4 hover:underline transition">
                    {isSignUp ? "Already have an account? Sign In" : "Don't have an account? Register"}
                  </button>
                </div>

                {!isSignUp && (
                  <div className="text-center mt-2">
                    <button type="button"
                      onClick={() => { setShowReset((v) => !v); setResetMsg(null); }}
                      className="text-xs text-[#7A5A32]/70 hover:text-[#B8963E] underline-offset-4 hover:underline transition">
                      {showReset ? "Cancel password reset" : "Forgot admin password?"}
                    </button>
                  </div>
                )}

                {showReset && (
                  <div className="rounded-xl p-4 arshi-fade-up space-y-3"
                    style={{ background: "rgba(255,253,247,0.7)", border: "1px solid rgba(184,150,62,0.35)" }}>
                    <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A5A32]">Recovery</p>
                    <Input value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)}
                      placeholder="Recovery code" autoComplete="off"
                      className="h-10 bg-white text-[#050403] placeholder:text-[#7A5A32]/40 border-[#B8963E]/40" />
                    <Input value={newPw} onChange={(e) => setNewPw(e.target.value)}
                      type="text" placeholder="New admin password (min 6 chars)" autoComplete="new-password"
                      className="h-10 bg-white text-[#050403] placeholder:text-[#7A5A32]/40 border-[#B8963E]/40" />
                    {resetMsg && (
                      <div className={`rounded-md px-3 py-2 text-xs ${resetMsg.type === "ok"
                        ? "border border-emerald-500/40 bg-emerald-50 text-emerald-800"
                        : "border border-red-500/40 bg-red-50 text-red-700"}`}>
                        {resetMsg.text}
                      </div>
                    )}
                    <Button type="button" onClick={handleReset}
                      disabled={resetBusy || !recoveryCode || newPw.length < 6}
                      className="w-full h-10 text-sm font-semibold text-[#0a0907] border-0"
                      style={{ background: "linear-gradient(135deg, #D7B873 0%, #B8963E 100%)" }}>
                      {resetBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Reset admin password
                    </Button>
                    <p className="text-[10px] text-[#7A5A32]/70 leading-relaxed">
                      Default recovery code: <span className="font-mono">arshi-recovery-2026</span> (override by setting the <span className="font-mono">ADMIN_RECOVERY_CODE</span> backend secret).
                    </p>
                  </div>
                )}
              </form>
            ) : (
              <div className="space-y-5 arshi-fade-up text-center" key="employee">
                <p className="text-[#3a2e18] text-sm leading-relaxed">
                  Open the counter to start billing customers. No password needed —
                  the cashier flow is locked to billing & today's sales only.
                </p>
                {error && (
                  <div className="rounded-md border border-red-500/40 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {error}
                  </div>
                )}
                <Button onClick={employeeLogin} disabled={busy === "employee" || !ready}
                  className="w-full h-12 text-base font-semibold tracking-wide text-[#0a0907] border-0"
                  style={{ background: "linear-gradient(135deg, #D7B873 0%, #B8963E 100%)", boxShadow: "0 10px 30px -10px rgba(184,150,62,0.55)" }}>
                  {busy === "employee" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Continue as Employee
                </Button>
              </div>
            )}
          </div>

          <p className="mt-6 text-center text-[10px] uppercase tracking-[0.28em] text-[#7A5A32]/60">
            © Arshi Naturals · Pickles • Powders • Pure Oils · Tiffin Center
          </p>
        </div>
      </div>
    </div>
  );
}

function RoleTab({ active, onClick, icon, label, caption }: {
  active: boolean; onClick: () => void; icon: React.ReactNode; label: string; caption: string;
}) {
  return (
    <button type="button" onClick={onClick}
      className={`group text-left rounded-2xl p-4 transition-all duration-300 ${active ? "scale-[1.01]" : "hover:scale-[1.01]"}`}
      style={{
        background: active
          ? "linear-gradient(160deg, rgba(215,184,115,0.35) 0%, rgba(184,150,62,0.18) 100%)"
          : "linear-gradient(160deg, rgba(255,253,247,0.85) 0%, rgba(246,237,216,0.55) 100%)",
        border: active ? "1px solid rgba(184,150,62,0.85)" : "1px solid rgba(184,150,62,0.25)",
        boxShadow: active
          ? "0 12px 40px -16px rgba(184,150,62,0.6), inset 0 1px 0 rgba(255,255,255,0.7)"
          : "inset 0 1px 0 rgba(255,255,255,0.7)",
      }}>
      <div className="flex items-center gap-2">
        <span className={`flex items-center justify-center w-9 h-9 rounded-full transition ${active ? "text-[#0a0907]" : "text-[#7A5A32]"}`}
          style={{ background: active ? "linear-gradient(135deg, #D7B873, #B8963E)" : "rgba(215,184,115,0.18)" }}>
          {icon}
        </span>
        <span className={`font-display text-lg ${active ? "text-[#1a1610]" : "text-[#3a2e18]"}`}>{label}</span>
      </div>
      <p className="mt-2 text-xs text-[#7A5A32]/80 leading-snug">{caption}</p>
    </button>
  );
}

function LeafCorner({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={`pointer-events-none drop-shadow-[0_0_12px_rgba(215,184,115,0.35)] ${className}`} aria-hidden>
      {/* Ornate vine + leaves corner ornament */}
      <path d="M2 2 C 18 6, 30 14, 38 30" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
      <path d="M2 2 C 10 18, 18 26, 30 32" stroke="currentColor" strokeWidth="0.8" strokeLinecap="round" opacity="0.55" />
      {/* leaf 1 */}
      <path d="M14 8 C 22 6, 28 10, 26 18 C 20 18, 14 14, 14 8 Z" fill="currentColor" opacity="0.55" />
      <path d="M14 8 C 18 12, 22 14, 26 18" stroke="#0a0907" strokeWidth="0.6" opacity="0.4" />
      {/* leaf 2 */}
      <path d="M30 22 C 38 22, 42 28, 38 34 C 32 32, 28 28, 30 22 Z" fill="currentColor" opacity="0.7" />
      <path d="M30 22 C 33 27, 36 30, 38 34" stroke="#0a0907" strokeWidth="0.6" opacity="0.4" />
      {/* small accent dots */}
      <circle cx="6" cy="14" r="1" fill="currentColor" opacity="0.7" />
      <circle cx="20" cy="28" r="1" fill="currentColor" opacity="0.5" />
      <circle cx="36" cy="10" r="0.8" fill="currentColor" opacity="0.6" />
    </svg>
  );
}

function EdgeVine({ className = "", flip = false, vflip = false }: { className?: string; flip?: boolean; vflip?: boolean }) {
  const sx = flip ? -1 : 1;
  const sy = vflip ? -1 : 1;
  return (
    <svg viewBox="0 0 160 160" fill="none" className={className} aria-hidden
      style={{ transform: `scale(${sx}, ${sy})` }}>
      <path d="M4 156 C 30 130, 50 110, 70 80 C 88 52, 110 30, 156 6"
        stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" opacity="0.85" />
      <path d="M40 116 C 56 110, 68 100, 72 82" stroke="currentColor" strokeWidth="0.8" opacity="0.55" />
      <path d="M68 84 C 84 78, 96 70, 100 54" stroke="currentColor" strokeWidth="0.8" opacity="0.5" />
      <path d="M96 56 C 112 50, 124 42, 130 28" stroke="currentColor" strokeWidth="0.7" opacity="0.4" />
      <path d="M44 112 q -10 -2 -14 -12 q 10 -2 18 6 z" fill="currentColor" opacity="0.55" />
      <path d="M72 82 q -10 -4 -12 -16 q 12 0 18 10 z" fill="currentColor" opacity="0.6" />
      <path d="M100 54 q -10 -4 -12 -16 q 12 0 18 10 z" fill="currentColor" opacity="0.55" />
      <path d="M130 28 q -10 -4 -12 -16 q 12 0 18 10 z" fill="currentColor" opacity="0.5" />
      <circle cx="22" cy="138" r="1.6" fill="currentColor" opacity="0.7" />
      <circle cx="148" cy="14" r="1.6" fill="currentColor" opacity="0.7" />
    </svg>
  );
}
