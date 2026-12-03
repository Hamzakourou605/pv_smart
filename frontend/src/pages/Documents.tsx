import { useState } from "react";
import { RowSelectionState } from "@tanstack/react-table";
import { Download, Eye } from "lucide-react";
import { DataTable } from "../components/DataTable";
import { PVPreview } from "../components/PVPreview";
import { TypeBadge, ValidationBadge } from "../components/StatusBadge";
import { Alert, Badge, Button, Card, Modal, PageTitle, Pager, Select, Spinner } from "../components/ui";
import { useFetch } from "../hooks/useFetch";
import { download } from "../services/api";
import { PVDoc, Page } from "../types";
import { fmtDate } from "../utils/format";

export default function Documents() {
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<RowSelectionState>({});
  const [view, setView] = useState<PVDoc | null>(null);
  const { data, loading, error } = useFetch<Page<PVDoc>>("/documents", { type: type || undefined, page, page_size: 50 });
  const ids = Object.keys(sel).filter((k) => sel[k]);
  return (
    <>
      <PageTitle title="Documents générés" subtitle="Traçabilité : utilisateur, date, motif, séries et version du modèle"
        actions={<><Select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="">Tous les types</option><option value="annulation">Annulation</option><option value="reimpression">Réimpression</option></Select>
          <Button disabled={!ids.length} onClick={() => download("/documents/zip", "PV_diplomaflow.zip", "post", { ids })}><Download size={16} /> ZIP ({ids.length})</Button></>} />
      <Card>
        {error && <Alert>{error}</Alert>}
        {loading && !data ? <Spinner /> : data && (<>
          <DataTable<PVDoc> data={data.items} getRowId={(d) => d.id} selection={sel} onSelectionChange={setSel} onRowClick={setView}
            columns={[
              { header: "Référence", accessorKey: "reference", cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span> },
              { header: "Type", accessorKey: "type", cell: (c) => <TypeBadge type={c.getValue()} /> },
              { header: "Motif", accessorKey: "motif_libelle" },
              { header: "Filière", accessorKey: "filiere" },
              { header: "Lauréats", accessorKey: "nb_laureats" },
              { header: "Généré le", accessorKey: "genere_le", cell: (c) => fmtDate(c.getValue()) },
              { header: "Par", accessorKey: "genere_par" },
              { header: "Validation", accessorKey: "statut_validation", cell: (c) => <ValidationBadge statut={c.getValue()} /> },
              { header: "", id: "act", cell: (c) => (<Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); download(`/documents/${c.row.original.id}/download`, `${c.row.original.reference}.docx`); }}><Download size={14} /> Word</Button>) },
            ]} />
          <Pager page={page} pageSize={data.page_size} total={data.total} onChange={setPage} /></>)}
      </Card>
      <Modal open={!!view} wide title={view ? `${view.reference} — v${view.version_modele} du modèle` : ""} onClose={() => setView(null)}>
        {view && (<div className="space-y-3">
          <div className="flex flex-wrap gap-2 text-xs"><Badge tone="blue">{view.motif_id}</Badge><Badge>Séries : {view.series_anciennes.join(", ")}</Badge>{view.series_nouvelles.length > 0 && <Badge tone="cyan">Nouvelles : {view.series_nouvelles.join(", ")}</Badge>}{view.texte_modifie && <Badge tone="amber">Texte modifié</Badge>}</div>
          <PVPreview contenu={view.contenu} /></div>)}
      </Modal>
    </>
  );
}
