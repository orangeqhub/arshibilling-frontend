import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { localAuth } from "@/lib/local-db";

type Role = "admin" | "employee" | null;
type LocalUser = { id: string; email: string } | null;

interface AuthCtx {
  user: LocalUser;
  session: any | null;
  role: Role;
  fullName: string;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<LocalUser>(null);
  const [session, setSession] = useState<any | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [fullName, setFullName] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const applySession = (s: any | null) => {
    setSession(s);
    setUser(s?.user ?? null);
    setRole((s?.role as Role) ?? null);
    setFullName(s?.fullName ?? "");
  };

  useEffect(() => {
    const { data: sub } = localAuth.onAuthStateChange((_e, s) => {
      applySession(s);
      setLoading(false);
    });
    localAuth.getSession().then(({ data }) => {
      applySession(data.session);
      setLoading(false);
    });
    return () => { sub.subscription.unsubscribe(); };
  }, []);

  const signOut = async () => {
    await localAuth.signOut();
    applySession(null);
  };

  const refreshRole = async () => {
    const { data } = await localAuth.getSession();
    applySession(data.session);
  };

  return (
    <Ctx.Provider value={{ user, session, role, fullName, loading, signOut, refreshRole }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be inside AuthProvider");
  return ctx;
}
