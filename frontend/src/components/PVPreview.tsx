import { PVContenu } from "../types";
import { Textarea } from "./ui";

interface Props { contenu: PVContenu; corps?: string[]; editable?: boolean; onCorpsChange?: (c: string[]) => void }

/** Aperçu A4 d'un PV : mêmes blocs que le document Word généré (le Word reste la référence). */
export function PVPreview({ contenu, corps, editable, onCorpsChange }: Props) {
  const body = corps || contenu.corps;
  return (
    <div className="a4 mx-auto bg-white px-14 py-10 shadow-card ring-1 ring-slate-200 text-[13px] leading-relaxed" style={{ fontFamily: "'Times New Roman', serif" }}>
      <div className="mb-10 flex items-center gap-3 border-b pb-3">
        <div className="flex h-12 w-12 items-center justify-center rounded bg-navy text-xs font-bold text-white">UIR</div>
        <div className="text-xs"><div className="font-bold text-navy">Université Internationale de Rabat</div><div className="text-slate-500">THE INNOVATIVE UNIVERSITY</div></div>
      </div>
      <h2 className="text-center text-lg font-bold">{contenu.titre}</h2>
      {contenu.entete.map((h, i) => <p key={i} className="text-center text-base font-bold">{h}</p>)}
      <div className="mt-8 space-y-4 text-justify">
        {body.map((p, i) => editable
          ? <Textarea key={i} rows={4} value={p} onChange={(e) => { const c = [...body]; c[i] = e.target.value; onCorpsChange?.(c); }} />
          : <p key={i}>{p}</p>)}
      </div>
      <p className="mt-10 text-right">{contenu.ligne_date}</p>
      <div className="mt-8 grid grid-cols-2 gap-6">
        {contenu.signataires.map((s, i) => (
          <div key={i} className={i === 0 ? "text-left" : "text-right"}><div>{s.nom}</div><div>{s.fonction}</div></div>
        ))}
      </div>
    </div>
  );
}
