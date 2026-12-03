import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Alert, Card, PageTitle, Spinner } from "../components/ui";
import { KpiCard } from "../components/KpiCard";
import { TypeBadge } from "../components/StatusBadge";
import { useFetch } from "../hooks/useFetch";
import { fmtDate } from "../utils/format";

const COLORS = ["#2563EB", "#06B6D4", "#142B4A", "#F59E0B", "#16A34A", "#DC2626"];

export default function Dashboard() {
  const { data, loading, error } = useFetch<any>("/stats/dashboard");
  if (loading || !data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const k = data.kpi;
  return (
    <>
      <PageTitle title="Tableau de bord" subtitle="Vue d'ensemble des diplômes et des PV" />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-8">
        <KpiCard label="Diplômes" value={k.total_diplomes} />
        <KpiCard label="Motifs distincts" value={k.motifs_distincts} tone="brand" />
        <KpiCard label="PV annulation" value={k.pv_annulation} tone="bad" />
        <KpiCard label="PV réimpression" value={k.pv_reimpression} tone="cyan" />
        <KpiCard label="En attente" value={k.en_attente} tone="warn" />
        <KpiCard label="Traités" value={k.traites} tone="ok" />
        <KpiCard label="À vérifier" value={k.a_verifier} tone="warn" />
        <KpiCard label="Incomplets" value={k.incomplets} tone="bad" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-2 font-semibold text-navy">Distribution des motifs</h3>
          <ResponsiveContainer width="100%" height={340}>
            <BarChart data={data.motifs} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" /><XAxis type="number" allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={180} tick={{ fontSize: 10 }} /><Tooltip />
              <Bar dataKey="value" name="Diplômes" fill="#2563EB" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <h3 className="mb-2 font-semibold text-navy">Diplômes par filière</h3>
          <ResponsiveContainer width="100%" height={340}>
            <BarChart data={data.filieres}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} /><Tooltip />
              <Bar dataKey="value" name="Diplômes" fill="#06B6D4" radius={[4, 4, 0, 0]} /></BarChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <h3 className="mb-2 font-semibold text-navy">Diplômes par année de diplomation</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={data.annees}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
              <Bar dataKey="value" name="Diplômes" fill="#142B4A" radius={[4, 4, 0, 0]} /></BarChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <h3 className="mb-2 font-semibold text-navy">Annulation et réimpression</h3>
          {data.types.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart><Pie data={data.types} dataKey="value" nameKey="name" outerRadius={90} label>
                {data.types.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Legend /><Tooltip /></PieChart>
            </ResponsiveContainer>
          ) : <p className="py-16 text-center text-sm text-slate-500">Aucun PV généré pour l'instant.</p>}
        </Card>
        <Card className="lg:col-span-2">
          <h3 className="mb-2 font-semibold text-navy">Évolution des opérations</h3>
          {data.evolution.length ? (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={data.evolution}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="mois" /><YAxis allowDecimals={false} /><Tooltip /><Legend />
                <Line dataKey="annulation" name="Annulation" stroke="#DC2626" strokeWidth={2} />
                <Line dataKey="reimpression" name="Réimpression" stroke="#2563EB" strokeWidth={2} /></LineChart>
            </ResponsiveContainer>
          ) : <p className="py-12 text-center text-sm text-slate-500">Aucune opération enregistrée.</p>}
        </Card>
      </div>
      <Card className="mt-4">
        <h3 className="mb-2 font-semibold text-navy">Activité récente</h3>
        <table className="w-full text-sm"><thead className="text-left text-xs uppercase text-slate-500"><tr><th className="py-1">Référence</th><th>Type</th><th>Motif</th><th>Lauréats</th><th>Par</th><th>Date</th></tr></thead>
          <tbody className="divide-y">{data.activite.map((a: any) => (
            <tr key={a.reference}><td className="py-1.5 font-mono text-xs">{a.reference}</td><td><TypeBadge type={a.type} /></td><td className="max-w-xs truncate">{a.motif_libelle}</td><td>{a.nb_laureats}</td><td>{a.genere_par}</td><td>{fmtDate(a.genere_le)}</td></tr>
          ))}</tbody></table>
        {!data.activite.length && <p className="py-6 text-center text-sm text-slate-500">Aucune activité.</p>}
      </Card>
    </>
  );
}
