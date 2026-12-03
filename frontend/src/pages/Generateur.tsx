import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { Check, Download, Pencil } from "lucide-react";
import { PVPreview } from "../components/PVPreview";
import { QualiteBadge, TypeBadge } from "../components/StatusBadge";
import { Alert, Badge, Button, Card, Input, Label, PageTitle, Pager, Select, Spinner } from "../components/ui";
import { useFetch } from "../hooks/useFetch";
import { api, download, errMsg } from "../services/api";
import { Diploma, Motif, Page, PVDoc, PVGroup } from "../types";

const STEPS = ["Type de PV", "Motif", "Filière et promotion", "Diplômes", "Informations Excel", "Compléments", "Aperçu", "Génération"];

export default function Generateur() {
  const loc = useLocation() as any;
  const preIds: string[] | undefined = loc.state?.ids;
  const [step, setStep] = useState(preIds?.length ? 5 : 1);
  const [types, setTypes] = useState<string[]>(["annulation", "reimpression"]);
  const [motif, setMotif] = useState<Motif | null>(null);
  const [code, setCode] = useState("");
  const [annee, setAnnee] = useState("");
  const [hidePV, setHidePV] = useState(true);
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<Record<string, Diploma>>({});
  const [datePv, setDatePv] = useState(new Date().toISOString().slice(0, 10));
  const [ville, setVille] = useState("Salé");
  const [groups, setGroups] = useState<PVGroup[] | null>(null);
  const [edits, setEdits] = useState<Record<string, string[]>>({});
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const [conf, setConf] = useState({ validation_manuelle: false, anomalies: false });
  const [docs, setDocs] = useState<PVDoc[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const motifs = useFetch<Motif[]>("/motifs");
  const facets = useFetch<any>("/diplomas/facets");
  const list = useFetch<Page<Diploma>>(step === 4 ? "/diplomas" : null,
    { motif_id: motif?.id, code: code || undefined, annee: annee || undefined, pv_existant: hidePV ? false : undefined, page, page_size: 50 });
  const rows = useMemo(() => Object.values(sel), [sel]);
  const ids = rows.map((r) => r.id);

  // Arrivée depuis la page Diplômes : on charge la sélection et on saute les étapes 2 à 4
  useEffect(() => {
    if (!preIds?.length) return;
    Promise.all(preIds.slice(0, 200).map((i) => api.get(`/diplomas/${i}`).then((r) => r.data as Diploma)))
      .then((ds) => setSel(Object.fromEntries(ds.map((d) => [d.id, d])))).catch((e) => setError(errMsg(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const body = () => ({ diploma_ids: ids, types, date_pv: datePv, ville });

  useEffect(() => {
    if (step !== 7) return;
    setBusy(true); setError(""); setGroups(null);
    api.post("/pv/preview", body()).then((r) => setGroups(r.data)).catch((e) => setError(errMsg(e))).finally(() => setBusy(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, datePv, ville]);

  async function patch(id: string, changes: any) {
    try { const r = await api.patch(`/diplomas/${id}`, changes); setSel((s) => ({ ...s, [id]: r.data })); setError(""); }
    catch (e) { setError(errMsg(e)); }
  }
  const toggleRow = (d: Diploma) => setSel((s) => { const n = { ...s }; if (n[d.id]) delete n[d.id]; else n[d.id] = d; return n; });
  const toggleType = (t: string) => setTypes((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));

  const results = (groups || []).flatMap((g) => Object.entries(g.pv).map(([t, r]) => ({ g, t, r })));
  const blocked = results.some((x) => x.r.erreurs?.length);
  const needsManual = results.some((x) => x.r.validation_requise && !x.r.modele_valide);
  const needsAnom = results.some((x) => x.r.incoherents);

  async function generate() {
    setBusy(true); setError("");
    try {
      const textes = Object.entries(edits).map(([k, corps]) => { const [g, t] = k.split(":"); return { groupe: Number(g), type: t, corps }; });
      const r = await api.post("/pv/generate", { ...body(), confirmations: conf, textes });
      setDocs(r.data);
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  const canNext = ({ 1: types.length > 0, 2: !!motif, 3: true, 4: rows.length > 0, 5: rows.length > 0, 6: true, 7: !!groups && !blocked, 8: false } as Record<number, boolean>)[step];

  return (
    <>
      <PageTitle title="Génération des PV" subtitle="Assistant en 8 étapes — contrôles côté serveur avant toute génération" />
      <ol className="mb-5 flex flex-wrap gap-2 text-xs">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex items-center gap-1 rounded-full px-3 py-1 ${i + 1 === step ? "bg-brand text-white" : i + 1 < step ? "bg-green-100 text-green-800" : "bg-slate-200 text-slate-600"}`}>
            {i + 1 < step ? <Check size={12} /> : i + 1}. {s}
          </li>
        ))}
      </ol>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}

      <Card>
        {step === 1 && (
          <div className="space-y-3"><h3 className="font-semibold text-navy">Quel(s) document(s) générer ?</h3>
            {[["annulation", "PV d'annulation"], ["reimpression", "PV de réimpression"]].map(([k, l]) => (
              <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={types.includes(k)} onChange={() => toggleType(k)} /> {l}</label>))}
            <p className="text-xs text-slate-500">Cochez les deux pour générer les deux PV en une seule opération.</p></div>
        )}
        {step === 2 && (
          <div><h3 className="mb-3 font-semibold text-navy">Motif administratif</h3>
            {!motifs.data ? <Spinner /> : (
              <div className="grid max-h-[420px] gap-2 overflow-y-auto md:grid-cols-2">
                {motifs.data.map((m) => (
                  <button key={m.id} onClick={() => setMotif(m)} className={`rounded-lg border p-3 text-left text-sm ${motif?.id === m.id ? "border-brand bg-blue-50" : "border-slate-200 hover:bg-slate-50"}`}>
                    <div className="flex justify-between"><span className="font-mono text-xs text-slate-500">{m.id}</span><span className="text-xs">{m.occurrences} diplôme(s)</span></div>
                    <div>{m.libelle_original}</div>{m.statut === "a_verifier" && <Badge tone="amber">Validation requise</Badge>}
                  </button>))}
              </div>)}
          </div>
        )}
        {step === 3 && (
          <div className="grid gap-4 md:grid-cols-2"><div className="md:col-span-2"><h3 className="font-semibold text-navy">Filière et promotion</h3><p className="text-xs text-slate-500">Laissez vide pour voir toutes les filières / années ; un PV distinct sera généré par filière et par année.</p></div>
            <div><Label>Filière</Label><Select className="w-full" value={code} onChange={(e) => setCode(e.target.value)}><option value="">Toutes</option>
              {(facets.data?.filieres || []).map((x: string[]) => <option key={x[0] || x[1]} value={x[0]}>{x[0]} — {x[1]}</option>)}</Select></div>
            <div><Label>Année de diplomation</Label><Select className="w-full" value={annee} onChange={(e) => setAnnee(e.target.value)}><option value="">Toutes</option>
              {(facets.data?.annees || []).map((a: string) => <option key={a}>{a}</option>)}</Select></div></div>
        )}
        {step === 4 && (
          <div><div className="mb-3 flex items-center justify-between"><h3 className="font-semibold text-navy">Sélection des diplômes — {rows.length} sélectionné(s)</h3>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={hidePV} onChange={(e) => { setHidePV(e.target.checked); setPage(1); }} /> Masquer ceux qui ont déjà un PV</label></div>
            {!list.data ? <Spinner /> : (<>
              <div className="mb-2"><Button size="sm" variant="secondary" onClick={() => setSel((s) => { const n = { ...s }; list.data!.items.forEach((d) => (n[d.id] = d)); return n; })}>Sélectionner la page</Button></div>
              <div className="overflow-x-auto"><table className="min-w-full text-sm"><thead className="text-left text-xs uppercase text-slate-500"><tr><th></th><th>Ancienne série</th><th>Nouvelle série</th><th>N° diplôme</th><th>Lauréat</th><th>Filière</th><th>Année</th><th>Qualité</th></tr></thead>
                <tbody className="divide-y">{list.data.items.map((d) => (
                  <tr key={d.id} className={sel[d.id] ? "bg-blue-50" : ""}><td><input type="checkbox" checked={!!sel[d.id]} onChange={() => toggleRow(d)} /></td>
                    <td className="font-mono">{d.ancienne_serie}</td><td className="font-mono">{d.nouvelle_serie || "—"}</td><td>{d.ancien_diplome}</td><td>{d.nom} {d.prenom}</td><td>{d.code_filiere}</td><td>{d.annee}</td><td><QualiteBadge statut={d.qualite.statut} /></td></tr>))}</tbody></table></div>
              <Pager page={page} pageSize={list.data.page_size} total={list.data.total} onChange={setPage} /></>)}
          </div>
        )}
        {step === 5 && <Recap rows={rows} ids={ids} />}
        {step === 6 && (
          <div><h3 className="mb-1 font-semibold text-navy">Compléter et contrôler</h3>
            <p className="mb-3 text-xs text-slate-500">Aucune série n'est inventée : une nouvelle série manquante doit être saisie ici (et reste unique). Le genre sert à écrire « lauréat » ou « lauréate ».</p>
            <div className="overflow-x-auto"><table className="min-w-full text-sm"><thead className="text-left text-xs uppercase text-slate-500"><tr><th>Ancienne série</th><th>Lauréat</th><th>Nouvelle série</th><th>Genre</th><th>Contrôles</th></tr></thead>
              <tbody className="divide-y">{rows.map((d) => (
                <tr key={d.id}><td className="py-1 font-mono">{d.ancienne_serie}</td><td>{d.nom} {d.prenom}</td>
                  <td><Input key={d.nouvelle_serie} className={`w-36 ${!d.nouvelle_serie ? "border-warn" : ""}`} defaultValue={d.nouvelle_serie} placeholder="à renseigner" onBlur={(e) => e.target.value !== d.nouvelle_serie && patch(d.id, { nouvelle_serie: e.target.value })} /></td>
                  <td><Select value={d.genre} onChange={(e) => patch(d.id, { genre: e.target.value })}><option value="">?</option><option value="F">Fille</option><option value="M">Garçon</option></Select>{d.genre_source === "deduit" && <span className="ml-1 text-xs text-slate-500">déduit</span>}</td>
                  <td><QualiteBadge statut={d.qualite.statut} /> {d.qualite.anomalies.map((a) => <div key={a.code + a.message} className="text-xs text-slate-500">{a.message}</div>)}</td></tr>))}</tbody></table></div></div>
        )}
        {step === 7 && (
          <div className="space-y-5"><div className="grid gap-3 md:grid-cols-4"><div><Label>Date de rédaction du PV</Label><Input type="date" value={datePv} onChange={(e) => setDatePv(e.target.value)} /></div>
            <div><Label>Ville</Label><Input value={ville} onChange={(e) => setVille(e.target.value)} /></div></div>
            {busy && <Spinner label="Calcul de l'aperçu…" />}
            {groups?.map((g) => Object.entries(g.pv).map(([t, r]) => {
              const key = `${g.index}:${t}`;
              return (
                <div key={key} className="rounded-xl border border-slate-200 p-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2"><TypeBadge type={t} /><Badge tone="blue">{g.nb} lauréat(s)</Badge><Badge>{g.nb === 1 ? "1 série" : `${g.nb} séries`}</Badge>
                    {r.validation_requise && !r.modele_valide && <Badge tone="amber">Modèle à valider</Badge>}</div>
                  {r.erreurs?.length ? <Alert>{r.erreurs.map((e, i) => <div key={i}>• {e}</div>)}</Alert> : r.contenu && (<>
                    {r.avertissements?.map((a, i) => <div key={i} className="mb-2"><Alert tone="amber">{a}</Alert></div>)}
                    <PVPreview contenu={r.contenu} corps={edits[key]} editable={editing[key]} onCorpsChange={(c) => setEdits({ ...edits, [key]: c })} />
                    <div className="mt-2 flex gap-2"><Button size="sm" variant="secondary" onClick={() => { setEditing({ ...editing, [key]: !editing[key] }); if (!edits[key]) setEdits({ ...edits, [key]: [...r.contenu!.corps] }); }}><Pencil size={14} /> {editing[key] ? "Terminer" : "Modifier le texte"}</Button>
                      {edits[key] && <Button size="sm" variant="ghost" onClick={() => { const e = { ...edits }; delete e[key]; setEdits(e); }}>Revenir au modèle</Button>}</div></>)}
                </div>);
            }))}
          </div>
        )}
        {step === 8 && (
          <div className="space-y-4"><h3 className="font-semibold text-navy">Validation et génération Word</h3>
            {!docs && (<>
              <p className="text-sm">{results.length} document(s) seront générés pour {rows.length} diplôme(s). Chaque génération est tracée (utilisateur, date, motif, séries, version du modèle).</p>
              {needsManual && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={conf.validation_manuelle} onChange={(e) => setConf({ ...conf, validation_manuelle: e.target.checked })} /> Je confirme avoir vérifié administrativement le texte de ce modèle (validation manuelle requise).</label>}
              {needsAnom && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={conf.anomalies} onChange={(e) => setConf({ ...conf, anomalies: e.target.checked })} /> Je confirme avoir examiné les anomalies « incohérent » de ces dossiers.</label>}
              <Button disabled={busy || blocked || (needsManual && !conf.validation_manuelle) || (needsAnom && !conf.anomalies)} onClick={generate}>{busy ? "Génération…" : "Générer les PV Word (.docx)"}</Button></>)}
            {docs && (<div className="space-y-2"><Alert tone="green">{docs.length} PV généré(s).</Alert>
              {docs.map((d) => (<div key={d.id} className="flex items-center justify-between rounded-lg border p-3 text-sm"><div><TypeBadge type={d.type} /> <span className="ml-2 font-mono text-xs">{d.reference}</span><div className="text-xs text-slate-500">{d.series_anciennes.join(", ")}</div></div>
                <Button size="sm" variant="secondary" onClick={() => download(`/documents/${d.id}/download`, `${d.reference}.docx`)}><Download size={14} /> Word</Button></div>))}
              {docs.length > 1 && <Button onClick={() => download("/documents/zip", "PV_diplomaflow.zip", "post", { ids: docs.map((d) => d.id) })}><Download size={14} /> Tout télécharger (ZIP)</Button>}</div>)}
          </div>
        )}
      </Card>

      {!docs && (
        <div className="mt-4 flex justify-between">
          <Button variant="secondary" disabled={step === 1 || (!!preIds?.length && step === 5)} onClick={() => setStep(step - 1)}>Retour</Button>
          {step < 8 && <Button disabled={!canNext} onClick={() => setStep(step + 1)}>{step === 7 ? "Valider" : "Suivant"}</Button>}
        </div>
      )}
    </>
  );
}

function Recap({ rows, ids }: { rows: Diploma[]; ids: string[] }) {
  const [groups, setGroups] = useState<any[]>([]);
  useEffect(() => { if (ids.length) api.post("/pv/groups", { diploma_ids: ids }).then((r) => setGroups(r.data)).catch(() => setGroups([])); }, [ids.join(",")]); // eslint-disable-line
  return (
    <div className="space-y-4"><h3 className="font-semibold text-navy">Informations récupérées depuis Excel</h3>
      <div className="flex flex-wrap gap-2 text-sm"><Badge tone="blue">{rows.length === 1 ? "Un lauréat" : `${rows.length} lauréats`}</Badge><Badge tone="cyan">{rows.length === 1 ? "Une série" : `${rows.length} séries`}</Badge></div>
      <div className="overflow-x-auto"><table className="min-w-full text-sm"><thead className="text-left text-xs uppercase text-slate-500"><tr><th>Ancienne série</th><th>Nouvelle série</th><th>N° diplôme</th><th>Lauréat</th><th>Filière</th><th>Année</th><th>Motif</th></tr></thead>
        <tbody className="divide-y">{rows.map((d) => (<tr key={d.id}><td className="font-mono">{d.ancienne_serie}</td><td className="font-mono">{d.nouvelle_serie || "—"}</td><td>{d.ancien_diplome}</td><td>{d.nom} {d.prenom}</td><td>{d.code_filiere}</td><td>{d.annee}</td><td className="max-w-xs truncate">{d.motif_original}</td></tr>))}</tbody></table></div>
      <div><h4 className="mb-1 text-sm font-semibold">PV proposés (regroupements compatibles)</h4>
        {groups.map((g, i) => <div key={i} className="text-sm">• PV {i + 1} : {g.nb} lauréat(s) — {g.series.join(", ")}</div>)}
        {groups.length > 1 && <p className="mt-1 text-xs text-slate-500">Les diplômes de motifs, filières ou années différents ne sont jamais regroupés.</p>}</div>
    </div>
  );
}
