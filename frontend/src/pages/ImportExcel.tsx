import { DragEvent, useRef, useState } from "react";
import { UploadCloud } from "lucide-react";
import { Alert, Badge, Button, Card, Label, PageTitle, Select, Spinner } from "../components/ui";
import { QualiteBadge } from "../components/StatusBadge";
import { api, errMsg } from "../services/api";

export default function ImportExcel() {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [prev, setPrev] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [conflict, setConflict] = useState("ignorer");

  async function upload(file?: File) {
    if (!file) return;
    setError(""); setResult(null); setPrev(null); setBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    try { setPrev((await api.post("/imports/preview", fd)).data); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }
  async function confirm() {
    setBusy(true); setError("");
    try { setResult((await api.post(`/imports/${prev.import_id}/confirm`, { on_conflict: conflict })).data); setPrev(null); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files[0]); };
  const r = prev?.rapport;

  return (
    <>
      <PageTitle title="Importation Excel" subtitle="Aperçu et contrôles avant toute insertion en base" />
      {!prev && (
        <Card>
          <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
            onClick={() => input.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed py-14 ${drag ? "border-brand bg-blue-50" : "border-slate-300"}`}>
            <UploadCloud size={40} className="text-brand" />
            <p className="mt-2 font-medium text-navy">Glissez le fichier Excel ici ou cliquez pour choisir</p>
            <p className="text-xs text-slate-500">Formats : .xlsx, .xlsm — 10 Mo maximum. Les numéros de série restent des textes (zéros initiaux conservés).</p>
            <input ref={input} type="file" accept=".xlsx,.xlsm" hidden onChange={(e) => upload(e.target.files?.[0])} />
          </div>
          {busy && <Spinner label="Analyse du fichier…" />}
        </Card>
      )}
      {error && <div className="mt-4"><Alert>{error}</Alert></div>}
      {result && (
        <div className="mt-4"><Alert tone="green">Import terminé : {result.inseres} diplôme(s) inséré(s), {result.mis_a_jour} mis à jour, {result.ignores} ignoré(s).</Alert></div>
      )}
      {prev && (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><div className="font-semibold text-navy">{prev.filename}</div><div className="text-xs text-slate-500">Feuille « {prev.sheet} » — {r.total} ligne(s) détectée(s)</div></div>
              <div className="flex items-end gap-3">
                <div><Label>Si la série existe déjà en base</Label>
                  <Select value={conflict} onChange={(e) => setConflict(e.target.value)}><option value="ignorer">Ignorer (ne rien écraser)</option><option value="mettre_a_jour">Mettre à jour (confirmation)</option></Select></div>
                <Button variant="secondary" onClick={() => setPrev(null)}>Annuler</Button>
                <Button disabled={busy || !!r.colonnes_manquantes.length} onClick={confirm}>Confirmer l'import</Button>
              </div>
            </div>
          </Card>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card><h3 className="mb-2 font-semibold text-navy">Rapport</h3>
              <ul className="space-y-1 text-sm">
                <li>Nouvelles lignes : <b>{r.nouvelles_lignes}</b></li>
                <li>Déjà en base : <b>{r.deja_en_base.length}</b></li>
                <li>Doublons dans le fichier : <b className={r.doublons_dans_fichier.length ? "text-bad" : ""}>{r.doublons_dans_fichier.length}</b></li>
                <li>Sans motif : <b>{r.sans_motif}</b></li>
                <li>Sans nouvelle série : <b className={r.sans_nouvelle_serie ? "text-warn" : ""}>{r.sans_nouvelle_serie}</b></li>
                <li>Motifs inconnus : <b>{Object.keys(r.motifs_inconnus).length}</b></li>
              </ul>
              <div className="mt-3 flex flex-wrap gap-1">{Object.entries(r.qualite).map(([k, v]) => <span key={k}><QualiteBadge statut={k} /> {String(v)} </span>)}</div>
              {!!r.colonnes_manquantes.length && <div className="mt-3"><Alert>Colonnes obligatoires non trouvées : {r.colonnes_manquantes.join(", ")}</Alert></div>}
            </Card>
            <Card className="lg:col-span-2"><h3 className="mb-2 font-semibold text-navy">Correspondance des colonnes</h3>
              <div className="flex flex-wrap gap-2 text-xs">{Object.entries(prev.mapping).map(([k, v]) => <Badge key={k} tone="blue">{k} ← {String(v)}</Badge>)}</div>
              {!!Object.keys(r.motifs_inconnus).length && <div className="mt-3"><Alert tone="amber">Motifs absents de la bibliothèque : {Object.keys(r.motifs_inconnus).join(" | ")}</Alert></div>}
            </Card>
          </div>
          <Card><h3 className="mb-2 font-semibold text-navy">Aperçu (50 premières lignes)</h3>
            <div className="overflow-x-auto"><table className="min-w-full text-xs"><thead className="text-left uppercase text-slate-500"><tr>
              <th className="px-2 py-1">Ancienne série</th><th>Nouvelle série</th><th>N° diplôme</th><th>Lauréat</th><th>Filière</th><th>Année</th><th>Motif</th><th>Qualité</th></tr></thead>
              <tbody className="divide-y">{prev.apercu.map((x: any) => (
                <tr key={x.source_row}><td className="px-2 py-1 font-mono">{x.ancienne_serie}</td><td className="font-mono">{x.nouvelle_serie || "—"}</td><td>{x.ancien_diplome}</td>
                  <td>{x.nom} {x.prenom}</td><td>{x.code_filiere || x.filiere}</td><td>{x.annee}</td><td className="max-w-xs truncate" title={x.motif_original}>{x.motif_original || "—"}</td>
                  <td><QualiteBadge statut={x.qualite.statut} /></td></tr>))}</tbody></table></div>
          </Card>
        </div>
      )}
    </>
  );
}
