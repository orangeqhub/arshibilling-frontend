/**
 * Settings Session Items Route
 * Page to map products to specific sessions (Morning, Afternoon, Evening).
 * Built for Arshi Billing Frontend.
 */

import { useEffect, useState } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db as supabase } from "@/lib/local-db";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/settings/session-items")({
  component: SessionItemsPage,
});

type Product = {
  id: string;
  name: string;
  selling_price: number;
};

type Session = {
  id: number;
  name: string;
};

function SessionItemsPage() {
  const { role, session: authSession } = useAuth();
  const qc = useQueryClient();
  
  // Default selected session is 1 (Morning)
  const [selectedSessionId, setSelectedSessionId] = useState<string>("1");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);


  // Authorization restriction: only admins allowed
  if (role && role !== "admin") {
    return <Navigate to="/billing" />;
  }

  // Query all active products in inventory
  const { data: products = [] } = useQuery({
    queryKey: ["active-products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").eq("active", true).order("name");
      if (error) throw error;
      return data as Product[];
    },
  });

  // Query all available sessions from the GET /api/sessions API
  const { data: sessions = [] } = useQuery({
    queryKey: ["sessions"],
    queryFn: async () => {
      const apiBase = (import.meta.env.VITE_API_URL) || "http://localhost:5000/api";
      const token = authSession?.access_token;
      
      try {
        const res = await fetch(`${apiBase}/sessions`, {
          headers: {
            "Authorization": token ? `Bearer ${token}` : "",
          },
        });
        if (res.ok) {
          return (await res.json()) as Session[];
        }
      } catch (e) {
        console.warn("REST API failed, falling back to local DB", e);
      }

      // Fallback: Query via local-db shim
      const { data, error } = await supabase.from("sessions").select("*").order("id");
      if (error || !data || data.length === 0) {
        return [
          { id: 1, name: "Morning" },
          { id: 2, name: "Afternoon" },
          { id: 3, name: "Evening" }
        ] as Session[];
      }
      return data as Session[];
    },
  });

  // Load mapped products for the selected session
  const loadExisting = async () => {
    if (!selectedSessionId) return;
    const apiBase = (import.meta.env.VITE_API_URL) || "http://localhost:5000/api";
    const token = authSession?.access_token;
    
    try {
      const res = await fetch(`${apiBase}/session-items/${selectedSessionId}`, {
        headers: {
          "Authorization": token ? `Bearer ${token}` : "",
        },
      });
      if (res.ok) {
        const data = await res.json();
        const ids = data.map((item: any) => String(item.id));
        setSelectedProductIds(ids);
        toast.success("Loaded existing configuration");
        return;
      }
    } catch (err: any) {
      console.warn("REST API failed, falling back to local DB query", err);
    }

    // Fallback: Query session_items table via local-db query
    const { data: mappings, error } = await supabase
      .from("session_items")
      .select("*")
      .eq("session_id", Number(selectedSessionId))
      .order("sort_order");

    if (error) {
      toast.error(error.message || "Failed to load session items");
      return;
    }

    const ids = mappings.map((m: any) => String(m.product_id));
    setSelectedProductIds(ids);
    toast.success("Loaded existing configuration");
  };

  // Automatically refresh products when session changes
  useEffect(() => {
    loadExisting();
  }, [selectedSessionId]);

  const saveProducts = async (newProductIds: string[]) => {
    const apiBase = (import.meta.env.VITE_API_URL) || "http://localhost:5000/api";
    const token = authSession?.access_token;

    try {
      const res = await fetch(`${apiBase}/session-items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify({
          sessionId: Number(selectedSessionId),
          products: newProductIds.map(Number),
        }),
      });

      if (res.ok) {
        const resData = await res.json();
        if (resData.success) {
          qc.invalidateQueries({ queryKey: ["session-items", selectedSessionId] });
          return;
        }
      }
    } catch (err: any) {
      console.warn("REST API failed, falling back to direct DB queries", err);
    }

    // Fallback: Write using direct DB queries via local-db client
    try {
      // Step 1: Delete existing mappings
      const { error: delErr } = await supabase
        .from("session_items")
        .delete()
        .eq("session_id", Number(selectedSessionId));

      if (delErr) throw delErr;

      // Step 2: Insert new mappings
      if (newProductIds.length > 0) {
        const rowsToInsert = newProductIds.map((prodId, index) => ({
          session_id: Number(selectedSessionId),
          product_id: Number(prodId),
          sort_order: index,
        }));
        
        const { error: insErr } = await supabase
          .from("session_items")
          .insert(rowsToInsert);

        if (insErr) throw insErr;
      }

      qc.invalidateQueries({ queryKey: ["session-items", selectedSessionId] });
    } catch (err: any) {
      toast.error(err.message || "Error saving session items");
    }
  };

  // Handler to toggle product selection with validation
  const toggleProduct = (productId: string) => {
    let nextProductIds = [];
    if (selectedProductIds.includes(productId)) {
      nextProductIds = selectedProductIds.filter((id) => id !== productId);
    } else {
      // Business Rule check: Max 15 items allowed
      if (selectedProductIds.length >= 15) {
        toast.error("Maximum 15 Quick Items allowed.");
        return;
      }
      nextProductIds = [...selectedProductIds, productId];
    }
    setSelectedProductIds(nextProductIds);
    saveProducts(nextProductIds);
  };

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-3xl">Session Items</h1>
        <p className="text-sm text-muted-foreground mt-1">Configure quick-access items for billing counters based on sessions.</p>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="w-full sm:w-72">
            <Label className="text-xs font-semibold mb-1 block">Select Session</Label>
            <Select value={selectedSessionId} onValueChange={setSelectedSessionId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a session" />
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

        {selectedProductIds.length > 15 && (
          <div className="text-destructive text-sm font-semibold mt-2 animate-pulse">
            Maximum 15 Quick Items allowed.
          </div>
        )}
      </Card>

      <Card className="p-5 animate-in fade-in-50 duration-300">
        <div className="flex items-center justify-between pb-3 border-b mb-4">
          <h2 className="font-display text-xl">All Products</h2>
          <div className="text-xs text-muted-foreground font-medium">
            Selected: <span className="font-bold text-foreground">{selectedProductIds.length}</span> / 15
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {products.map((p) => {
            const isChecked = selectedProductIds.includes(String(p.id));
            return (
              <div
                key={p.id}
                onClick={() => toggleProduct(String(p.id))}
                className="flex items-center gap-3 p-3 border rounded-xl cursor-pointer hover:border-gold hover:shadow-luxury transition bg-card hover:bg-secondary/10"
              >
                <Checkbox
                  id={`prod-${p.id}`}
                  checked={isChecked}
                  onCheckedChange={() => {}} // Managed by outer div click handler
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{p.name}</div>
                  <div className="text-xs text-muted-foreground font-semibold">
                    {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(p.selling_price)}
                  </div>
                </div>
              </div>
            );
          })}
          {products.length === 0 && (
            <div className="col-span-full py-10 text-center text-muted-foreground text-sm">
              No active products available.
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
