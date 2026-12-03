import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { KpiCard } from "../components/KpiCard";
import { QualiteBadge } from "../components/StatusBadge";
import { Alert, Button, Card, PageTitle, Pager, Select, Spinner } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useFetch } from "../hooks/useFetch";
import { api, errMsg } from "../services/api";

export default function Qualite() {
  const { can } = useAuth();
  const [statut, setStatut] = useState("");
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState("");
  const sum = useFetch<any>("/quality/summary");
  const an = useFetch<any>("/quality/anomalies", { statut: statut || undefined, page, page_size: 50 });
  async function recompute() {
    try { const r = await api.post("/quality/recompute"); setMsg(`${r.data.diplomes} dossier(s) réévalués.`); sum.reload(); an.reload(); } catch (e) { setMsg(errMsg(e)); }
  }
  if (!sum.data) return sum.error ? <Alert>{sum.error}</Alert> : <Spinner />;
  const s = sum.data.statuts;
  const codes = Object.entries(sum.data.par_code).map(([name, value]) => ({ name, value }));
  return (
    <>
      <PageTitle title="Qualité des données" subtitle="Règles déterministes et explicables — aucune décision automatique d'annulation"
        actions={can("gestionnaire") ? <Button variant="secondary" onClick={recompute}>Recalculer</Button> : undefined} />
      {msg && <div className="mb-3"><Alert tone="blue">{msg}</Alert></div>}
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <KpiCard label="Total" value={sum.data.total} /><KpiCard label="Valides" value={s.VALIDE || 0} tone="ok" /><KpiCard label="À vérifier" value={s.A_VERIFIER || 0} tone="warn" />
        <KpiCard label="Incomplets" value={s.INCOMPLET || 0} tone="brand" /><KpiCard label="Incohérents" value={s.INCOHERENT || 0} tone="bad" />
      </div>
      <Card className="mb-4"><h3 className="mb-2 font-semibold text-navy">Anomalies par type</h3>
        <ResponsiveContainer width="100%" height={Math.max(180, codes.length * 28)}><BarChart data={codes} layout="vertical" margin={{ left: 40 }}><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="name" width={200} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="value" name="Dossiers" fill="#F59E0B" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></Card>
      <Card><div className="mb-3 flex items-center justify-between"><h3 className="font-semibold text-navy">Anomalies détectées</h3>
        <Select value={statut} onChange={(e) => { setStatut(e.target.value); setPage(1); }}><option value="">Tous statuts</option><option value="A_VERIFIER">À vérifier</option><option value="INCOMPLET">Incomplet</option><option value="INCOHERENT">Incohérent</option></Select></div>
        {!an.data ? <Spinner /> : (<><table className="w-full text-sm"><thead className="text-left text-xs uppercase text-slate-500"><tr><th className="py-1">Série</th><th>Filière</th><th>Année</th><th>Statut</th><th>Anomalie</th></tr></thead>
          <tbody className="divide-y">{an.data.items.map((a: any, i: number) => (<tr key={i}><td className="py-1.5 font-mono">{a.ancienne_serie}</td><td>{a.filiere}</td><td>{a.annee}</td><td><QualiteBadge statut={a.niveau} /></td><td>{a.message}</td></tr>))}</tbody></table>
          <Pager page={page} pageSize={an.data.page_size} total={an.data.total} onChange={setPage} /></>)}
      </Card>
    </>
  );
}
