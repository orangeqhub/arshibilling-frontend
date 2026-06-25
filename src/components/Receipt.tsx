import { useQuery } from "@tanstack/react-query";
import { db as supabase } from "@/lib/local-db";
import { inr, fmtDateTime } from "@/lib/format";
import { ArshiLogo } from "@/components/ArshiLogo";

export function printReceipt() {
  window.print();
}

export type ReceiptBill = {
  bill_number: string;
  created_at: string;
  subtotal: number; discount: number; round_off: number; grand_total: number;
  payment_method: string; payment_details: any;
  created_by_name?: string | null;
  items: { product_name: string; unit: string | null; qty: number; rate: number; discount: number; amount: number }[];
};

export function Receipt({ bill }: { bill: ReceiptBill }) {
  const { data: settings } = useQuery({
    queryKey: ["settings", "store"],
    queryFn: async () => {
      const { data } = await supabase.from("settings").select("value").eq("key", "store").maybeSingle();
      return data?.value as any;
    },
  });
  const store = settings ?? { store_name: "Arshi Naturals", tagline: "Pure Taste • Traditional Goodness • Naturally Made" };
  const size = store.receipt_size || "80mm";
  const widthClass = size === "58mm" ? "w-[58mm]" : size === "A4" ? "w-[210mm]" : "w-[80mm]";

  return (
    <div id="receipt-print" className={`mx-auto bg-white text-black ${widthClass} p-3 font-mono text-[12px]`}>
      <div className="text-center mb-2">
        <div className="flex justify-center mb-1"><ArshiLogo size={48} /></div>
        <div className="font-bold text-base">{store.store_name}</div>
        <div className="text-[10px]">{store.tagline}</div>
        {store.phone && <div className="text-[10px]">{store.phone}</div>}
        {store.address && <div className="text-[10px]">{store.address}</div>}
        {store.gst_enabled && store.gst_number && <div className="text-[10px]">GSTIN: {store.gst_number}</div>}
      </div>
      <div className="border-t border-b border-dashed border-black py-1 text-[11px]">
        <div className="flex justify-between"><span>Bill:</span><span className="font-bold">{bill.bill_number}</span></div>
        <div className="flex justify-between"><span>Date:</span><span>{fmtDateTime(bill.created_at)}</span></div>
        {bill.created_by_name && <div className="flex justify-between"><span>By:</span><span>{bill.created_by_name}</span></div>}
      </div>
      <table className="w-full text-[11px] mt-1">
        <thead>
          <tr className="border-b border-dashed border-black">
            <th className="text-left" style={{ width: "40%" }}>Item</th>
            <th className="text-right" style={{ width: "15%" }}>Qty</th>
            <th className="text-right" style={{ width: "22%" }}>Rate</th>
            <th className="text-right" style={{ width: "23%" }}>Amt</th>
          </tr>
        </thead>
        <tbody>
          {bill.items.map((it, i) => (
            <tr key={i} className="border-b border-dotted border-gray-100">
              <td colSpan={4} className="py-1">
                <div style={{ wordBreak: "break-word" }}>
                  {it.product_name}{it.unit ? ` (${it.unit})` : ""}
                </div>
                <div className="flex mt-0.5">
                  <div style={{ width: "40%" }}></div>
                  <div className="text-right" style={{ width: "15%" }}>{it.qty}</div>
                  <div className="text-right" style={{ width: "22%" }}>{Number(it.rate).toFixed(2)}</div>
                  <div className="text-right" style={{ width: "23%" }}>{Number(it.amount).toFixed(2)}</div>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-t border-dashed border-black mt-1 pt-1 text-[11px]">
        <Row l="Subtotal" v={inr(bill.subtotal)} />
        {bill.discount > 0 && <Row l="Discount" v={`− ${inr(bill.discount)}`} />}
        {bill.round_off !== 0 && <Row l="Round off" v={`${bill.round_off > 0 ? "+" : ""}${inr(bill.round_off)}`} />}
        <div className="flex justify-between font-bold text-[13px] border-t border-black mt-1 pt-1">
          <span>TOTAL</span><span>{inr(bill.grand_total)}</span>
        </div>
        <Row l="Payment" v={bill.payment_method} />
        {bill.payment_method === "Mixed" && bill.payment_details && (
          <div className="text-[10px] text-gray-700">
            Cash {inr(bill.payment_details.cash)} • UPI {inr(bill.payment_details.upi)} • Card {inr(bill.payment_details.card)}
          </div>
        )}
      </div>
      <div className="text-center text-[11px] mt-3 border-t border-dashed border-black pt-2">
        <div className="font-semibold">Thank you for choosing Arshi Naturals</div>
        <div className="text-[10px]">Pure • Traditional • Naturally Made</div>
      </div>

      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #receipt-print, #receipt-print * { visibility: visible !important; }
          #receipt-print { position: absolute; left: 0; top: 0; margin: 0 !important; }
        }
      `}</style>
    </div>
  );
}

function Row({ l, v }: { l: string; v: string }) {
  return <div className="flex justify-between"><span>{l}</span><span>{v}</span></div>;
}
