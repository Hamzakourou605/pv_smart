import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ColumnDef, RowSelectionState } from "@tanstack/react-table";
import { Download, FileText, Search } from "lucide-react";
import { DataTable } from "../components/DataTable";
import { DossierBadge, QualiteBadge } from "../components/StatusBadge";
import { Alert, Badge, Button, Card, Input, Modal, PageTitle, Pager, Select, Spinner } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useFetch } from "../hooks/useFetch";
import { Diploma, Motif, Page } from "../types";
import { saveText, toCsv } from "../utils/format";

export default function Diplomes() {
  const nav = useNavigate();
  const { can } = useAuth();
  const [f, setF] = useState({ q: "", serie: "", motif_id: "", code: "", annee: "", statut: "", statut_dossier: "" });
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [detail, setDetail] = useState<Diploma | null>(null);
  const params = { ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), page, page_size: 50 };
  const { data, loading, error } = useFetch<Page<Diploma>>("/diplomas", params);
  const facets = useFetch<any>("/diplomas/facets");
  const motifs = useFetch<Motif[]>("/motifs");
  useEffect(() => setPage(1), [f]);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const ids = Object.keys(selection).filter((k) => selection[k]);

  const cols: ColumnDef<Diploma, any>[] = [
    { header: "Ancienne série", accessorKey: "ancienne_serie", cell: (c) => <span className="font-mono">{c.getValue()}</span> },
    { header: "Nouvelle série", accessorKey: "nouvelle_serie", cell: (c) => <span className="font-mono">{c.getValue() || "—"}</span> },
    { header: "N° diplôme", accessorKey: "ancien_diplome" },
    { header: "Nouveau N°", accessorKey: "nouveau_diplome", cell: (c) => c.getValue() || "—" },
    { header: "Lauréat", id: "nom", accessorFn: (r) => `${r.nom} ${r.prenom}` },
    { header: "Filière", accessorKey: "code_filiere", cell: (c) => <span title={c.row.original.filiere}>{c.getValue() || c.row.original.filiere}</span> },
    { header: "Année", accessorKey: "annee" },
    { header: "Date d'édition", accessorKey: "date_edition", cell: (c) => c.getValue() || "—" },
    { header: "Motif", accessorKey: "motif_original", cell: (c) => <span title={c.getValue()}>{c.getValue()}</span> },
    { header: "Qualité", id: "q", accessorFn: (r) => r.qualite?.statut, cell: (c) => <QualiteBadge statut={c.getValue()} /> },
    { header: "Dossier", accessorKey: "statut_dossier", cell: (c) => <DossierBadge statut={c.getValue()} /> },
  ];
  const exportCsv = () => saveText(toCsv((data?.items || []).map((d) => ({
    ancienne_serie: d.ancienne_serie, nouvelle_serie: d.nouvelle_serie, ancien_diplome: d.ancien_diplome,
    nouveau_diplome: d.nouveau_diplome, nom: d.nom, prenom: d.prenom, filiere: d.filiere, annee: d.annee,
    motif: d.motif_original, statut: d.qualite?.statut }))), "diplomes.csv");

  return (
    <>
      <PageTitle title="Diplômes" subtitle="Recherche, filtres et sélection pour la génération des PV"
        actions={<>
          <Button variant="secondary" onClick={exportCsv}><Download size={16} /> Exporter (page)</Button>
          {can("gestionnaire") && <Button disabled={!ids.length} onClick={() => nav("/generer", { state: { ids } })}><FileText size={16} /> Générer un PV ({ids.length})</Button>}
        </>} />
      <Card className="mb-4">
        <div className="grid gap-3 md:grid-cols-4 xl:grid-cols-7">
          <div className="relative md:col-span-2"><Search size={14} className="absolute left-3 top-3 text-slate-400" /><Input className="pl-8" placeholder="Nom, prénom, série, motif…" value={f.q} onChange={set("q")} /></div>
          <Input placeholder="N° de série" value={f.serie} onChange={set("serie")} />
          <Select value={f.motif_id} onChange={set("motif_id")}><option value="">Tous les motifs</option>
            {(motifs.data || []).map((m) => <option key={m.id} value={m.id}>{m.id.slice(-3)} — {m.libelle_original.slice(0, 40)}</option>)}</Select>
          <Select value={f.code} onChange={set("code")}><option value="">Toutes filières</option>
            {(facets.data?.filieres || []).map((x: string[]) => <option key={x[0] || x[1]} value={x[0]}>{x[0] || x[1]}</option>)}</Select>
          <Select value={f.annee} onChange={set("annee")}><option value="">Toutes années</option>
            {(facets.data?.annees || []).map((a: string) => <option key={a}>{a}</option>)}</Select>
          <Select value={f.statut} onChange={set("statut")}><option value="">Toute qualité</option>
            <option value="VALIDE">Valide</option><option value="A_VERIFIER">À vérifier</option><option value="INCOMPLET">Incomplet</option><option value="INCOHERENT">Incohérent</option></Select>
          <Select value={f.statut_dossier} onChange={set("statut_dossier")}><option value="">Tous dossiers</option><option value="en_attente">En attente</option><option value="traite">Traité</option></Select>
        </div>
      </Card>
      <Card>
        {error && <Alert>{error}</Alert>}
        {loading && !data ? <Spinner /> : data && (
          <>
            <DataTable columns={cols} data={data.items} getRowId={(r) => r.id} selection={selection} onSelectionChange={setSelection} onRowClick={setDetail} />
            <Pager page={page} pageSize={data.page_size} total={data.total} onChange={setPage} />
          </>
        )}
      </Card>
      <Modal open={!!detail} title={`Diplôme ${detail?.ancienne_serie}`} onClose={() => setDetail(null)}>
        {detail && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {([["Lauréat", `${detail.nom} ${detail.prenom}`], ["Genre", detail.genre ? `${detail.genre} (${detail.genre_source})` : "—"], ["Filière", `${detail.filiere} (${detail.code_filiere})`],
              ["Année", detail.annee], ["Option", detail.option || "—"], ["Session", detail.session || "—"], ["Date jury", detail.date_jury || "—"],
              ["Date d'édition", detail.date_edition || "—"], ["Motif", detail.motif_original], ["Observations", detail.observations || "—"]] as string[][]).map(([k, v]) => (
              <div key={k} className={k === "Motif" ? "col-span-2" : ""}><dt className="text-xs text-slate-500">{k}</dt><dd>{v}</dd></div>))}
            <div className="col-span-2"><dt className="mb-1 text-xs text-slate-500">Contrôles qualité</dt>
              {detail.qualite.anomalies.length ? detail.qualite.anomalies.map((a, i) => <div key={i}><Badge tone="amber">{a.code}</Badge> <span className="text-xs">{a.message}</span></div>) : <Badge tone="green">Aucune anomalie</Badge>}</div>
          </dl>
        )}
      </Modal>
    </>
  );
}
