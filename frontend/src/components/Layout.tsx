import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Activity, BarChart3, BookOpen, FileText, FolderArchive, History, LayoutDashboard, LogOut, Settings, ShieldCheck, Upload } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { Role } from "../types";

const NAV: { to: string; label: string; icon: any; min?: Role }[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/diplomes", label: "Diplômes", icon: BookOpen },
  { to: "/import", label: "Importation Excel", icon: Upload, min: "gestionnaire" },
  { to: "/motifs", label: "Motifs d'annulation", icon: FileText },
  { to: "/generer", label: "Génération des PV", icon: Activity, min: "gestionnaire" },
  { to: "/documents", label: "Documents générés", icon: FolderArchive },
  { to: "/qualite", label: "Qualité des données", icon: ShieldCheck },
  { to: "/historique", label: "Historique", icon: History, min: "administrateur" },
  { to: "/parametres", label: "Paramètres", icon: Settings },
];

export default function Layout() {
  const { user, logout, can } = useAuth();
  const nav = useNavigate();
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-navy text-white md:flex">
        <div className="px-6 py-5">
          <div className="flex items-center gap-2 text-xl font-bold"><BarChart3 className="text-cyan" /> DiplomaFlow</div>
          <div className="mt-1 text-xs text-slate-300">Diploma Management &amp; Document Automation</div>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.filter((n) => !n.min || can(n.min)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? "bg-brand text-white" : "text-slate-300 hover:bg-white/10"}`}>
              <n.icon size={18} /> {n.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="md:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-white/90 px-6 py-3 backdrop-blur">
          <div className="text-sm font-semibold text-navy md:hidden">DiplomaFlow</div>
          <div className="hidden text-sm text-slate-500 md:block">Scolarité — gestion des diplômes annulés</div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-right leading-tight"><span className="block font-medium text-navy">{user?.nom || user?.email}</span><span className="text-xs text-slate-500">{user?.role}</span></span>
            <button onClick={() => { logout(); nav("/login"); }} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Déconnexion"><LogOut size={18} /></button>
          </div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b bg-white px-3 py-2 md:hidden">
          {NAV.filter((n) => !n.min || can(n.min)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"} className={({ isActive }) => `whitespace-nowrap rounded px-3 py-1 text-xs ${isActive ? "bg-brand text-white" : "text-slate-600"}`}>{n.label}</NavLink>
          ))}
        </nav>
        <main className="mx-auto max-w-[1400px] p-6"><Outlet /></main>
      </div>
    </div>
  );
}
