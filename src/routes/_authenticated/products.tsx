import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db as supabase } from "@/lib/local-db";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Edit2, Trash2, Search, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { inr } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/products")({ component: ProductsPage });

const UNITS = ["100g","250g","500g","1kg","250ml","500ml","1L","Family","Other"];

function ProductsPage() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [edit, setEdit] = useState<any>(null);
  const [catModal, setCatModal] = useState<any>(null);

  const { data: cats = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await supabase.from("categories").select("*").order("sort_order")).data ?? [],
  });
  const { data: products = [] } = useQuery({
    queryKey: ["all-products"],
    queryFn: async () => (await supabase.from("products").select("*").order("name")).data ?? [],
  });

  if (role && role !== "admin") return <Navigate to="/billing" />;

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return products;
    return products.filter((p: any) => p.name.toLowerCase().includes(q) || (p.sku ?? "").toLowerCase().includes(q));
  }, [products, search]);

  const saveProduct = async (form: any) => {
    const payload = {
      name: form.name, sku: form.sku || null, barcode: form.barcode || null,
      hsn_code: form.hsn_code || null, unit: form.unit, category_id: form.category_id || null,
      mrp: +form.mrp || 0, selling_price: +form.selling_price || 0, purchase_price: +form.purchase_price || 0,
      stock_qty: +form.stock_qty || 0, low_stock_alert: +form.low_stock_alert || 5,
      batch_number: form.batch_number || null, expiry_date: form.expiry_date || null,
      image_url: form.image_url || null, active: form.active ?? true,
    };
    const op = edit?.id
      ? supabase.from("products").update(payload).eq("id", edit.id)
      : supabase.from("products").insert(payload);
    const { error } = await op;
    if (error) return toast.error(error.message);
    toast.success(edit?.id ? "Updated" : "Added");
    qc.invalidateQueries({ queryKey: ["all-products"] });
    qc.invalidateQueries({ queryKey: ["products"] });
    setEdit(null);
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this product?")) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    qc.invalidateQueries({ queryKey: ["all-products"] });
  };

  const saveCat = async (form: any) => {
    const payload = { name: form.name, slug: form.slug || form.name.toLowerCase().replace(/\s+/g,"-"), sort_order: +form.sort_order || 0 };
    const op = catModal?.id
      ? supabase.from("categories").update(payload).eq("id", catModal.id)
      : supabase.from("categories").insert(payload);
    const { error } = await op;
    if (error) return toast.error(error.message);
    toast.success(catModal?.id ? "Category updated" : "Category added");
    qc.invalidateQueries({ queryKey: ["categories"] });
    setCatModal(null);
  };
  const delCat = async (id: string) => {
    if (!confirm("Delete this category?")) return;
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["categories"] });
  };

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl">Inventory</h1>
          <p className="text-sm text-muted-foreground">{products.length} products · {cats.length} categories</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setCatModal({})}><Tag className="h-4 w-4 mr-1" />Categories</Button>
          <Button className="surface-gold" onClick={() => setEdit({})}><Plus className="h-4 w-4 mr-1" />Add Product</Button>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search products" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary text-xs uppercase text-muted-foreground">
            <tr>
              <th className="text-left p-3">Name</th>
              <th className="text-left p-3">Category</th>
              <th className="text-left p-3">Unit</th>
              <th className="text-left p-3">SKU</th>
              <th className="text-right p-3">MRP</th>
              <th className="text-right p-3">Sell</th>
              <th className="text-right p-3">Cost</th>
              <th className="text-right p-3">Stock</th>
              <th className="w-24"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p: any) => {
              const low = Number(p.stock_qty) <= Number(p.low_stock_alert);
              const cat = cats.find((c: any) => c.id === p.category_id);
              return (
                <tr key={p.id} className="border-t hover:bg-secondary/40">
                  <td className="p-3 font-medium">{p.name}</td>
                  <td className="p-3 text-muted-foreground">{cat?.name ?? "—"}</td>
                  <td className="p-3">{p.unit}</td>
                  <td className="p-3 text-xs font-mono">{p.sku ?? "—"}</td>
                  <td className="p-3 text-right">{inr(p.mrp)}</td>
                  <td className="p-3 text-right font-semibold">{inr(p.selling_price)}</td>
                  <td className="p-3 text-right text-muted-foreground">{inr(p.purchase_price)}</td>
                  <td className="p-3 text-right">
                    <Badge variant={low ? "destructive" : "outline"}>{p.stock_qty}</Badge>
                  </td>
                  <td className="p-3 flex gap-1 justify-end">
                    <Button size="icon" variant="ghost" onClick={() => setEdit(p)}><Edit2 className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => remove(p.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && <tr><td colSpan={9} className="text-center py-10 text-muted-foreground">No products</td></tr>}
          </tbody>
        </table>
      </Card>

      <ProductDialog open={!!edit} initial={edit} cats={cats} onClose={() => setEdit(null)} onSave={saveProduct} />
      <CategoryDialog open={!!catModal} initial={catModal} cats={cats} onClose={() => setCatModal(null)} onSave={saveCat} onDelete={delCat} />
    </div>
  );
}

