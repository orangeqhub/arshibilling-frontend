export const inr = (n: number | string | null | undefined) => {
  const v = Number(n ?? 0);
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(v);
};
export const num = (n: number | string | null | undefined) => Number(n ?? 0);

export function billNumber(d = new Date(), seq = Math.floor(Math.random() * 9000) + 1000) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `ARSHI-${yyyy}${mm}${dd}-${seq}`;
}

export function fmtDateTime(d: Date | string | null | undefined) {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d) : d;
  if (!x || isNaN(x.getTime())) return "—";
  return x.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}
