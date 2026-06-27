import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db as supabase } from "@/lib/local-db";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Minus, Trash2, Search, Printer, X } from "lucide-react";
import { toast } from "sonner";
import { inr, billNumber, fmtDateTime } from "@/lib/format";
import { Receipt, printReceipt } from "@/components/Receipt";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/billing")({
  component: BillingPage,
});

type Product = {
  id: string; name: string; sku: string | null; unit: string;
  selling_price: number; mrp: number; purchase_price: number;
  stock_qty: number; low_stock_alert: number; category_id: string | null;
  barcode: string | null;
};
type Category = { id: string; name: string; slug: string };
type CartItem = {
  product_id: string; name: string; unit: string; qty: number;
  rate: number; discount: number; purchase_price: number;
  category_id: string | null; stock: number;
};

function BillingPage() {
  const { user, fullName, session } = useAuth();
  const qc = useQueryClient();

  const [currentSessionId, setCurrentSessionId] = useState<string>("1");

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("*").order("sort_order");
      if (error) throw error;
      return data as Category[];
    },
  });

  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").eq("active", true).order("name");
      if (error) throw error;
      return data as Product[];
    },
  });

  // Fetch sessions
  const { data: sessions = [] } = useQuery({
    queryKey: ["sessions"],
    queryFn: async () => {
      const apiBase = (import.meta.env.VITE_API_URL) || "http://localhost:5000/api";
      const token = session?.access_token;
      try {
        const res = await fetch(`${apiBase}/sessions`, {
          headers: {
            "Authorization": token ? `Bearer ${token}` : "",
          },
        });
        if (res.ok) {
          return (await res.json()) as { id: number; name: string }[];
        }
      } catch (e) {
        console.warn("Rest API failed, falling back to local DB shim", e);
      }

      // Fallback: query via local-db shim
      const { data, error } = await supabase.from("sessions").select("*").order("id");
      if (error || !data || data.length === 0) {
        return [
          { id: 1, name: "Morning" },
          { id: 2, name: "Afternoon" },
          { id: 3, name: "Evening" }
        ];
      }
      return data as { id: number; name: string }[];
    },
  });

  // Fetch session quick items
  const { data: quickItems = [] } = useQuery({
    queryKey: ["session-items", currentSessionId],
    queryFn: async () => {
      if (!currentSessionId) return [];
      const apiBase = (import.meta.env.VITE_API_URL) || "http://localhost:5000/api";
      const token = session?.access_token;
      try {
        const res = await fetch(`${apiBase}/session-items/${currentSessionId}`, {
          headers: {
            "Authorization": token ? `Bearer ${token}` : "",
          },
        });
        if (res.ok) {
          return (await res.json()) as { id: number; name: string; price: number }[];
        }
      } catch (e) {
        console.warn("Rest API failed, falling back to local DB query", e);
      }

      // Fallback: Query session_items table via local-db query
      const { data: mappings, error: mapErr } = await supabase
        .from("session_items")
        .select("*")
        .eq("session_id", Number(currentSessionId))
        .order("sort_order");
        
      if (mapErr || !mappings || mappings.length === 0) return [];
      
      const items = mappings.map((m: any) => {
        const p = products.find((prod) => Number(prod.id) === Number(m.product_id));
        return p ? { id: Number(p.id), name: p.name, price: Number(p.selling_price) } : null;
      }).filter(Boolean);

      return items as { id: number; name: string; price: number }[];
    },
    enabled: !!currentSessionId && products.length > 0,
  });

  const [activeCat, setActiveCat] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [billDiscount, setBillDiscount] = useState(0);
  const [roundOff, setRoundOff] = useState(true);
  const [payment, setPayment] = useState<"Cash" | "UPI" | "Card" | "Mixed">("Cash");
  const [mixedCash, setMixedCash] = useState(0);
  const [mixedUpi, setMixedUpi] = useState(0);
  const [mixedCard, setMixedCard] = useState(0);
  const [holdBills, setHoldBills] = useState<CartItem[][]>([]);
  const [billNo, setBillNo] = useState(() => billNumber());
  const [showReceipt, setShowReceipt] = useState<null | any>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => { searchRef.current?.focus(); }, []);

  useEffect(() => {
    async function fetchNextBillNo() {
      try {
        const d = new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        const prefix = `ARSHI-${yyyy}${mm}${dd}-`;

        const startOfDayTime = new Date(d.setHours(0, 0, 0, 0)).toISOString();
        const { data, error } = await supabase
          .from("bills")
          .select("bill_number")
          .gte("created_at", startOfDayTime)
          .order("id", { ascending: false })
          .limit(1);

        if (error) throw error;

        let seq = 1;
        if (data && data.length > 0) {
          const lastBillNo = data[0].bill_number;
          const parts = lastBillNo.split("-");
          const lastSeq = parseInt(parts[parts.length - 1], 10);
          if (!isNaN(lastSeq)) {
            seq = lastSeq + 1;
          }
        }
        setBillNo(`${prefix}${String(seq).padStart(4, "0")}`);
      } catch (err) {
        console.error("Error fetching next bill number:", err);
      }
    }

    fetchNextBillNo();
  }, [holdBills, cart.length === 0]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCat !== "all" && p.category_id !== activeCat) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || (p.sku ?? "").toLowerCase().includes(q) || (p.barcode ?? "").toLowerCase().includes(q);
    });
  }, [products, activeCat, search]);

  const addToCart = (p: Product) => {
    if (p.stock_qty <= 0) { toast.error(`${p.name} is out of stock`); return; }
    setCart((c) => {
      const i = c.findIndex((x) => x.product_id === p.id);
      if (i >= 0) {
        const next = [...c];
        if (next[i].qty + 1 > p.stock_qty) { toast.error("Not enough stock"); return c; }
        next[i] = { ...next[i], qty: next[i].qty + 1 };
        return next;
      }
      return [...c, {
        product_id: p.id, name: p.name, unit: p.unit, qty: 1,
        rate: Number(p.selling_price), discount: 0,
        purchase_price: Number(p.purchase_price),
        category_id: p.category_id, stock: Number(p.stock_qty),
      }];
    });
  };

  const handleQuickItemClick = (item: { id: number; name: string }) => {
    const product = products.find((p) => String(p.id) === String(item.id));
    if (product) {
      addToCart(product);
    } else {
      toast.error(`Product "${item.name}" not found in inventory`);
    }
  };

  const updateQty = (idx: number, delta: number) => {
    setCart((c) => c.map((it, i) => {
      if (i !== idx) return it;
      const next = it.qty + delta;
      if (next <= 0) return it;
      if (next > it.stock) { toast.error("Not enough stock"); return it; }
      return { ...it, qty: next };
    }));
  };
  const setQty = (idx: number, v: number) => {
    setCart((c) => c.map((it, i) => i !== idx ? it : { ...it, qty: Math.max(1, Math.min(v || 1, it.stock)) }));
  };
  const setItemDiscount = (idx: number, v: number) => {
    setCart((c) => c.map((it, i) => i !== idx ? it : { ...it, discount: Math.max(0, v) }));
  };
  const remove = (idx: number) => setCart((c) => c.filter((_, i) => i !== idx));

  const subtotal = cart.reduce((s, it) => s + it.qty * it.rate - it.discount, 0);
  const afterBillDisc = Math.max(0, subtotal - billDiscount);
  const rounded = roundOff ? Math.round(afterBillDisc) : afterBillDisc;
  const roundDiff = +(rounded - afterBillDisc).toFixed(2);
  const grandTotal = rounded;

  const clearAll = () => {
    setCart([]);
    setBillDiscount(0); setMixedCash(0); setMixedUpi(0); setMixedCard(0);
    setBillNo(billNumber());
  };

  const hold = () => {
    if (!cart.length) return;
    setHoldBills((h) => [...h, cart]);
    toast.success("Bill held");
    clearAll();
  };
  const restore = (i: number) => {
    setCart(holdBills[i]);
    setHoldBills((h) => h.filter((_, j) => j !== i));
  };

  const saveBill = async (andPrint = false) => {
    if (!cart.length) { toast.error("Cart is empty"); return; }
    if (!user) return;
    if (payment === "Mixed" && Math.abs(mixedCash + mixedUpi + mixedCard - grandTotal) > 0.5) {
      toast.error("Mixed payment must equal grand total"); return;
    }
    const payload = {
      bill_number: billNo,
      subtotal: +subtotal.toFixed(2),
      discount: +(billDiscount + cart.reduce((s, it) => s + it.discount, 0)).toFixed(2),
      round_off: roundDiff,
      grand_total: grandTotal,
      payment_method: payment,
      payment_details: payment === "Mixed" ? { cash: mixedCash, upi: mixedUpi, card: mixedCard } : null,
      created_by: user.id,
      created_by_name: fullName || user.email,
      customer_name: null,
      customer_mobile: null,
    };
    const { data: bill, error } = await supabase.from("bills").insert(payload).select().single();
    if (error) { toast.error(error.message); return; }
    const items = cart.map((c) => ({
      bill_id: bill.id, product_id: c.product_id, product_name: c.name,
      unit: c.unit, qty: c.qty, rate: c.rate, discount: c.discount,
      amount: +(c.qty * c.rate - c.discount).toFixed(2),
      purchase_price: c.purchase_price, category_id: c.category_id,
    }));
    const { error: e2 } = await supabase.from("bill_items").insert(items);
    if (e2) { toast.error(e2.message); return; }
    toast.success(`Bill ${bill.bill_number} saved`);
    qc.invalidateQueries({ queryKey: ["products"] });
    qc.invalidateQueries({ queryKey: ["bills"] });
    const receiptData = { ...bill, items, created_at: bill.created_at };
    if (andPrint) {
      setShowReceipt(receiptData);
      setTimeout(() => printReceipt(), 250);
    }
    clearAll();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_440px] h-[calc(100vh-56px)]">
      {/* Products */}
      <div className="flex flex-col min-w-0 border-r">
        <div className="p-4 border-b bg-card space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input ref={searchRef} placeholder="Search product, SKU, barcode…" className="pl-9 h-11"
                value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Badge variant="outline" className="font-mono">{billNo}</Badge>
            {holdBills.length > 0 && (
              <div className="flex gap-1 items-center">
                <span className="text-xs text-muted-foreground">Held:</span>
                {holdBills.map((_, i) => (
                  <Button key={i} size="sm" variant="outline" onClick={() => restore(i)}>#{i + 1}</Button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-3 border-t pt-3">
            <Label htmlFor="session-select" className="text-xs font-semibold text-muted-foreground">Session</Label>
            <div className="w-48">
              <Select value={currentSessionId} onValueChange={setCurrentSessionId}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Select session" />
                </SelectTrigger>
                <SelectContent>
                  {(sessions.length > 0 ? sessions : [
                    { id: 1, name: "Morning" },
                    { id: 2, name: "Afternoon" },
                    { id: 3, name: "Evening" }
                  ]).map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5 border-t pt-3">
            <div className="text-xs font-semibold text-muted-foreground">Quick Items</div>
            <div className="flex flex-wrap gap-2">
              {quickItems.length > 0 ? (
                quickItems.map((qi) => {
                  const resolvedProd = products.find((p) => String(p.id) === String(qi.id));
                  const outOfStock = resolvedProd ? resolvedProd.stock_qty <= 0 : false;
                  const isInCart = cart.some((item) => String(item.product_id) === String(qi.id));
                  return (
                    <Button
                      key={qi.id}
                      variant="outline"
                      size="sm"
                      onClick={() => handleQuickItemClick(qi)}
                      disabled={outOfStock}
                      className={`h-9 transition font-medium flex items-center justify-between gap-2 shadow-sm ${
                        isInCart
                          ? "surface-gold text-jet border-gold shadow-gold-glow"
                          : "bg-card hover:bg-secondary/10 text-foreground"
                      }`}
                    >
                      <span>{qi.name}</span>
                      <span className={`text-xs font-semibold ${isInCart ? "text-jet/80" : "text-muted-foreground"}`}>
                        {inr(qi.price)}
                      </span>
                    </Button>
                  );
                })
              ) : (
                <div className="text-xs text-muted-foreground py-1">
                  No Quick Items configured for this session.
                </div>
              )}
            </div>
          </div>
          <Tabs value={activeCat} onValueChange={setActiveCat}>
            <TabsList className="bg-secondary">
              <TabsTrigger value="all">All</TabsTrigger>
              {categories.map((c) => (
                <TabsTrigger key={c.id} value={c.id}>{c.name}</TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
        <ScrollArea className="flex-1">
          <div className="p-4 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
            {filtered.map((p) => {
              const low = p.stock_qty <= p.low_stock_alert;
              const out = p.stock_qty <= 0;
              return (
                <button key={p.id} onClick={() => addToCart(p)} disabled={out}
                  className={`text-left bg-card border rounded-xl p-3 hover:border-gold hover:shadow-luxury transition group disabled:opacity-50 disabled:cursor-not-allowed`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-display text-base leading-tight">{p.name}</div>
                    <Badge variant="outline" className="text-[10px]">{p.unit}</Badge>
                  </div>
                  <div className="mt-2 flex items-end justify-between">
                    <div>
                      <div className="text-lg font-semibold">{inr(p.selling_price)}</div>
                      {p.mrp > p.selling_price && (
                        <div className="text-xs text-muted-foreground line-through">{inr(p.mrp)}</div>
                      )}
                    </div>
                    <div className={`text-xs font-medium ${out ? "text-destructive" : low ? "text-gold-dark" : "text-leaf"}`}>
                      {out ? "Out" : `${p.stock_qty} left`}
                    </div>
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="col-span-full py-16 text-center text-muted-foreground">No products found</div>
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Cart */}
      <div className="flex flex-col bg-card max-h-[calc(100vh-56px)]">
        <div className="p-4 border-b">
          <div className="font-display text-xl">Current Bill</div>
          <div className="text-xs text-muted-foreground">{fmtDateTime(new Date())}</div>
        </div>
        <ScrollArea className="flex-1">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground sticky top-0 bg-card">
              <tr className="border-b">
                <th className="text-left p-2 w-8">#</th>
                <th className="text-left p-2">Item</th>
                <th className="text-center p-2 w-24">Qty</th>
                <th className="text-right p-2 w-20">Rate</th>
                <th className="text-right p-2 w-20">Amt</th>
                <th className="w-8"></th>
              </tr>
            </thead>
            <tbody>
              {cart.map((it, i) => (
                <tr key={i} className="border-b">
                  <td className="p-2 text-muted-foreground">{i + 1}</td>
                  <td className="p-2">
                    <div className="font-medium">{it.name}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-2">
                      <span>{it.unit}</span>
                      <Input type="number" value={it.discount || ""} onChange={(e) => setItemDiscount(i, Number(e.target.value))}
                        placeholder="disc" className="h-6 w-16 text-xs" />
                    </div>
                  </td>
                  <td className="p-2">
                    <div className="flex items-center justify-center gap-1">
                      <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => updateQty(i, -1)}><Minus className="h-3 w-3" /></Button>
                      <Input type="number" value={it.qty} onChange={(e) => setQty(i, Number(e.target.value))} className="h-6 w-12 text-center px-1" />
                      <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => updateQty(i, 1)}><Plus className="h-3 w-3" /></Button>
                    </div>
                  </td>
                  <td className="p-2 text-right">{inr(it.rate)}</td>
                  <td className="p-2 text-right font-medium">{inr(it.qty * it.rate - it.discount)}</td>
                  <td className="p-2"><Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => remove(i)}><Trash2 className="h-3 w-3" /></Button></td>
                </tr>
              ))}
              {cart.length === 0 && (
                <tr><td colSpan={6} className="text-center py-10 text-muted-foreground text-sm">Tap products to add</td></tr>
              )}
            </tbody>
          </table>
        </ScrollArea>

        <div className="border-t p-3 space-y-2 bg-secondary/30">

          <div className="grid grid-cols-2 gap-2 items-center">
            <Label className="text-xs">Bill Discount</Label>
            <Input type="number" value={billDiscount || ""} onChange={(e) => setBillDiscount(Number(e.target.value))} className="h-8" />
            <Label className="text-xs flex items-center gap-2"><input type="checkbox" checked={roundOff} onChange={(e) => setRoundOff(e.target.checked)} /> Round off</Label>
            <div className="text-right text-xs text-muted-foreground">{roundDiff !== 0 && `${roundDiff > 0 ? "+" : ""}${inr(roundDiff)}`}</div>
          </div>
          <div className="space-y-1 text-sm pt-1 border-t">
            <Row label="Subtotal" value={inr(subtotal)} />
            {billDiscount > 0 && <Row label="Bill discount" value={`− ${inr(billDiscount)}`} />}
            <Row label="Grand total" value={inr(grandTotal)} bold />
          </div>

          <Tabs value={payment} onValueChange={(v) => setPayment(v as any)}>
            <TabsList className="grid grid-cols-4 w-full h-9">
              <TabsTrigger value="Cash">Cash</TabsTrigger>
              <TabsTrigger value="UPI">UPI</TabsTrigger>
              <TabsTrigger value="Card">Card</TabsTrigger>
              <TabsTrigger value="Mixed">Mixed</TabsTrigger>
            </TabsList>
          </Tabs>
          {payment === "Mixed" && (
            <div className="grid grid-cols-3 gap-1">
              <Input type="number" placeholder="Cash" value={mixedCash || ""} onChange={(e) => setMixedCash(Number(e.target.value))} className="h-8 text-xs" />
              <Input type="number" placeholder="UPI" value={mixedUpi || ""} onChange={(e) => setMixedUpi(Number(e.target.value))} className="h-8 text-xs" />
              <Input type="number" placeholder="Card" value={mixedCard || ""} onChange={(e) => setMixedCard(Number(e.target.value))} className="h-8 text-xs" />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button variant="outline" onClick={hold} disabled={!cart.length} className="w-full">Hold</Button>
            <Button onClick={() => saveBill(true)} disabled={!cart.length} className="surface-gold hover:opacity-90 font-semibold w-full">
              <Printer className="h-4 w-4 mr-1" /> Pay & Print
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={!!showReceipt} onOpenChange={(o) => !o && setShowReceipt(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Receipt Preview</DialogTitle></DialogHeader>
          {showReceipt && <Receipt bill={showReceipt} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowReceipt(null)}>Close</Button>
            <Button onClick={() => printReceipt()} className="surface-gold"><Printer className="h-4 w-4 mr-1" />Print</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "text-base font-bold text-foreground pt-1 border-t border-border" : ""}`}>
      <span className="text-muted-foreground">{label}</span><span>{value}</span>
    </div>
  );
}
