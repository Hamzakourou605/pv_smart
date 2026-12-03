import { FormEvent, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { BarChart3 } from "lucide-react";
import { Alert, Button, Card, Input, Label } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { errMsg } from "../services/api";

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try { await login(email, password); nav("/"); } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  }
  return (
    <div className="flex min-h-screen items-center justify-center bg-navy p-4">
      <Card className="w-full max-w-sm">
        <div className="mb-5 text-center">
          <div className="flex items-center justify-center gap-2 text-2xl font-bold text-navy"><BarChart3 className="text-cyan" /> DiplomaFlow</div>
          <p className="text-xs text-slate-500">Diploma Management &amp; Document Automation</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div><Label>Adresse e-mail</Label><Input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div><Label>Mot de passe</Label><Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</Button>
        </form>
      </Card>
    </div>
  );
}
