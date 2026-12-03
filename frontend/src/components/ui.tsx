// Composants de base dans le style shadcn/ui (variantes + utilitaire cn), sans dépendance supplémentaire.
import React from "react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { X } from "lucide-react";

export const cn = (...a: any[]) => twMerge(clsx(a));

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md";
};
export function Button({ variant = "primary", size = "md", className, ...p }: BtnProps) {
  const v = {
    primary: "bg-brand text-white hover:bg-blue-700",
    secondary: "bg-white text-navy border border-slate-300 hover:bg-slate-50",
    ghost: "text-navy hover:bg-slate-100",
    danger: "bg-bad text-white hover:bg-red-700",
  }[variant];
  return (
    <button
      {...p}
      className={cn("inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors",
        "disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-brand/40",
        size === "sm" ? "px-3 py-1.5 text-sm" : "px-4 py-2 text-sm", v, className)}
    />
  );
}

export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={cn("bg-white rounded-xl shadow-card p-5 fade-in", className)} />;
}

export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn("w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40", p.className)} />;
}

export function Select(p: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cn("rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40", p.className)} />;
}

export function Textarea(p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cn("w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40", p.className)} />;
}

export function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs font-semibold text-slate-600 mb-1">{children}</label>;
}

export function Badge({ tone = "gray", children }: { tone?: "gray" | "green" | "amber" | "red" | "blue" | "cyan"; children: React.ReactNode }) {
  const t = {
    gray: "bg-slate-100 text-slate-700", green: "bg-green-100 text-green-800", amber: "bg-amber-100 text-amber-800",
    red: "bg-red-100 text-red-800", blue: "bg-blue-100 text-blue-800", cyan: "bg-cyan-100 text-cyan-800",
  }[tone];
  return <span className={cn("inline-block rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", t)}>{children}</span>;
}

export function Modal({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy/50 p-4" onClick={onClose}>
      <div className={cn("mt-10 w-full rounded-xl bg-white shadow-xl fade-in", wide ? "max-w-5xl" : "max-w-xl")} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h3 className="font-semibold text-navy">{title}</h3>
          <button onClick={onClose} aria-label="Fermer" className="rounded p-1 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Alert({ tone = "red", children }: { tone?: "red" | "amber" | "green" | "blue"; children: React.ReactNode }) {
  const t = { red: "bg-red-50 text-red-800 border-red-200", amber: "bg-amber-50 text-amber-900 border-amber-200",
    green: "bg-green-50 text-green-800 border-green-200", blue: "bg-blue-50 text-blue-800 border-blue-200" }[tone];
  return <div className={cn("rounded-lg border px-4 py-3 text-sm", t)}>{children}</div>;
}

export function Spinner({ label = "Chargement…" }: { label?: string }) {
  return <div className="py-8 text-center text-sm text-slate-500 animate-pulse">{label}</div>;
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="py-10 text-center text-sm text-slate-500">{children}</div>;
}
export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-navy">{title}</h1>{subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}</div>
      <div className="flex gap-2">{actions}</div>
    </div>
  );
}
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="mb-4 flex gap-1 border-b">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)}
          className={cn("px-4 py-2 text-sm font-medium -mb-px border-b-2", value === t.id ? "border-brand text-brand" : "border-transparent text-slate-500 hover:text-navy")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
export function Pager({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
      <span>{total} résultat(s)</span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>Précédent</Button>
        <span>Page {page} / {pages}</span>
        <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>Suivant</Button>
      </div>
    </div>
  );
}
