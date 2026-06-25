import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { db as supabase } from "@/lib/local-db";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useMemo, useState } from "react";
import { inr, fmtDateTime } from "@/lib/format";
import { Download, Printer, Search } from "lucide-react";

export const Route = createFileRoute("/_authenticated/reports")({ component: ReportsPage });

type Range = "today" | "yesterday" | "week" | "month" | "custom";

function startOfDay(d = new Date()) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function rangeBounds(r: Range, from: string, to: string) {
  const now = new Date();
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  if (r === "today") return { from: startOfDay(now), to: endOfToday };
  if (r === "yesterday") {
    const y = startOfDay(new Date(now.getTime() - 86400000));
    const e = new Date(y); e.setHours(23,59,59,999);
    return { from: y, to: e };
  }
  if (r === "week") { const x = startOfDay(now); x.setDate(x.getDate() - ((x.getDay()+6)%7)); return { from: x, to: endOfToday }; }
  if (r === "month") return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: endOfToday };
  return { from: from ? new Date(from) : startOfDay(now), to: to ? new Date(to + "T23:59:59.999") : endOfToday };
}

function toCSV(rows: any[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: any) => `"${String(v ?? "").replace(/"/g,'""')}"`;
  return [headers.join(","), ...rows.map(r => headers.map(h => esc(r[h])).join(","))].join("\n");
}
function download(name: string, content: string) {
  const blob = new Blob([content], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

function ReportsPage() {
  const { role } = useAuth();
  const [range, setRange] = useState<Range>("month");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const b = rangeBounds(range, from, to);

  const { data: bills = [] } = useQuery({
    queryKey: ["rep-bills", b.from.toISOString(), b.to.toISOString()],
    queryFn: async () => (await supabase.from("bills").select("*")
      .gte("created_at", b.from.toISOString()).lte("created_at", b.to.toISOString())
      .order("created_at", { ascending: false })).data ?? [],
  });
  const { data: items = [] } = useQuery({
    queryKey: ["rep-items", b.from.toISOString(), b.to.toISOString()],
    queryFn: async () => (await supabase.from("bill_items").select("*, bills!inner(created_at, bill_number)")
      .gte("bills.created_at", b.from.toISOString()).lte("bills.created_at", b.to.toISOString())).data ?? [],
  });
  const { data: cats = [] } = useQuery({
    queryKey: ["rep-cats"],
    queryFn: async () => (await supabase.from("categories").select("*")).data ?? [],
  });
  const { data: products = [] } = useQuery({
    queryKey: ["rep-products-all"],
    queryFn: async () => (await supabase.from("products").select("*, categories(name)")).data ?? [],
  });

  if (role && role !== "admin") return <Navigate to="/billing" />;

  const totals = useMemo(() => {
    const total = bills.reduce((s: number, b: any) => s + Number(b.grand_total), 0);
    const count = bills.length;
    const cash = bills.filter((b: any) => b.payment_method === "Cash").reduce((s: number, b: any) => s + Number(b.grand_total), 0);
    const upi = bills.filter((b: any) => b.payment_method === "UPI").reduce((s: number, b: any) => s + Number(b.grand_total), 0);
    const card = bills.filter((b: any) => b.payment_method === "Card").reduce((s: number, b: any) => s + Number(b.grand_total), 0);
    const mixed = bills.filter((b: any) => b.payment_method === "Mixed").reduce((s: number, b: any) => s + Number(b.grand_total), 0);
    return { total, count, cash, upi, card, mixed };
  }, [bills]);

  const productAgg = useMemo(() => {
    const m = new Map<string, { name: string; qty: number; amount: number }>();
    items.forEach((it: any) => {
      const cur = m.get(it.product_name) ?? { name: it.product_name, qty: 0, amount: 0 };
      cur.qty += Number(it.qty); cur.amount += Number(it.amount);
      m.set(it.product_name, cur);
    });
    return Array.from(m.values()).sort((a, b) => b.amount - a.amount);
  }, [items]);

  const categoryAgg = useMemo(() => {
    const m = new Map<string, number>();
    items.forEach((it: any) => {
      const c = cats.find((c: any) => c.id === it.category_id);
      const k = c?.name ?? "Other";
      m.set(k, (m.get(k) ?? 0) + Number(it.amount));
    });
    return Array.from(m, ([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  }, [items, cats]);

  const lowStock = products.filter((p: any) => Number(p.stock_qty) <= Number(p.low_stock_alert));

  const s = search.toLowerCase();
  const billsFiltered = bills.filter((b: any) => !s || b.bill_number.toLowerCase().includes(s) || (b.customer_name ?? "").toLowerCase().includes(s));

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl">Reports</h1>
          <p className="text-sm text-muted-foreground">{fmtDateTime(b.from)} → {fmtDateTime(b.to)}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Tabs value={range} onValueChange={(v) => setRange(v as Range)}>
            <TabsList>
              <TabsTrigger value="today">Today</TabsTrigger>
              <TabsTrigger value="yesterday">Yesterday</TabsTrigger>
              <TabsTrigger value="week">Week</TabsTrigger>
              <TabsTrigger value="month">Month</TabsTrigger>
              <TabsTrigger value="custom">Custom</TabsTrigger>
            </TabsList>
          </Tabs>
          {range === "custom" && (<>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-40" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-40" />
          </>)}
          <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4 mr-1" />Print</Button>
        </div>
      </div>

      <Tabs defaultValue="summary">
        <TabsList>
          <TabsTrigger value="summary">Summary</TabsTrigger>
          <TabsTrigger value="bills">Bill Details</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="products">Product Wise</TabsTrigger>
          <TabsTrigger value="categories">Category Wise</TabsTrigger>
          <TabsTrigger value="lowstock">Low Stock</TabsTrigger>
        </TabsList>

        <TabsContent value="summary">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Box label="Total Sales" value={inr(totals.total)} />
            <Box label="Bills" value={String(totals.count)} />
            <Box label="Avg Bill" value={inr(totals.count ? totals.total/totals.count : 0)} />
            <Box label="Cash" value={inr(totals.cash)} />
            <Box label="UPI" value={inr(totals.upi)} />
            <Box label="Card" value={inr(totals.card)} />
          </div>
        </TabsContent>

        <TabsContent value="bills">
          <div className="flex justify-between mb-2 gap-2 flex-wrap">
            <div className="relative w-72">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input className="pl-9" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Button variant="outline" onClick={() => download("bills.csv", toCSV(billsFiltered))}><Download className="h-4 w-4 mr-1" />CSV</Button>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary text-xs uppercase text-muted-foreground">
                <tr><th className="p-3 text-left">Bill</th><th className="p-3 text-left">Date</th><th className="p-3 text-left">Customer</th><th className="p-3 text-left">Pay</th><th className="p-3 text-right">Total</th></tr>
              </thead>
              <tbody>
                {billsFiltered.map((b: any) => (
                  <tr key={b.id} className="border-t">
                    <td className="p-3 font-mono text-xs">{b.bill_number}</td>
                    <td className="p-3">{fmtDateTime(b.created_at)}</td>
                    <td className="p-3">{b.customer_name || "—"}</td>
                    <td className="p-3">{b.payment_method}</td>
                    <td className="p-3 text-right font-semibold">{inr(b.grand_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card className="p-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Box label="Cash" value={inr(totals.cash)} />
              <Box label="UPI" value={inr(totals.upi)} />
              <Box label="Card" value={inr(totals.card)} />
              <Box label="Mixed" value={inr(totals.mixed)} />
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="products">
          <div className="flex justify-end mb-2">
            <Button variant="outline" onClick={() => download("product-sales.csv", toCSV(productAgg))}><Download className="h-4 w-4 mr-1" />CSV</Button>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary text-xs uppercase text-muted-foreground"><tr><th className="p-3 text-left">Product</th><th className="p-3 text-right">Qty</th><th className="p-3 text-right">Sales</th></tr></thead>
              <tbody>
                {productAgg.map((p, i) => (
                  <tr key={i} className="border-t"><td className="p-3">{p.name}</td><td className="p-3 text-right">{p.qty}</td><td className="p-3 text-right font-semibold">{inr(p.amount)}</td></tr>
                ))}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        <TabsContent value="categories">
          <div className="flex justify-end mb-2">
            <Button variant="outline" onClick={() => download("category-sales.csv", toCSV(categoryAgg))}><Download className="h-4 w-4 mr-1" />CSV</Button>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary text-xs uppercase text-muted-foreground"><tr><th className="p-3 text-left">Category</th><th className="p-3 text-right">Sales</th></tr></thead>
              <tbody>
                {categoryAgg.map((c, i) => (
                  <tr key={i} className="border-t"><td className="p-3">{c.name}</td><td className="p-3 text-right font-semibold">{inr(c.amount)}</td></tr>
                ))}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        <TabsContent value="lowstock">
          <div className="flex justify-end mb-2">
            <Button variant="outline" onClick={() => download("low-stock.csv", toCSV(lowStock.map((p: any) => ({ name: p.name, sku: p.sku, stock: p.stock_qty, alert: p.low_stock_alert }))))}>
              <Download className="h-4 w-4 mr-1" />CSV
            </Button>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary text-xs uppercase text-muted-foreground"><tr><th className="p-3 text-left">Product</th><th className="p-3 text-left">Category</th><th className="p-3 text-right">Stock</th><th className="p-3 text-right">Alert</th></tr></thead>
              <tbody>
                {lowStock.map((p: any) => (
                  <tr key={p.id} className="border-t"><td className="p-3">{p.name}</td><td className="p-3">{p.categories?.name ?? "—"}</td><td className="p-3 text-right text-destructive font-semibold">{p.stock_qty}</td><td className="p-3 text-right">{p.low_stock_alert}</td></tr>
                ))}
                {lowStock.length === 0 && <tr><td colSpan={4} className="text-center py-8 text-muted-foreground">All stock levels healthy</td></tr>}
              </tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Box({ label, value }: any) {
  return (
    <Card className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-display text-2xl mt-1">{value}</div>
    </Card>
  );
}
