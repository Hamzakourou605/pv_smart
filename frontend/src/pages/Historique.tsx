import { useState } from "react";
import { Alert, Badge, Card, Input, PageTitle, Pager, Spinner } from "../components/ui";
import { useFetch } from "../hooks/useFetch";
import { fmtDate } from "../utils/format";

export default function Historique() {
  const [action, setAction] = useState("");
  const [user, setUser] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading } = useFetch<any>("/audit", { action: action || undefined, user_email: user || undefined, page, page_size: 50 });
  return (
    <>
      <PageTitle title="Historique" subtitle="Journal d'audit des opérations administratives" />
      <Card>
        <div className="mb-3 grid gap-3 md:grid-cols-3"><Input placeholder="Action (ex. pv, import, modele…)" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} /><Input placeholder="E-mail utilisateur" value={user} onChange={(e) => { setUser(e.target.value); setPage(1); }} /></div>
        {error && <Alert>{error}</Alert>}
        {loading && !data ? <Spinner /> : data && (<>
          <div className="overflow-x-auto"><table className="min-w-full text-sm"><thead className="text-left text-xs uppercase text-slate-500"><tr><th className="py-1">Date</th><th>Utilisateur</th><th>Opération</th><th>Détails</th><th>Avant → Après</th></tr></thead>
            <tbody className="divide-y align-top">{data.items.map((l: any) => (
              <tr key={l.id}><td className="whitespace-nowrap py-1.5">{fmtDate(l.date)}</td><td>{l.user_email}</td><td><Badge tone="blue">{l.action}</Badge></td>
                <td className="max-w-xs break-words font-mono text-xs">{JSON.stringify(l.details)}</td>
                <td className="max-w-xs break-words font-mono text-xs">{l.avant ? <>{JSON.stringify(l.avant)} → {JSON.stringify(l.apres)}</> : "—"}</td></tr>))}</tbody></table></div>
          <Pager page={page} pageSize={data.page_size} total={data.total} onChange={setPage} /></>)}
      </Card>
    </>
  );
}
