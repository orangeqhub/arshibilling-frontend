import { createFileRoute, Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db as supabase } from "@/lib/local-db";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/settings")({ component: SettingsPage });

function SettingsPage() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [store, setStore] = useState<any>({ store_name: "", tagline: "", phone: "", address: "", gst_number: "", gst_enabled: false, upi_id: "", receipt_size: "80mm" });
  const [pwd, setPwd] = useState("");

  const { data } = useQuery({
    queryKey: ["settings","store"],
    queryFn: async () => (await supabase.from("settings").select("value").eq("key","store").maybeSingle()).data,
  });
  useEffect(() => { if (data?.value) setStore(data.value); }, [data]);

  const { data: users = [] } = useQuery({
    queryKey: ["users"],
    queryFn: async () => (await supabase.from("user_roles").select("*").order("created_at")).data ?? [],
  });

  if (role && role !== "admin") return <Navigate to="/billing" />;

  if (pathname !== "/settings") {
    return <Outlet />;
  }

  const save = async () => {
    const { error } = await supabase.from("settings").upsert({ key: "store", value: store, updated_at: new Date().toISOString() });
    if (error) return toast.error(error.message);
    toast.success("Settings saved");
    qc.invalidateQueries({ queryKey: ["settings"] });
  };
  const updatePwd = async () => {
    if (pwd.length < 6) return toast.error("Min 6 characters");
    const { error } = await supabase.auth.updateUser({ password: pwd });
    if (error) return toast.error(error.message);
    toast.success("Password updated");
    setPwd("");
  };
  const toggleRole = async (row: any, newRole: "admin"|"employee") => {
    if (newRole === row.role) return;
    const { error } = await supabase.from("user_roles").update({ role: newRole }).eq("id", row.id);
    if (error) return toast.error(error.message);
    toast.success("Role updated");
    qc.invalidateQueries({ queryKey: ["users"] });
  };

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <h1 className="font-display text-3xl">Settings</h1>

      <Card className="p-5 space-y-4">
        <h2 className="font-display text-xl">Store</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Store Name"><Input value={store.store_name ?? ""} onChange={(e) => setStore({ ...store, store_name: e.target.value })} /></Field>
          <Field label="Tagline"><Input value={store.tagline ?? ""} onChange={(e) => setStore({ ...store, tagline: e.target.value })} /></Field>
          <Field label="Phone"><Input value={store.phone ?? ""} onChange={(e) => setStore({ ...store, phone: e.target.value })} /></Field>
          <Field label="UPI ID"><Input value={store.upi_id ?? ""} onChange={(e) => setStore({ ...store, upi_id: e.target.value })} /></Field>
          <Field label="Address" full><Input value={store.address ?? ""} onChange={(e) => setStore({ ...store, address: e.target.value })} /></Field>
          <Field label="GST Number"><Input value={store.gst_number ?? ""} onChange={(e) => setStore({ ...store, gst_number: e.target.value })} /></Field>
          <Field label="GST Enabled">
            <div className="flex items-center gap-2 h-9"><Switch checked={!!store.gst_enabled} onCheckedChange={(v) => setStore({ ...store, gst_enabled: v })} /><span className="text-sm">{store.gst_enabled ? "On" : "Off"}</span></div>
          </Field>
          <Field label="Receipt Size">
            <Select value={store.receipt_size ?? "80mm"} onValueChange={(v) => setStore({ ...store, receipt_size: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="58mm">58mm Thermal</SelectItem>
                <SelectItem value="80mm">80mm Thermal</SelectItem>
                <SelectItem value="A4">A4 Invoice</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Button className="surface-gold" onClick={save}>Save Settings</Button>
      </Card>

      <Card className="p-5 space-y-4">
        <h2 className="font-display text-xl">Change Password</h2>
        <div className="flex gap-3 items-end">
          <Field label="New password"><Input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} /></Field>
          <Button onClick={updatePwd}>Update</Button>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <h2 className="font-display text-xl">Users & Roles</h2>
        <p className="text-xs text-muted-foreground">New sign-ups join as Employee. Promote/demote here. Create new accounts from the sign-in screen.</p>
        <table className="w-full text-sm">
          <thead className="bg-secondary text-xs uppercase text-muted-foreground">
            <tr><th className="p-2 text-left">Name</th><th className="p-2 text-left">Role</th><th className="p-2 text-right">Change</th></tr>
          </thead>
          <tbody>
            {users.map((u: any) => (
              <tr key={u.id} className="border-t">
                <td className="p-2">{u.full_name || u.user_id.slice(0,8)}</td>
                <td className="p-2"><Badge variant={u.role === "admin" ? "default" : "outline"}>{u.role}</Badge></td>
                <td className="p-2 text-right space-x-1">
                  <Button size="sm" variant="outline" onClick={() => toggleRole(u, "employee")} disabled={u.role==="employee"}>Employee</Button>
                  <Button size="sm" variant="outline" onClick={() => toggleRole(u, "admin")} disabled={u.role==="admin"}>Admin</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function Field({ label, children, full }: any) {
  return <div className={full ? "col-span-2" : ""}><Label className="text-xs">{label}</Label>{children}</div>;
}
