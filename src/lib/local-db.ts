/**
 * Database client shim that connects to the live Node.js + Express backend
 * instead of localStorage/mock data.
 */

export const ADMIN_EMAIL = "admin@arshinaturals.local";
export const EMPLOYEE_EMAIL = "employee@arshinaturals.local";
export const DEFAULT_ADMIN_PASSWORD = "admin123";
export const DEFAULT_RECOVERY_CODE = "arshi-recovery-2026";

export function setAdminPassword(p: string) {}
export function getRecoveryCode() { return DEFAULT_RECOVERY_CODE; }

const NS = "arshi.local.v1";
const isBrowser = typeof window !== "undefined" && typeof localStorage !== "undefined";

type Session = {
  access_token: string;
  user: { id: string; email: string };
  role: "admin" | "employee";
  fullName: string;
  expires_at: number;
};

type Listener = (event: string, session: any) => void;
const listeners = new Set<Listener>();

function getStoredSession(): Session | null {
  if (!isBrowser) return null;
  try {
    const raw = localStorage.getItem(`${NS}.session`);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function setStoredSession(s: Session | null) {
  if (!isBrowser) return;
  if (s) {
    localStorage.setItem(`${NS}.session`, JSON.stringify(s));
  } else {
    localStorage.removeItem(`${NS}.session`);
  }
}

function emit(event: string, session: Session | null) {
  listeners.forEach((l) => {
    try { l(event, session); } catch { /* noop */ }
  });
}

// ---------- query builder ----------
type Op =
  | { kind: "eq"; col: string; val: any }
  | { kind: "gte"; col: string; val: any }
  | { kind: "lte"; col: string; val: any };

class Query<T = any> implements PromiseLike<{ data: T; error: any; count?: number }> {
  private ops: Op[] = [];
  private mode: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private payload: any;
  private singleMode: "single" | "maybeSingle" | "many" = "many";
  private limitVal?: number;
  private orderVal?: { col: string; asc: boolean };

  constructor(private table: string) {}

  select(cols?: string, opts?: { count?: "exact"; head?: boolean }): Query<T> {
    if (this.mode === "insert" || this.mode === "update") {
      return this;
    }
    this.mode = "select";
    return this;
  }

  eq(col: string, val: any) { this.ops.push({ kind: "eq", col, val }); return this; }
  gte(col: string, val: any) { this.ops.push({ kind: "gte", col, val }); return this; }
  lte(col: string, val: any) { this.ops.push({ kind: "lte", col, val }); return this; }
  
  order(col: string, opts?: { ascending?: boolean }) {
    this.orderVal = { col, asc: opts?.ascending !== false };
    return this;
  }
  
  limit(n: number) { this.limitVal = n; return this; }
  single() { this.singleMode = "single"; return this; }
  maybeSingle() { this.singleMode = "maybeSingle"; return this; }

  insert(payload: any) { this.mode = "insert"; this.payload = payload; return this; }
  update(payload: any) { this.mode = "update"; this.payload = payload; return this; }
  delete() { this.mode = "delete"; return this; }
  upsert(payload: any) { this.mode = "upsert"; this.payload = payload; return this; }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: { data: T; error: any; count?: number }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve().then(() => this.run()).then(onfulfilled, onrejected);
  }

  private async run(): Promise<{ data: any; error: any; count?: number }> {
    try {
      const s = getStoredSession();
      const token = s?.access_token;
      const apiBase = (import.meta.env.VITE_API_URL) || "http://localhost:5000/api";

      const response = await fetch(`${apiBase}/query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify({
          table: this.table,
          action: this.mode,
          filters: this.ops,
          payload: this.payload,
          order: this.orderVal,
          limit: this.limitVal,
        }),
      });

      const resJson = await response.json();

      if (!response.ok || !resJson.success) {
        return { data: null, error: { message: resJson.message || "Request failed" } };
      }

      let data = resJson.data;

      // Handle single result requests
      if (this.singleMode !== "many" && Array.isArray(data)) {
        data = data[0] ?? null;
        if (this.singleMode === "single" && data === null) {
          return { data: null, error: { message: "No rows found" } };
        }
      }

      // Handle exact count mimicking if requested
      const count = Array.isArray(data) ? data.length : undefined;

      return { data, error: null, count };
    } catch (e: any) {
      return { data: null, error: { message: e?.message || "Network error occurred" } };
    }
  }
}

// ---------- auth ----------
export const localAuth = {
  async getSession() {
    return { data: { session: getStoredSession() }, error: null };
  },
  async getUser() {
    const s = getStoredSession();
    return { data: { user: s?.user ?? null }, error: s ? null : { message: "No session" } };
  },
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    try {
      const apiBase = (import.meta.env.VITE_API_URL) || "http://localhost:5000/api";
      const response = await fetch(`${apiBase}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const resJson = await response.json();

      if (!response.ok || !resJson.success) {
        return { data: null, error: { message: resJson.message || "Invalid credentials" } };
      }

      const s: Session = {
        access_token: resJson.token,
        user: { id: resJson.user.id, email: resJson.user.email },
        role: resJson.user.role,
        fullName: resJson.user.name,
        expires_at: Date.now() + 86400_000 * 7,
      };

      setStoredSession(s);
      emit("SIGNED_IN", s);

      return { data: { session: s, user: s.user }, error: null };
    } catch (err: any) {
      return { data: null, error: { message: err.message || "Auth server unreachable" } };
    }
  },
  async signUp({ email, password, options }: { email: string; password: string; options?: { data?: { name?: string } } }) {
    try {
      const apiBase = (import.meta.env.VITE_API_URL) || "http://localhost:5000/api";
      const name = options?.data?.name || "New Employee";

      const response = await fetch(`${apiBase}/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name, email, password }),
      });

      const resJson = await response.json();

      if (!response.ok || !resJson.success) {
        return { data: null, error: { message: resJson.message || "Failed to register" } };
      }

      const s: Session = {
        access_token: resJson.token,
        user: { id: resJson.user.id, email: resJson.user.email },
        role: resJson.user.role,
        fullName: resJson.user.name,
        expires_at: Date.now() + 86400_000 * 7,
      };

      setStoredSession(s);
      emit("SIGNED_IN", s);

      return { data: { session: s, user: s.user }, error: null };
    } catch (err: any) {
      return { data: null, error: { message: err.message || "Auth server unreachable" } };
    }
  },
  async signOut() {
    setStoredSession(null);
    emit("SIGNED_OUT", null);
    return { error: null };
  },
  async updateUser({ password }: { password?: string }) {
    if (!password) return { data: null, error: { message: "No password provided" } };
    if (password.length < 6) return { data: null, error: { message: "Password too short" } };
    
    try {
      const s = getStoredSession();
      const token = s?.access_token;
      const apiBase = (import.meta.env.VITE_API_URL) || "http://localhost:5000/api";

      const response = await fetch(`${apiBase}/auth/password`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify({ password }),
      });

      const resJson = await response.json();

      if (!response.ok || !resJson.success) {
        return { data: null, error: { message: resJson.message || "Failed to update password" } };
      }

      return { data: null, error: null };
    } catch (err: any) {
      return { data: null, error: { message: err.message || "Network error occurred" } };
    }
  },
  onAuthStateChange(cb: Listener) {
    listeners.add(cb);
    setTimeout(() => cb("INITIAL_SESSION", getStoredSession()), 0);
    return {
      data: {
        subscription: {
          unsubscribe: () => listeners.delete(cb),
        },
      },
    };
  },
};

// ---------- exported db client ----------
export const db = {
  from<T = any>(table: string) {
    return new Query<T>(table);
  },
  auth: localAuth,
};
