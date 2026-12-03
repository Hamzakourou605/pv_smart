import { FormEvent, useState } from "react";
import { Alert, Badge, Button, Card, Input, Label, PageTitle, Select } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useFetch } from "../hooks/useFetch";
import { api, errMsg } from "../services/api";
import { User } from "../types";

export default function Parametres() {
  const { user, can } = useAuth();
  const [msg, setMsg] = useState<{ tone: "green" | "red"; text: string } | null>(null);
  const [pw, setPw] = useState({ ancien: "", nouveau: "" });
  const users = useFetch<User[]>(can("administrateur") ? "/users" : null);
  const [nu, setNu] = useState({ email: "", nom: "", role: "lecteur", password: "" });
  const struct = useFetch<any>(can("administrateur") ? "/templates/structure/reimpression" : null);
  const ok = (text: string) => setMsg({ tone: "green", text });
  const ko = (e: any) => setMsg({ tone: "red", text: errMsg(e) });

  async function changePw(e: FormEvent) { e.preventDefault(); try { await api.post("/auth/password", pw); setPw({ ancien: "", nouveau: "" }); ok("Mot de passe modifié."); } catch (er) { ko(er); } }
  async function addUser(e: FormEvent) { e.preventDefault(); try { await api.post("/users", nu); setNu({ email: "", nom: "", role: "lecteur", password: "" }); users.reload(); ok("Utilisateur créé."); } catch (er) { ko(er); } }
  async function patchUser(id: string, ch: any) { try { await api.patch(`/users/${id}`, ch); users.reload(); } catch (er) { ko(er); } }
  async function saveSignataires(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const signataires = [0, 1].map((i) => ({ nom: String(f.get(`nom${i}`)), fonction: String(f.get(`fonction${i}`)) }));
    try { for (const t of ["annulation", "reimpression"]) await api.put(`/templates/structure/${t}`, { changes: { signataires, ville_defaut: String(f.get("ville")) }, commentaire: "Mise à jour des signataires" }); ok("Signataires enregistrés (nouvelle version des deux structures)."); struct.reload(); }
    catch (er) { ko(er); }
  }

  return (
    <>
      <PageTitle title="Paramètres" subtitle={`Connecté : ${user?.email} — rôle ${user?.role}`} />
      {msg && <div className="mb-4"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h3 className="mb-3 font-semibold text-navy">Changer mon mot de passe</h3>
          <form onSubmit={changePw} className="space-y-3"><div><Label>Ancien mot de passe</Label><Input type="password" required autoComplete="current-password" value={pw.ancien} onChange={(e) => setPw({ ...pw, ancien: e.target.value })} /></div>
            <div><Label>Nouveau mot de passe (12 caractères minimum)</Label><Input type="password" required minLength={12} autoComplete="new-password" value={pw.nouveau} onChange={(e) => setPw({ ...pw, nouveau: e.target.value })} /></div><Button type="submit">Enregistrer</Button></form></Card>
        {can("administrateur") && struct.data && (
          <Card><h3 className="mb-3 font-semibold text-navy">Signataires et ville des PV</h3>
            <form onSubmit={saveSignataires} className="space-y-3">
              {struct.data.contenu.signataires.map((s: any, i: number) => (<div key={i} className="grid grid-cols-2 gap-2"><div><Label>Nom {i + 1}</Label><Input name={`nom${i}`} defaultValue={s.nom} required /></div><div><Label>Fonction {i + 1}</Label><Input name={`fonction${i}`} defaultValue={s.fonction} required /></div></div>))}
              <div><Label>Ville par défaut</Label><Input name="ville" defaultValue={struct.data.contenu.ville_defaut} required /></div><Button type="submit">Enregistrer</Button></form></Card>
        )}
        {can("administrateur") && (
          <Card className="lg:col-span-2"><h3 className="mb-3 font-semibold text-navy">Utilisateurs et rôles</h3>
            <table className="mb-4 w-full text-sm"><tbody className="divide-y">{(users.data || []).map((u) => (
              <tr key={u.id}><td className="py-1.5">{u.email}</td><td>{u.nom}</td>
                <td><Select value={u.role} disabled={u.id === user?.id} onChange={(e) => patchUser(u.id, { role: e.target.value })}><option value="administrateur">Administrateur</option><option value="gestionnaire">Gestionnaire</option><option value="lecteur">Lecteur</option></Select></td>
                <td>{u.actif ? <Badge tone="green">Actif</Badge> : <Badge tone="red">Désactivé</Badge>}</td>
                <td>{u.id !== user?.id && <Button size="sm" variant="secondary" onClick={() => patchUser(u.id, { actif: !u.actif })}>{u.actif ? "Désactiver" : "Réactiver"}</Button>}</td></tr>))}</tbody></table>
            <form onSubmit={addUser} className="grid gap-2 md:grid-cols-5"><Input type="email" required placeholder="E-mail" value={nu.email} onChange={(e) => setNu({ ...nu, email: e.target.value })} /><Input placeholder="Nom" value={nu.nom} onChange={(e) => setNu({ ...nu, nom: e.target.value })} />
              <Select value={nu.role} onChange={(e) => setNu({ ...nu, role: e.target.value })}><option value="lecteur">Lecteur</option><option value="gestionnaire">Gestionnaire</option><option value="administrateur">Administrateur</option></Select>
              <Input type="password" required minLength={12} placeholder="Mot de passe (12+)" autoComplete="new-password" value={nu.password} onChange={(e) => setNu({ ...nu, password: e.target.value })} /><Button type="submit">Créer</Button></form></Card>
        )}
      </div>
    </>
  );
}
