import { useEffect, useState } from "react";
import { Alert, Badge, Button, Card, Input, Label, Modal, PageTitle, Spinner, Tabs, Textarea } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useFetch } from "../hooks/useFetch";
import { api, errMsg } from "../services/api";
import { Motif, TemplateBlock } from "../types";

const VARS = "SERIE_ANCIENNE, SERIES_ANCIENNES, SERIES_NOUVELLES, NUMEROS_DIPLOMES, NOUVEAUX_NUMEROS_DIPLOMES, FILIERE, FILIERE_TXT, CODE_FILIERE, PROGRAMME, ANNEE, SESSION, DATE_JURY, DATE_EDITION, PROMOTION, ACTION_CORRECTION, LE_LAUREAT, DU_LAUREAT, LAUREAT, VILLE, DATE_PV";
type Tab = "tous" | "annulation" | "reimpression" | "verifier";

export default function Motifs() {
  const { data, loading, error, reload } = useFetch<Motif[]>("/motifs");
  const [tab, setTab] = useState<Tab>("tous");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const rows = (data || []).filter((m) => (tab !== "verifier" || m.statut === "a_verifier") &&
    (!q || m.libelle_original.toLowerCase().includes(q.toLowerCase()) || m.categorie.toLowerCase().includes(q.toLowerCase())));
  const cell = (m: Motif, t: "annulation" | "reimpression") => {
    const s = m.modeles?.[t];
    return !s ? <Badge>—</Badge> : s.valide ? <Badge tone="green">v{s.version} validé</Badge> : <Badge tone="amber">v{s.version} à valider</Badge>;
  };
  return (
    <>
      <PageTitle title="Motifs d'annulation" subtitle="Bibliothèque des 39 motifs et de leurs modèles rédactionnels" />
      <Card>
        <Tabs<Tab> tabs={[{ id: "tous", label: "Tous les motifs" }, { id: "annulation", label: "Annulation" }, { id: "reimpression", label: "Réimpression" }, { id: "verifier", label: "À valider" }]} value={tab} onChange={setTab} />
        <div className="mb-3 max-w-sm"><Input placeholder="Rechercher un motif ou une catégorie…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {error && <Alert>{error}</Alert>}
        {loading && !data ? <Spinner /> : (
          <div className="overflow-x-auto"><table className="min-w-full text-sm"><thead className="text-left text-xs uppercase text-slate-500"><tr>
            <th className="py-2">ID</th><th>Libellé officiel</th><th>Catégorie</th><th>Occurrences</th>{tab !== "reimpression" && <th>Annulation</th>}{tab !== "annulation" && <th>Réimpression</th>}<th>Validation</th><th></th></tr></thead>
            <tbody className="divide-y">{rows.map((m) => (
              <tr key={m.id} className="hover:bg-slate-50"><td className="py-2 font-mono text-xs">{m.id}</td><td className="max-w-md">{m.libelle_original}</td>
                <td><Badge tone="blue">{m.categorie}</Badge></td><td>{m.occurrences}</td>
                {tab !== "reimpression" && <td>{cell(m, "annulation")}</td>}{tab !== "annulation" && <td>{cell(m, "reimpression")}</td>}
                <td>{m.statut === "valide" ? <Badge tone="green">Validé</Badge> : <Badge tone="amber">À vérifier</Badge>}</td>
                <td><Button size="sm" variant="secondary" onClick={() => setOpen(m.id)}>Ouvrir</Button></td></tr>))}</tbody></table></div>
        )}
      </Card>
      {open && <MotifDetail id={open} onClose={() => { setOpen(null); reload(); }} />}
    </>
  );
}

function MotifDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { can } = useAuth();
  const { data, reload } = useFetch<any>(`/motifs/${id}`);
  const [t, setT] = useState<"annulation" | "reimpression">("annulation");
  const [form, setForm] = useState<TemplateBlock | null>(null);
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState<{ tone: "green" | "red"; text: string } | null>(null);
  const admin = can("administrateur");
  useEffect(() => { if (data) setForm(data.modeles[t].contenu); setMsg(null); }, [data, t]);

  async function save() {
    if (!form) return;
    try {
      const changes: any = { texte_singulier: form.texte_singulier, texte_pluriel: form.texte_pluriel, validation_requise: form.validation_requise };
      if (t === "reimpression") changes.action_correction = form.action_correction || null;
      await api.put(`/templates/motif/${id}/${t}`, { changes, commentaire: comment });
      setMsg({ tone: "green", text: "Nouvelle version enregistrée." }); setComment(""); reload();
    } catch (e) { setMsg({ tone: "red", text: errMsg(e) }); }
  }
  async function validate() {
    try { await api.post(`/templates/motif/${id}/${t}/validate`); setMsg({ tone: "green", text: "Modèle validé." }); reload(); }
    catch (e) { setMsg({ tone: "red", text: errMsg(e) }); }
  }
  const tpl = data?.modeles?.[t];
  return (
    <Modal open title={data ? `${data.id} — ${data.libelle_original}` : "Chargement…"} onClose={onClose} wide>
      {!data || !form ? <Spinner /> : (
        <div className="space-y-4">
          {data.note_validation && <Alert tone="amber">{data.note_validation}</Alert>}
          <Tabs<"annulation" | "reimpression"> tabs={[{ id: "annulation", label: "PV d'annulation" }, { id: "reimpression", label: "PV de réimpression" }]} value={t} onChange={setT} />
          <div className="flex items-center gap-2 text-sm">Version active : <Badge tone="blue">v{tpl.version}</Badge>{tpl.valide ? <Badge tone="green">Validé</Badge> : <Badge tone="amber">Brouillon — validation requise</Badge>}</div>
          <div><Label>Texte — un seul lauréat</Label><Textarea rows={5} disabled={!admin} value={form.texte_singulier} onChange={(e) => setForm({ ...form, texte_singulier: e.target.value })} /></div>
          <div><Label>Texte — plusieurs lauréats</Label><Textarea rows={5} disabled={!admin} value={form.texte_pluriel} onChange={(e) => setForm({ ...form, texte_pluriel: e.target.value })} /></div>
          {t === "reimpression" && <div><Label>Action de correction (laisser vide si simple réimpression)</Label><Input disabled={!admin} value={form.action_correction || ""} onChange={(e) => setForm({ ...form, action_correction: e.target.value })} /></div>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!admin} checked={form.validation_requise} onChange={(e) => setForm({ ...form, validation_requise: e.target.checked })} /> Validation administrative requise avant génération définitive</label>
          <div className="text-xs text-slate-500">Champs obligatoires : {form.champs_obligatoires.join(", ")}.<br />Variables autorisées : <span className="font-mono">{VARS}</span></div>
          {admin && <div><Label>Commentaire de version</Label><Input value={comment} onChange={(e) => setComment(e.target.value)} /></div>}
          {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
          {admin && <div className="flex gap-2"><Button onClick={save}>Enregistrer une nouvelle version</Button>{!tpl.valide && <Button variant="secondary" onClick={validate}>Valider cette version</Button>}</div>}
          {!admin && <p className="text-xs text-slate-500">Lecture seule : seul un administrateur peut modifier les modèles.</p>}
          <details><summary className="cursor-pointer text-sm font-medium text-navy">Historique des versions</summary>
            <table className="mt-2 w-full text-xs"><tbody className="divide-y">{data.versions[t].map((v: any) => (
              <tr key={v.version}><td className="py-1">v{v.version}{v.actif && " (active)"}</td><td>{v.cree_par}</td><td>{v.cree_le}</td><td>{v.commentaire}</td></tr>))}</tbody></table></details>
        </div>
      )}
    </Modal>
  );
}
