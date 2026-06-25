import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { db as supabase } from "@/lib/local-db";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMemo, useState } from "react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, BarChart, Bar,
  PieChart, Pie, Cell, Legend, CartesianGrid,
} from "recharts";
import { inr } from "@/lib/format";
import {
  TrendingUp, Receipt as ReceiptIcon, IndianRupee, Smartphone, CreditCard,
  Package, AlertTriangle, Trophy, Users, Calculator, Printer, Leaf, Droplet, Sparkles, Wheat,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({ component: DashboardPage });

type Range = "today" | "week" | "month" | "year" | "custom";

function startOfDay(d = new Date()) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function startOfWeek(d = new Date()) { const x = startOfDay(d); const day = (x.getDay()+6)%7; x.setDate(x.getDate()-day); return x; }
function startOfMonth(d = new Date()) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function startOfYear(d = new Date()) { return new Date(d.getFullYear(), 0, 1); }

const COLORS = ["#D7B873", "#214D2F", "#7A5A32", "#B8963E", "#11100C"];

function DashboardPage() {
  const { role } = useAuth();
  const [range, setRange] = useState<Range>("today");
  const [from, setFrom] = useState<string>(""); const [to, setTo] = useState<string>("");

  const { fromDate, toDate } = useMemo(() => {
    const now = new Date();
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    if (range === "today") return { fromDate: startOfDay(now), toDate: endOfToday };
    if (range === "week") return { fromDate: startOfWeek(now), toDate: endOfToday };
    if (range === "month") return { fromDate: startOfMonth(now), toDate: endOfToday };
    if (range === "year") return { fromDate: startOfYear(now), toDate: endOfToday };
    return { fromDate: from ? new Date(from) : startOfMonth(now), toDate: to ? new Date(to + "T23:59:59.999") : endOfToday };
  }, [range, from, to]);

  const { data: bills = [] } = useQuery({
    queryKey: ["dash-bills", fromDate.toISOString(), toDate.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase.from("bills").select("*")
        .gte("created_at", fromDate.toISOString()).lte("created_at", toDate.toISOString())
        .order("created_at");
      if (error) throw error;
      return data as any[];
    },
  });
  const { data: items = [] } = useQuery({
    queryKey: ["dash-items", fromDate.toISOString(), toDate.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase.from("bill_items").select("*, bills!inner(created_at)")
        .gte("bills.created_at", fromDate.toISOString())
        .lte("bills.created_at", toDate.toISOString());
      if (error) throw error;
      return data as any[];
    },
  });
  const { data: categories = [] } = useQuery({
    queryKey: ["dash-cats"],
    queryFn: async () => (await supabase.from("categories").select("*")).data ?? [],
  });
  const { data: products = [] } = useQuery({
    queryKey: ["dash-products"],
    queryFn: async () => (await supabase.from("products").select("*")).data ?? [],
  });
  const { data: customerCount = 0 } = useQuery({
    queryKey: ["dash-customer-count"],
    queryFn: async () => {
      const { count } = await supabase.from("customers").select("*", { count: "exact", head: true });
      return count ?? 0;
    },
  });

  if (role && role !== "admin") return <Navigate to="/billing" />;

  const totalSales = bills.reduce((s, b) => s + Number(b.grand_total), 0);
  const billCount = bills.length;
  const avgBill = billCount ? totalSales / billCount : 0;

  const today = startOfDay();
  const todayBills = bills.filter((b) => new Date(b.created_at) >= today);
  const todaySales = todayBills.reduce((s, b) => s + Number(b.grand_total), 0);

  const cash = bills.filter((b) => b.payment_method === "Cash").reduce((s, b) => s + Number(b.grand_total), 0);
  const upi = bills.filter((b) => b.payment_method === "UPI").reduce((s, b) => s + Number(b.grand_total), 0);
  const card = bills.filter((b) => b.payment_method === "Card").reduce((s, b) => s + Number(b.grand_total), 0);
  const mixed = bills.filter((b) => b.payment_method === "Mixed").reduce((s, b) => s + Number(b.grand_total), 0);

  const revenue = items.reduce((s, it) => s + Number(it.amount), 0);
  const cost = items.reduce((s, it) => s + Number(it.purchase_price ?? 0) * Number(it.qty), 0);
  const profit = revenue - cost;
  const profitPct = revenue ? (profit / revenue) * 100 : 0;

  const lowStock = products.filter((p: any) => Number(p.stock_qty) <= Number(p.low_stock_alert));

  // Trend
  const trendData = useMemo(() => {
    const map = new Map<string, number>();
    const fmt = (d: Date) => {
      if (range === "today") return `${String(d.getHours()).padStart(2,"0")}:00`;
      if (range === "year") return d.toLocaleString("en-IN", { month: "short" });
      return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    };
    // seed buckets
    if (range === "today") for (let h = 0; h < 24; h++) map.set(`${String(h).padStart(2,"0")}:00`, 0);
    bills.forEach((b) => {
      const d = new Date(b.created_at);
      const k = fmt(d);
      map.set(k, (map.get(k) ?? 0) + Number(b.grand_total));
    });
    return Array.from(map, ([name, value]) => ({ name, value }));
  }, [bills, range]);

  const paymentPie = [
    { name: "Cash", value: cash }, { name: "UPI", value: upi },
    { name: "Card", value: card }, { name: "Mixed", value: mixed },
  ].filter((x) => x.value > 0);

  const catSales = useMemo(() => {
    const m = new Map<string, number>();
    items.forEach((it) => {
      const c = categories.find((c: any) => c.id === it.category_id);
      const k = c?.name ?? "Other";
      m.set(k, (m.get(k) ?? 0) + Number(it.amount));
    });
    return Array.from(m, ([name, value]) => ({ name, value }));
  }, [items, categories]);

  const topProducts = useMemo(() => {
    const m = new Map<string, { name: string; qty: number; amount: number }>();
    items.forEach((it) => {
      const cur = m.get(it.product_name) ?? { name: it.product_name, qty: 0, amount: 0 };
      cur.qty += Number(it.qty); cur.amount += Number(it.amount);
      m.set(it.product_name, cur);
    });
    return Array.from(m.values()).sort((a, b) => b.amount - a.amount).slice(0, 8);
  }, [items]);

  const best = topProducts[0]?.name ?? "—";

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Performance overview</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Tabs value={range} onValueChange={(v) => setRange(v as Range)}>
            <TabsList>
              <TabsTrigger value="today">Today</TabsTrigger>
              <TabsTrigger value="week">Week</TabsTrigger>
              <TabsTrigger value="month">Month</TabsTrigger>
              <TabsTrigger value="year">Year</TabsTrigger>
              <TabsTrigger value="custom">Custom</TabsTrigger>
            </TabsList>
          </Tabs>
          {range === "custom" && (
            <>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-40" />
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-40" />
            </>
          )}
          <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4 mr-1" />Print</Button>
        </div>
      </div>

      {/* Brand story panel — light cream */}
      <div
        className="relative overflow-hidden rounded-2xl leaf-pattern p-6 md:p-8 shadow-luxury"
        style={{
          background: "linear-gradient(180deg, rgba(255,253,247,0.95) 0%, rgba(246,237,216,0.95) 100%)",
          border: "1px solid rgba(184,150,62,0.35)",
        }}
      >
        <div className="absolute -top-10 -right-10 w-64 h-64 rounded-full pointer-events-none"
          style={{ background: "radial-gradient(circle, rgba(215,184,115,0.28) 0%, transparent 70%)" }} />
        <div className="absolute -bottom-16 -left-12 w-72 h-72 rounded-full pointer-events-none"
          style={{ background: "radial-gradient(circle, rgba(33,77,47,0.14) 0%, transparent 70%)" }} />
        <div className="relative grid md:grid-cols-[1.2fr,1fr] gap-8 items-center">
          <div>
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.32em] text-[#7A5A32]">
              <span className="h-px w-8 bg-[#B8963E]/60" /> The Arshi Promise
            </div>
            <h2 className="font-display text-3xl md:text-4xl mt-3 arshi-shimmer-text">
              Pure by nature. Crafted by tradition.
            </h2>
            <p className="mt-4 text-[#3a2e18] leading-relaxed text-sm md:text-base max-w-xl">
              Every jar of Arshi Naturals carries the warmth of home kitchens — sun-ripened
              spices, cold-pressed oils, and slow-aged pickles made with zero preservatives.
              From farm-fresh sourcing to handcrafted small batches, we bottle goodness the
              way grandmothers always did.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["100% Natural", "No Preservatives", "Cold-Pressed", "Hand-Crafted", "Farm Sourced"].map(t => (
                <span key={t} className="px-3 py-1 rounded-full text-[11px] uppercase tracking-wider border border-[#B8963E]/50 text-[#7A5A32] bg-[#D7B873]/10">
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <BrandTile icon={Droplet} title="Pure Oils" desc="Cold-pressed, wood-churned" />
            <BrandTile icon={Leaf} title="Pickles" desc="Slow-aged, sun-cured" />
            <BrandTile icon={Wheat} title="Powders" desc="Stone-ground spices" />
            <BrandTile icon={Sparkles} title="Naturally Made" desc="Zero preservatives" />
          </div>
        </div>
      </div>


      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-3">
        <Stat icon={IndianRupee} label="Today Sales" value={inr(todaySales)} accent="gold" />
        <Stat icon={ReceiptIcon} label="Today Bills" value={String(todayBills.length)} />
        <Stat icon={TrendingUp} label={`${rangeLabel(range)} Sales`} value={inr(totalSales)} accent="leaf" />
        <Stat icon={Calculator} label="Avg Bill" value={inr(avgBill)} />
        <Stat icon={IndianRupee} label="Cash" value={inr(cash)} />
        <Stat icon={Smartphone} label="UPI" value={inr(upi)} />
        <Stat icon={CreditCard} label="Card" value={inr(card)} />
        <Stat icon={TrendingUp} label="Profit" value={inr(profit)} sub={`${profitPct.toFixed(1)}% margin`} accent="leaf" />
        <Stat icon={Package} label="Products" value={String(products.length)} />
        <Stat icon={AlertTriangle} label="Low Stock" value={String(lowStock.length)} accent={lowStock.length > 0 ? "warn" : undefined} />
        <Stat icon={Users} label="Customers" value={String(customerCount)} />
        <Stat icon={Trophy} label="Best Seller" value={best} small accent="gold" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard title="Sales Trend">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={trendData} margin={{ top: 10, right: 16, bottom: 0, left: -8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#0001" />
              <XAxis dataKey="name" fontSize={11} />
              <YAxis fontSize={11} tickFormatter={(v) => `₹${v}`} />
              <Tooltip formatter={(v: any) => inr(v)} />
              <Line type="monotone" dataKey="value" stroke="#B8963E" strokeWidth={2.5} dot={{ r: 3, fill: "#D7B873" }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Bills Count">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={trendData.map(d => ({ name: d.name, value: bills.filter(b => formatBucket(new Date(b.created_at), range) === d.name).length }))} margin={{ top: 10, right: 16, bottom: 0, left: -8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#0001" />
              <XAxis dataKey="name" fontSize={11} />
              <YAxis fontSize={11} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="value" fill="#214D2F" radius={[6,6,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Payment Method Split">
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={paymentPie} dataKey="value" innerRadius={60} outerRadius={95} paddingAngle={3}>
                {paymentPie.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(v: any) => inr(v)} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Category Sales">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={catSales} margin={{ top: 10, right: 16, bottom: 0, left: -8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#0001" />
              <XAxis dataKey="name" fontSize={11} />
              <YAxis fontSize={11} tickFormatter={(v) => `₹${v}`} />
              <Tooltip formatter={(v: any) => inr(v)} />
              <Bar dataKey="value" fill="#D7B873" radius={[6,6,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Top Products" className="xl:col-span-2">
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={topProducts} layout="vertical" margin={{ top: 10, right: 20, bottom: 0, left: 80 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#0001" />
              <XAxis type="number" fontSize={11} tickFormatter={(v) => `₹${v}`} />
              <YAxis type="category" dataKey="name" fontSize={11} width={140} />
              <Tooltip formatter={(v: any) => inr(v)} />
              <Bar dataKey="amount" fill="#B8963E" radius={[0,6,6,0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Profit Snapshot" className="xl:col-span-2">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MetricBox label="Revenue" value={inr(revenue)} color="leaf" />
            <MetricBox label="Cost" value={inr(cost)} color="brown" />
            <MetricBox label="Profit" value={inr(profit)} color="gold" />
            <MetricBox label="Margin" value={`${profitPct.toFixed(1)}%`} color="gold" />
          </div>
        </ChartCard>
      </div>
    </div>
  );
}

function formatBucket(d: Date, range: Range) {
  if (range === "today") return `${String(d.getHours()).padStart(2,"0")}:00`;
  if (range === "year") return d.toLocaleString("en-IN", { month: "short" });
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}
function rangeLabel(r: Range) { return r === "today" ? "Today" : r === "week" ? "Week" : r === "month" ? "Month" : r === "year" ? "Year" : "Range"; }

function Stat({ icon: Icon, label, value, sub, small, accent }: any) {
  const aClass = accent === "gold" ? "text-gold-dark" : accent === "leaf" ? "text-leaf" : accent === "warn" ? "text-destructive" : "text-foreground";
  return (
    <Card className="p-3 bg-card hover:shadow-luxury transition">
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5" />{label}</div>
      <div className={`font-display ${small ? "text-base" : "text-2xl"} mt-1 ${aClass}`}>{value}</div>
      {sub && <div className="text-[10px] text-muted-foreground mt-0.5">{sub}</div>}
    </Card>
  );
}

function ChartCard({ title, children, className = "" }: any) {
  return (
    <Card className={`p-4 ${className}`}>
      <div className="font-display text-lg mb-2">{title}</div>
      {children}
    </Card>
  );
}

function BrandTile({ icon: Icon, title, desc }: any) {
  return (
    <div className="relative rounded-xl p-4 border border-[#B8963E]/35 bg-white/70 backdrop-blur-sm hover:border-[#B8963E]/70 transition group">
      <div className="flex items-center justify-center w-10 h-10 rounded-full surface-gold mb-3 group-hover:scale-110 transition">
        <Icon className="h-5 w-5" />
      </div>
      <div className="font-display text-[#1a1610] text-lg">{title}</div>
      <div className="text-[11px] text-[#7A5A32]/80 mt-0.5">{desc}</div>
    </div>
  );
}


function MetricBox({ label, value, color }: any) {
  const map: any = { gold: "bg-gold/15 text-gold-dark", leaf: "bg-leaf/15 text-leaf", brown: "bg-brown/15 text-brown" };
  return (
    <div className={`rounded-xl p-4 ${map[color]}`}>
      <div className="text-xs">{label}</div>
      <div className="font-display text-2xl mt-1">{value}</div>
    </div>
  );
}
