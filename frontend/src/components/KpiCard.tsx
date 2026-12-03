import { Card } from "./ui";

export function KpiCard({ label, value, tone = "navy" }: { label: string; value: number | string; tone?: "navy" | "brand" | "cyan" | "ok" | "warn" | "bad" }) {
  const c = { navy: "text-navy", brand: "text-brand", cyan: "text-cyan", ok: "text-ok", warn: "text-warn", bad: "text-bad" }[tone];
  return (
    <Card className="!p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-3xl font-bold ${c}`}>{value}</div>
    </Card>
  );
}
