import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { db as supabase } from "@/lib/local-db";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Receipt as ReceiptView, printReceipt } from "@/components/Receipt";
import { inr, fmtDateTime } from "@/lib/format";
import { Search, Eye, Printer } from "lucide-react";

export const Route = createFileRoute("/_authenticated/bills")({ component: BillsPage });

function BillsPage() {
  const { role } = useAuth();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<any>(null);

  const { data: bills = [], isLoading } = useQuery({
    queryKey: ["bills"],
    queryFn: async () => {
      const { data, error } = await supabase.from("bills").select("*").order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      return data;
    },
  });

  const filtered = useMemo(() => {
    if (!q.trim()) return bills;
    const s = q.toLowerCase();
    return bills.filter((b: any) =>
      b.bill_number.toLowerCase().includes(s) ||
      (b.customer_name ?? "").toLowerCase().includes(s) ||
      (b.customer_mobile ?? "").includes(s)
    );
  }, [bills, q]);

  const openBill = async (id: string) => {
    const [{ data: bill }, { data: items }] = await Promise.all([
      supabase.from("bills").select("*").eq("id", id).single(),
      supabase.from("bill_items").select("*").eq("bill_id", id),
    ]);
    setOpen({ ...bill, items });
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl">Bills</h1>
          <p className="text-sm text-muted-foreground">{role === "admin" ? "All bills" : "Your bills"}</p>
        </div>
        <div className="relative w-72">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search bill / customer" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
      </div>
      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-secondary text-xs uppercase text-muted-foreground">
            <tr>
              <th className="text-left p-3">Bill #</th><th className="text-left p-3">Date</th>
              <th className="text-left p-3">Customer</th><th className="text-left p-3">Payment</th>
              <th className="text-right p-3">Total</th><th className="text-right p-3">By</th>
              <th className="w-24"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((b: any) => (
              <tr key={b.id} className="border-t hover:bg-secondary/50">
                <td className="p-3 font-mono text-xs">{b.bill_number}</td>
                <td className="p-3">{fmtDateTime(b.created_at)}</td>
                <td className="p-3">{b.customer_name || "—"}{b.customer_mobile ? ` · ${b.customer_mobile}` : ""}</td>
                <td className="p-3"><Badge variant="outline">{b.payment_method}</Badge></td>
                <td className="p-3 text-right font-semibold">{inr(b.grand_total)}</td>
                <td className="p-3 text-right text-xs text-muted-foreground">{b.created_by_name || "—"}</td>
                <td className="p-3"><Button size="sm" variant="ghost" onClick={() => openBill(b.id)}><Eye className="h-4 w-4" /></Button></td>
              </tr>
            ))}
            {!isLoading && filtered.length === 0 && (
              <tr><td colSpan={7} className="text-center py-10 text-muted-foreground">No bills yet</td></tr>
            )}
          </tbody>
        </table>
      </Card>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Bill {open?.bill_number}</DialogTitle></DialogHeader>
          {open && <ReceiptView bill={open} />}
          <DialogFooter>
            <Button onClick={() => printReceipt()} className="surface-gold"><Printer className="h-4 w-4 mr-1" />Print</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
