/**
 * Local-only shop auth helpers (no server functions, no Supabase).
 * Kept at the original path so existing imports keep working.
 */
import {
  ADMIN_EMAIL as A,
  EMPLOYEE_EMAIL as E,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_RECOVERY_CODE,
  setAdminPassword,
  getRecoveryCode,
} from "@/lib/local-db";

export const ADMIN_EMAIL = A;
export const EMPLOYEE_EMAIL = E;
export const EMPLOYEE_PASSWORD = "employee123";
export { DEFAULT_ADMIN_PASSWORD, DEFAULT_RECOVERY_CODE };

// Idempotent no-op — kept so the auth screen mount flow is unchanged.
export async function ensureShopAccounts() {
  return { ok: true };
}

// Accepts the same call shape as before:  resetAdminPassword({ data: { ... } })
export async function resetAdminPassword(args: {
  data: { recoveryCode: string; newPassword: string };
}) {
  const { recoveryCode, newPassword } = args.data;
  if (typeof recoveryCode !== "string" || typeof newPassword !== "string") {
    throw new Error("Invalid input");
  }
  if (newPassword.length < 6) throw new Error("Password must be at least 6 characters");
  if (newPassword.length > 72) throw new Error("Password too long");

  const apiBase = (import.meta.env.VITE_API_URL) || "http://localhost:5000/api";
  const response = await fetch(`${apiBase}/auth/reset-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ recoveryCode, newPassword }),
  });

  const resJson = await response.json();
  if (!response.ok || !resJson.success) {
    throw new Error(resJson.message || "Failed to reset password");
  }

  return { ok: true };
}