function ProductDialog({ open, initial, cats, onClose, onSave }: any) {
  const [form, setForm] = useState<any>({});
  useState(() => {});
  const f = { ...initial, ...form };
  const setV = (k: string, v: any) => setForm((s: any) => ({ ...s, [k]: v }));
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); setForm({}); } }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>{initial?.id ? "Edit Product" : "Add Product"}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name"><Input value={f.name ?? ""} onChange={(e) => setV("name", e.target.value)} /></Field>
          <Field label="Category">
            <Select value={f.category_id ?? ""} onValueChange={(v) => setV("category_id", v)}>
              <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>{cats.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="SKU"><Input value={f.sku ?? ""} onChange={(e) => setV("sku", e.target.value)} /></Field>
          <Field label="Barcode"><Input value={f.barcode ?? ""} onChange={(e) => setV("barcode", e.target.value)} /></Field>
          <Field label="Unit">
            <Select value={f.unit ?? "250g"} onValueChange={(v) => setV("unit", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="HSN (optional)"><Input value={f.hsn_code ?? ""} onChange={(e) => setV("hsn_code", e.target.value)} /></Field>
          <Field label="MRP"><Input type="number" value={f.mrp ?? ""} onChange={(e) => setV("mrp", e.target.value)} /></Field>
          <Field label="Selling Price"><Input type="number" value={f.selling_price ?? ""} onChange={(e) => setV("selling_price", e.target.value)} /></Field>
          <Field label="Purchase Price"><Input type="number" value={f.purchase_price ?? ""} onChange={(e) => setV("purchase_price", e.target.value)} /></Field>
          <Field label="Stock Qty"><Input type="number" value={f.stock_qty ?? ""} onChange={(e) => setV("stock_qty", e.target.value)} /></Field>
          <Field label="Low Stock Alert"><Input type="number" value={f.low_stock_alert ?? ""} onChange={(e) => setV("low_stock_alert", e.target.value)} /></Field>
          <Field label="Batch"><Input value={f.batch_number ?? ""} onChange={(e) => setV("batch_number", e.target.value)} /></Field>
          <Field label="Expiry (optional)"><Input type="date" value={f.expiry_date ?? ""} onChange={(e) => setV("expiry_date", e.target.value)} /></Field>
          <Field label="Image URL"><Input value={f.image_url ?? ""} onChange={(e) => setV("image_url", e.target.value)} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="surface-gold" onClick={() => onSave(f)}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CategoryDialog({ open, initial, cats, onClose, onSave, onDelete }: any) {
  const [form, setForm] = useState<any>({});
  const f = { ...initial, ...form };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); setForm({}); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Categories</DialogTitle></DialogHeader>
        <div className="space-y-2">
          {cats.map((c: any) => (
            <div key={c.id} className="flex items-center justify-between p-2 border rounded">
              <span>{c.name}</span>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" onClick={() => setForm(c)}><Edit2 className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" onClick={() => onDelete(c.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 pt-3 border-t">
          <Input placeholder="Category name" value={f.name ?? ""} onChange={(e) => setForm({ ...f, name: e.target.value })} />
          <Input placeholder="Sort order" type="number" value={f.sort_order ?? ""} onChange={(e) => setForm({ ...f, sort_order: e.target.value })} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { setForm({}); }}>Reset</Button>
          <Button className="surface-gold" onClick={() => onSave(f)}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: any) {
  return <div><Label className="text-xs">{label}</Label>{children}</div>;
}
