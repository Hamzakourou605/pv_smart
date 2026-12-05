import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  LayoutDashboard,
  PlusCircle,
  FileSpreadsheet,
  Sparkles,
  Layers,
  FileCheck2,
  FolderDown,
  History,
  BookOpen,
  Settings,
  ChevronLeft,
  ChevronRight,
  Bell,
  User,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  Database,
  RefreshCw,
  Search,
  FileText,
} from "lucide-react";

axios.defaults.baseURL = process.env.REACT_APP_API_URL || "";

type SectionId =
  | "dashboard"
  | "workflow"
  | "import"
  | "classification"
  | "grouping"
  | "validation"
  | "documents"
  | "history"
  | "motifs"
  | "settings";

interface DiplomaRow {
  source_row?: number;
  ancienne_serie?: string;
  nouvelle_serie?: string;
  ancien_diplome?: string;
  nouveau_diplome?: string;
  nom?: string;
  prenom?: string;
  genre?: string;
  filiere?: string;
  code_filiere?: string;
  annee?: string;
  date_edition?: string;
  motif_original?: string;
  motif_id?: string;
  motif_libelle?: string;
  ml_methode?: string;
  ml_confiance?: number;
  coherent_word?: boolean;
  word_statut?: string;
  qualite_statut?: string;
  qualite_raisons?: string[];
}

interface GroupItem {
  group_key: string;
  filiere: string;
  code_filiere?: string;
  annee: string;
  date_edition?: string;
  series_resume?: string;
  motif_id: string;
  motif_libelle: string;
  ml_methode: string;
  ml_confiance: number;
  coherent_word?: boolean;
  word_statut?: string;
  count: number;
  diplomas: DiplomaRow[];
}

interface MotifRef {
  id: string;
  libelle_original: string;
  categorie: string;
  statut: string;
  annulation?: { texte_singulier?: string; texte_pluriel?: string };
  reimpression?: { texte_singulier?: string; texte_pluriel?: string };
}

interface StatsData {
  total_diplomas: number;
  total_pvs: number;
  pv_annulation: number;
  pv_reimpression: number;
  motifs_a_verifier: number;
  taux_auto: number;
  traitements_count: number;
  recent_imports: any[];
  pv_par_filiere: { name: string; count: number }[];
  types_pv: { name: string; count: number }[];
  motifs_frequents: { name: string; count: number }[];
  qualite_donnees: { name: string; count: number }[];
}

const CHART_COLORS = ["#17365D", "#2878C7", "#14B8A6", "#F59E0B", "#EF4444", "#6366F1"];

const NAV_ITEMS: { id: SectionId; label: string; icon: React.ComponentType<any> }[] = [
  { id: "dashboard", label: "Tableau de bord", icon: LayoutDashboard },
  { id: "workflow", label: "Nouveau traitement", icon: PlusCircle },
  { id: "import", label: "Importation Excel", icon: FileSpreadsheet },
  { id: "classification", label: "Classification des motifs", icon: Sparkles },
  { id: "grouping", label: "Regroupement des diplômes", icon: Layers },
  { id: "validation", label: "Validation des PV", icon: FileCheck2 },
  { id: "documents", label: "Documents générés", icon: FolderDown },
  { id: "history", label: "Historique", icon: History },
  { id: "motifs", label: "Référentiel des motifs", icon: BookOpen },
  { id: "settings", label: "Paramètres", icon: Settings },
];

export default function App() {
  const [activeSection, setActiveSection] = useState<SectionId>("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [dbStatus, setDbStatus] = useState<{ ok: boolean; msg: string }>({
    ok: true,
    msg: "Vérification...",
  });

  // Traitement courant
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loadingImport, setLoadingImport] = useState(false);
  const [importMeta, setImportMeta] = useState<any>(null);
  const [rows, setRows] = useState<DiplomaRow[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<GroupItem | null>(null);
  const [previewPvs, setPreviewPvs] = useState<Record<string, any> | null>(null);
  const [loadingPv, setLoadingPv] = useState(false);

  // Paramètres & filtres
  const [ville, setVille] = useState("Salé");
  const [dateEditionFallback, setDateEditionFallback] = useState(
    new Date().toLocaleDateString("fr-FR")
  );
  const [aiThreshold, setAiThreshold] = useState(70);
  const [searchRow, setSearchRow] = useState("");
  const [searchMotif, setSearchMotif] = useState("");

  // Données globales
  const [stats, setStats] = useState<StatsData | null>(null);
  const [motifsRef, setMotifsRef] = useState<MotifRef[]>([]);
  const [historyData, setHistoryData] = useState<{ imports: any[]; pvs: any[] }>({
    imports: [],
    pvs: [],
  });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshAll = async () => {
    try {
      const [dbRes, statsRes, motifsRes, histRes] = await Promise.allSettled([
        axios.get("/api/health/db"),
        axios.get("/api/stats"),
        axios.get("/api/motifs"),
        axios.get("/api/history"),
      ]);
      if (dbRes.status === "fulfilled") {
        setDbStatus({
          ok: Boolean(dbRes.value.data?.ok),
          msg: dbRes.value.data?.message || "Connecté",
        });
      } else {
        setDbStatus({ ok: false, msg: "Serveur hors ligne" });
      }
      if (statsRes.status === "fulfilled") setStats(statsRes.value.data);
      if (motifsRes.status === "fulfilled") setMotifsRef(motifsRes.value.data?.motifs || []);
      if (histRes.status === "fulfilled") setHistoryData(histRes.value.data || { imports: [], pvs: [] });
    } catch {
      setDbStatus({ ok: false, msg: "Erreur réseau" });
    }
  };

  useEffect(() => {
    refreshAll();
  }, []);

  const recomputeGroups = (updatedRows: DiplomaRow[]) => {
    const map = new Map<string, DiplomaRow[]>();
    for (const r of updatedRows) {
      const fKey = (r.code_filiere || r.filiere || "Non renseignée").trim().toUpperCase();
      const mId = r.motif_id || "MOTIF_001";
      const key = `${fKey}|${mId}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(r);
    }
    const newGroups: GroupItem[] = [];
    map.forEach((items, key) => {
      const first = items[0];
      const rawDate = items.find((i) => i.date_edition)?.date_edition || "";
      let dateFr = "";
      if (rawDate && rawDate.includes("-")) {
        const [y, m, d] = rawDate.split("-");
        dateFr = `${d}/${m}/${y}`;
      } else if (rawDate) {
        dateFr = rawDate;
      }
      newGroups.push({
        group_key: key,
        filiere: first.filiere || "Non renseignée",
        code_filiere: first.code_filiere || "",
        annee: first.annee || "2025",
        date_edition: dateFr,
        motif_id: first.motif_id || "MOTIF_001",
        motif_libelle: first.motif_libelle || first.motif_id || "",
        ml_methode: first.ml_methode || "exact",
        ml_confiance: first.ml_confiance ?? 1,
        count: items.length,
        diplomas: items,
      });
    });
    setGroups(newGroups);
    if (newGroups.length > 0) setSelectedGroup(newGroups[0]);
  };

  const handleUploadExcel = async (targetFile?: File) => {
    const f = targetFile || file;
    if (!f) return;
    setError(null);
    setNotice(null);
    setLoadingImport(true);
    setPreviewPvs(null);
    try {
      const form = new FormData();
      form.append("file", f);
      const res = await axios.post("/api/import", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setImportMeta(res.data);
      setRows(res.data.rows || []);
      setGroups(res.data.groups || []);
      setSelectedGroup(res.data.groups?.[0] || null);
      setPreviewPvs(null);
      setNotice(
        `Ancien Excel remplacé. ${res.data.total} diplômes analysés et regroupés en ${(res.data.groups || []).length} groupe(s).`
      );
      refreshAll();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Erreur lors de l'importation Excel.");
    } finally {
      setLoadingImport(false);
    }
  };

  const handleOverrideMotif = (rowIdx: number, newMotifId: string) => {
    const motifObj = motifsRef.find((m) => m.id === newMotifId);
    if (!motifObj) return;
    const nextRows = rows.map((r, i) =>
      i === rowIdx
        ? {
            ...r,
            motif_id: motifObj.id,
            motif_libelle: motifObj.libelle_original,
            ml_methode: "manuel",
            ml_confiance: 1.0,
          }
        : r
    );
    setRows(nextRows);
    recomputeGroups(nextRows);
    setNotice(`Motif mis à jour manuellement vers « ${motifObj.libelle_original} ».`);
  };

  const handleGeneratePv = async (group: GroupItem) => {
    setError(null);
    setLoadingPv(true);
    setSelectedGroup(group);
    try {
      const res = await axios.post("/api/pv/generate", {
        diplomas: group.diplomas,
        motif_id: group.motif_id,
        type_pv: "both",
        date_edition: group.date_edition || dateEditionFallback,
        ville,
      });
      setPreviewPvs(res.data.pvs);
      setActiveSection("validation");
      refreshAll();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Erreur lors de la génération des PV.");
    } finally {
      setLoadingPv(false);
    }
  };

  const handleDownload = async (
    group: GroupItem,
    typePv: "annulation" | "reimpression" | "both"
  ) => {
    setError(null);
    try {
      const res = await axios.post(
        "/api/pv/download",
        {
          diplomas: group.diplomas,
          motif_id: group.motif_id,
          type_pv: typePv,
          date_edition: group.date_edition || dateEditionFallback,
          ville,
        },
        { responseType: "blob" }
      );
      const ext = typePv === "both" ? "zip" : "docx";
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `SmartPV_${typePv}_${group.filiere}_${group.motif_id}.${ext}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      setError("Erreur lors du téléchargement du document Word.");
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchRow.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        (r.ancienne_serie || "").toLowerCase().includes(q) ||
        (r.ancien_diplome || "").toLowerCase().includes(q) ||
        (r.filiere || "").toLowerCase().includes(q) ||
        (r.nom || "").toLowerCase().includes(q) ||
        (r.prenom || "").toLowerCase().includes(q) ||
        (r.motif_libelle || "").toLowerCase().includes(q)
    );
  }, [rows, searchRow]);

  const filteredMotifs = useMemo(() => {
    const q = searchMotif.trim().toLowerCase();
    if (!q) return motifsRef;
    return motifsRef.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.libelle_original.toLowerCase().includes(q) ||
        (m.categorie || "").toLowerCase().includes(q)
    );
  }, [motifsRef, searchMotif]);

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeSection)?.label || "Tableau de bord";

  const confidenceBadge = (methode?: string, conf?: number) => {
    const pct = Math.round((conf ?? 1) * 100);
    if (methode === "exact") {
      return (
        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-teal-50 text-teal-700 border border-teal-200">
          Exacte (100%)
        </span>
      );
    }
    if (methode === "manuel") {
      return (
        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
          Validé manuellement
        </span>
      );
    }
    if (pct >= aiThreshold) {
      return (
        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
          ML Haute ({pct}%)
        </span>
      );
    }
    if (pct >= 45) {
      return (
        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
          ML Moyenne ({pct}%)
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
        ML Faible ({pct}%)
      </span>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-800 font-sans">
      {/* Sidebar fixe à gauche */}
      <aside
        className={`${
          collapsed ? "w-20" : "w-64"
        } bg-[#17365D] text-white flex flex-col transition-all duration-200 shrink-0 shadow-lg`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-3 overflow-hidden">
            <img
              src="/logo-uir.png"
              alt="Logo UIR"
              className="w-9 h-9 rounded object-contain bg-white p-0.5 shrink-0"
            />
            {!collapsed && (
              <div className="leading-tight">
                <div className="font-bold text-base tracking-tight">Smart PV</div>
                <div className="text-[11px] text-teal-300">Gestion des diplômes</div>
              </div>
            )}
          </div>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1 rounded hover:bg-white/10 text-slate-200"
            title={collapsed ? "Déplier le menu" : "Réduire le menu"}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${
                  active
                    ? "bg-[#2878C7] text-white font-medium shadow-sm"
                    : "text-slate-200 hover:bg-white/10"
                }`}
                title={collapsed ? item.label : undefined}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="p-4 border-t border-white/10 text-[11px] text-slate-300">
            UIR • Scolarité & Diplômes
          </div>
        )}
      </aside>

      {/* Zone principale */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header supérieur */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span className="font-semibold text-[#17365D]">Smart PV</span>
            <span>/</span>
            <span className="text-slate-800 font-medium">{activeNavLabel}</span>
          </div>

          <div className="flex items-center gap-4">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                dbStatus.ok
                  ? "bg-teal-50 text-teal-700 border-teal-200"
                  : "bg-red-50 text-red-700 border-red-200"
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              {dbStatus.msg}
            </span>
            <button
              onClick={refreshAll}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              title="Actualiser"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <div className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100">
              <Bell className="w-4 h-4" />
              {stats && stats.motifs_a_verifier > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#14B8A6]" />
              )}
            </div>
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-[#17365D] text-white flex items-center justify-center text-xs font-semibold">
                <User className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-slate-700 hidden sm:inline">
                Scolarité
              </span>
            </div>
          </div>
        </header>

        {/* Contenu */}
        <main className="flex-1 p-6 space-y-6 overflow-y-auto">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center gap-2 text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="bg-teal-50 border border-teal-200 text-teal-800 px-4 py-3 rounded-lg flex items-center gap-2 text-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* 1. TABLEAU DE BORD */}
          {activeSection === "dashboard" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-[#17365D]">Tableau de bord</h1>
                  <p className="text-sm text-slate-500">
                    Vue d'ensemble des traitements, classifications et PV générés.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setActiveSection("history")}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
                  >
                    Consulter l'historique
                  </button>
                  <button
                    onClick={() => setActiveSection("workflow")}
                    className="px-4 py-2 rounded-lg bg-[#17365D] hover:bg-[#2878C7] text-white text-sm font-medium inline-flex items-center gap-2 shadow-sm"
                  >
                    <PlusCircle className="w-4 h-4" />
                    Nouveau traitement
                  </button>
                </div>
              </div>

              {/* 6 cartes statistiques */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {[
                  { label: "Diplômes traités", val: stats?.total_diplomas ?? 0 },
                  { label: "PV d'annulation", val: stats?.pv_annulation ?? 0 },
                  { label: "PV de réimpression", val: stats?.pv_reimpression ?? 0 },
                  { label: "Motifs à vérifier", val: stats?.motifs_a_verifier ?? 0 },
                  { label: "Classification auto", val: `${stats?.taux_auto ?? 0}%` },
                  { label: "Traitements réalisés", val: stats?.traitements_count ?? 0 },
                ].map((c) => (
                  <div
                    key={c.label}
                    className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm"
                  >
                    <div className="text-xs text-slate-500">{c.label}</div>
                    <div className="text-2xl font-bold text-[#17365D] mt-1">{c.val}</div>
                  </div>
                ))}
              </div>

              {/* 4 graphiques Recharts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <h3 className="text-sm font-semibold text-[#17365D] mb-3">
                    PV générés par filière
                  </h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats?.pv_par_filiere || []}>
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#17365D" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <h3 className="text-sm font-semibold text-[#17365D] mb-3">
                    Répartition Annulation / Réimpression
                  </h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats?.types_pv || []}
                          dataKey="count"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={75}
                          label
                        >
                          {(stats?.types_pv || []).map((_, i) => (
                            <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <h3 className="text-sm font-semibold text-[#17365D] mb-3">
                    Top 10 des motifs les plus fréquents
                  </h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats?.motifs_frequents || []} layout="vertical">
                        <XAxis type="number" allowDecimals={false} />
                        <YAxis dataKey="name" type="category" width={140} tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#14B8A6" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <h3 className="text-sm font-semibold text-[#17365D] mb-3">
                    Qualité des données
                  </h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats?.qualite_donnees || []}
                          dataKey="count"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={75}
                          label
                        >
                          {(stats?.qualite_donnees || []).map((_, i) => (
                            <Cell key={i} fill={CHART_COLORS[(i + 1) % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Derniers traitements */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <h3 className="text-sm font-semibold text-[#17365D] mb-3">
                  Derniers traitements
                </h3>
                {(stats?.recent_imports || []).length === 0 ? (
                  <p className="text-sm text-slate-400">
                    Aucun fichier Excel importé pour le moment. Cliquez sur « Nouveau traitement ».
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 px-3">ID</th>
                          <th className="py-2 px-3">Fichier Excel</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Diplômes</th>
                          <th className="py-2 px-3">Statut</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(stats?.recent_imports || []).map((imp: any) => (
                          <tr key={imp.import_id} className="border-b border-slate-100">
                            <td className="py-2 px-3 font-mono text-xs">{imp.import_id}</td>
                            <td className="py-2 px-3 font-medium">{imp.filename}</td>
                            <td className="py-2 px-3">{imp.created_at}</td>
                            <td className="py-2 px-3">{imp.total_rows}</td>
                            <td className="py-2 px-3">
                              <span className="px-2 py-0.5 rounded-full text-xs bg-teal-50 text-teal-700">
                                {imp.statut}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2 & 3. NOUVEAU TRAITEMENT / IMPORTATION EXCEL */}
          {(activeSection === "workflow" || activeSection === "import") && (
            <div className="space-y-6">
              {/* Stepper */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
                {[
                  { n: 1, t: "Import Excel", s: "import" as SectionId },
                  { n: 2, t: "Classification ML", s: "classification" as SectionId },
                  { n: 3, t: "Regroupement", s: "grouping" as SectionId },
                  { n: 4, t: "Validation & PV", s: "validation" as SectionId },
                  { n: 5, t: "Téléchargement Word", s: "documents" as SectionId },
                ].map((st) => (
                  <button
                    key={st.n}
                    onClick={() => setActiveSection(st.s)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg ${
                      activeSection === st.s || (activeSection === "workflow" && st.n === 1)
                        ? "bg-[#17365D] text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center">
                      {st.n}
                    </span>
                    {st.t}
                  </button>
                ))}
              </div>

              {/* Zone Drag & Drop */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) {
                    setFile(dropped);
                    handleUploadExcel(dropped);
                  }
                }}
                className={`bg-white rounded-xl border-2 border-dashed p-8 text-center transition ${
                  dragOver ? "border-[#14B8A6] bg-teal-50/40" : "border-slate-300"
                }`}
              >
                <Upload className="w-10 h-10 text-[#2878C7] mx-auto mb-3" />
                <h2 className="text-lg font-semibold text-[#17365D]">
                  Importer votre fichier Excel (.xlsx / .xlsm)
                </h2>
                <p className="text-sm text-slate-500 mt-1 mb-4">
                  Glissez-déposez le fichier ici ou cliquez pour parcourir. Détection automatique des
                  colonnes, des dates d'édition et des 39 motifs.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <label className="cursor-pointer px-4 py-2 rounded-lg bg-[#2878C7] hover:bg-[#17365D] text-white text-sm font-medium">
                    Parcourir les fichiers
                    <input
                      type="file"
                      accept=".xlsx,.xls,.xlsm"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setFile(f);
                      }}
                    />
                  </label>
                  <button
                    onClick={() => handleUploadExcel()}
                    disabled={!file || loadingImport}
                    className="px-4 py-2 rounded-lg bg-[#14B8A6] hover:bg-teal-600 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    {loadingImport ? "Analyse & Classification ML..." : "Analyser & Classifier"}
                  </button>
                </div>
                {file && (
                  <p className="text-xs text-slate-600 mt-3">
                    Fichier sélectionné : <strong>{file.name}</strong> (
                    {Math.round(file.size / 1024)} Ko)
                  </p>
                )}
              </div>

              {/* Résumé & Aperçu Excel */}
              {rows.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="font-semibold text-[#17365D]">
                        Aperçu des données ({rows.length} lignes) — Feuille : {importMeta?.sheet}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Colonnes détectées : {(importMeta?.columns_detected || []).join(", ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={searchRow}
                          onChange={(e) => setSearchRow(e.target.value)}
                          placeholder="Rechercher série, filière, motif..."
                          className="pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm"
                        />
                      </div>
                      <button
                        onClick={() => setActiveSection("classification")}
                        className="px-4 py-2 rounded-lg bg-[#17365D] text-white text-sm font-medium"
                      >
                        Valider et continuer
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-96">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 sticky top-0">
                        <tr className="border-b border-slate-200 text-slate-600">
                          <th className="py-2 px-3">Ancienne Série</th>
                          <th className="py-2 px-3">Ancien Diplôme</th>
                          <th className="py-2 px-3">Nouvelle Série</th>
                          <th className="py-2 px-3">Filière</th>
                          <th className="py-2 px-3">Date édition</th>
                          <th className="py-2 px-3">Motif Excel</th>
                          <th className="py-2 px-3">Cohérence Word</th>
                          <th className="py-2 px-3">Qualité</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRows.slice(0, 100).map((r, i) => (
                          <tr key={i} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono">{r.ancienne_serie}</td>
                            <td className="py-2 px-3 font-mono">{r.ancien_diplome}</td>
                            <td className="py-2 px-3 font-mono">{r.nouvelle_serie || "—"}</td>
                            <td className="py-2 px-3 font-medium">{r.filiere}</td>
                            <td className="py-2 px-3">{r.date_edition || "—"}</td>
                            <td className="py-2 px-3">{r.motif_original}</td>
                            <td className="py-2 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                  r.coherent_word
                                    ? "bg-teal-50 text-teal-700"
                                    : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {r.coherent_word ? "Cohérent Word" : "À vérifier"}
                              </span>
                            </td>
                            <td className="py-2 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                  r.qualite_statut === "VALIDE"
                                    ? "bg-teal-50 text-teal-700"
                                    : r.qualite_statut === "INCOHERENT"
                                    ? "bg-red-50 text-red-700"
                                    : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {r.qualite_statut}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. CLASSIFICATION DES MOTIFS */}
          {activeSection === "classification" && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#17365D]">
                    Classification intelligente des motifs (Exact + TF-IDF / LogReg / Cosinus)
                  </h2>
                  <p className="text-sm text-slate-500">
                    Vérifiez ou corrigez manuellement le motif officiel attribué à chaque diplôme.
                  </p>
                </div>
                <button
                  onClick={() => setActiveSection("grouping")}
                  className="px-4 py-2 rounded-lg bg-[#17365D] text-white text-sm font-medium"
                >
                  Voir les regroupements ({groups.length})
                </button>
              </div>

              {rows.length === 0 ? (
                <p className="text-sm text-slate-400">Importez d'abord un fichier Excel.</p>
              ) : (
                <div className="overflow-x-auto max-h-[520px]">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 sticky top-0">
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th className="py-2 px-3">Série</th>
                        <th className="py-2 px-3">Filière</th>
                        <th className="py-2 px-3">Motif original (Excel)</th>
                        <th className="py-2 px-3">Motif reconnu (39 réf.)</th>
                        <th className="py-2 px-3">Détection</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={i} className="border-b border-slate-100">
                          <td className="py-2 px-3 font-mono text-xs">{r.ancienne_serie}</td>
                          <td className="py-2 px-3 text-xs font-medium">{r.filiere}</td>
                          <td className="py-2 px-3 text-xs text-slate-600">{r.motif_original}</td>
                          <td className="py-2 px-3">
                            <select
                              value={r.motif_id || ""}
                              onChange={(e) => handleOverrideMotif(i, e.target.value)}
                              className="border border-slate-300 rounded px-2 py-1 text-xs max-w-xs"
                            >
                              {motifsRef.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.id} — {m.libelle_original}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-3">
                            {confidenceBadge(r.ml_methode, r.ml_confiance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 5. REGROUPEMENT DES DIPLÔMES */}
          {activeSection === "grouping" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#17365D]">
                    Regroupement intelligent par Filière & Motif ({groups.length} groupes)
                  </h2>
                  <p className="text-sm text-slate-500">
                    Les diplômes de même filière et de même motif sont fusionnés dans un seul PV
                    d'annulation et de réimpression.
                  </p>
                </div>
              </div>

              {groups.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-400">
                  Aucun groupe disponible. Importez d'abord un fichier Excel.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {groups.map((g) => (
                    <div
                      key={g.group_key}
                      className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold text-[#2878C7] uppercase">
                              {g.filiere} {g.code_filiere ? `(${g.code_filiere})` : ""} •{" "}
                              {g.annee}
                            </span>
                            <h3 className="font-semibold text-[#17365D] mt-0.5">
                              {g.motif_libelle}
                            </h3>
                          </div>
                          {confidenceBadge(g.ml_methode, g.ml_confiance)}
                        </div>
                        <div className="mt-2 text-xs text-slate-600 space-y-1">
                          <div>
                            <strong>Date d'édition (Excel) :</strong>{" "}
                            {g.date_edition || `Non détectée (${dateEditionFallback})`}
                          </div>
                          <div>
                            <strong>Séries ({g.count}) :</strong>{" "}
                            {g.series_resume || g.diplomas.map((d) => d.ancienne_serie).join(", ")}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          onClick={() => handleGeneratePv(g)}
                          disabled={loadingPv}
                          className="flex-1 px-3 py-2 rounded-lg bg-[#17365D] hover:bg-[#2878C7] text-white text-xs font-medium"
                        >
                          Prévisualiser & Valider PV
                        </button>
                        <button
                          onClick={() => handleDownload(g, "both")}
                          className="px-3 py-2 rounded-lg bg-[#14B8A6] hover:bg-teal-600 text-white text-xs font-medium inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Word (.zip)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 6 & 7. VALIDATION DES PV & DOCUMENTS GÉNÉRÉS */}
          {(activeSection === "validation" || activeSection === "documents") && (
            <div className="space-y-6">
              {selectedGroup && previewPvs ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {(["annulation", "reimpression"] as const).map((typeKey) => {
                    const pv = previewPvs[typeKey];
                    if (!pv) return null;
                    return (
                      <div
                        key={typeKey}
                        className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-[#17365D]" />
                            <h3 className="font-semibold text-[#17365D]">{pv.titre}</h3>
                          </div>
                          <button
                            onClick={() => handleDownload(selectedGroup, typeKey)}
                            className="px-3 py-1.5 rounded-lg bg-[#14B8A6] hover:bg-teal-600 text-white text-xs font-medium inline-flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Télécharger .docx
                          </button>
                        </div>

                        {/* Aperçu fidèle au document Word UIR */}
                        <div className="border border-slate-200 rounded-lg p-5 bg-white space-y-3 text-sm text-slate-800">
                          <div className="flex items-center gap-3 pb-3 border-b border-slate-200">
                            <img
                              src="/logo-uir.png"
                              alt="Logo UIR"
                              className="h-10 object-contain"
                            />
                            <div>
                              <div className="text-xs font-bold text-[#17365D]">
                                Université Internationale de Rabat
                              </div>
                              <div className="text-[10px] tracking-wider text-slate-500">
                                THE INNOVATIVE UNIVERSITY
                              </div>
                            </div>
                          </div>
                          <div className="text-center font-bold text-base text-[#17365D]">
                            {pv.titre}
                          </div>
                          {(pv.entete || []).map((line: string, i: number) => (
                            <div key={i} className="text-center font-medium text-xs">
                              {line}
                            </div>
                          ))}
                          {(pv.corps || []).map((para: string, i: number) => (
                            <p key={i} className="leading-relaxed text-justify">
                              {para}
                            </p>
                          ))}
                          {pv.ligne_date && (
                            <div className="text-right italic pt-2">{pv.ligne_date}</div>
                          )}
                          {(pv.signataires || []).length > 0 && (
                            <div className="grid grid-cols-2 gap-4 pt-6 text-center text-xs">
                              {(pv.signataires || []).map((s: any, i: number) => (
                                <div key={i}>
                                  <div className="font-semibold text-[#17365D]">{s.nom}</div>
                                  <div className="text-slate-600">{s.fonction}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
                  Sélectionnez un groupe dans « Regroupement des diplômes » puis cliquez sur «
                  Prévisualiser & Valider PV ».
                </div>
              )}
            </div>
          )}

          {/* 8. HISTORIQUE */}
          {activeSection === "history" && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
              <h2 className="text-lg font-semibold text-[#17365D]">
                Historique des traitements & PV générés
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Filière</th>
                      <th className="py-2 px-3">Motif</th>
                      <th className="py-2 px-3">Date édition</th>
                      <th className="py-2 px-3">Diplômes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyData.pvs.map((p: any) => (
                      <tr key={p.pv_id} className="border-b border-slate-100">
                        <td className="py-2 px-3 capitalize font-medium">{p.type_pv}</td>
                        <td className="py-2 px-3">{p.filiere}</td>
                        <td className="py-2 px-3 font-mono text-xs">{p.motif_id}</td>
                        <td className="py-2 px-3">{p.date_edition}</td>
                        <td className="py-2 px-3">{p.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 9. RÉFÉRENTIEL DES 39 MOTIFS */}
          {activeSection === "motifs" && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-lg font-semibold text-[#17365D]">
                  Référentiel des {motifsRef.length} motifs officiels
                </h2>
                <input
                  type="text"
                  value={searchMotif}
                  onChange={(e) => setSearchMotif(e.target.value)}
                  placeholder="Filtrer un motif..."
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                />
              </div>
              <div className="space-y-3 max-h-[540px] overflow-y-auto">
                {filteredMotifs.map((m) => (
                  <div key={m.id} className="border border-slate-200 rounded-lg p-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#17365D]">
                        {m.id} — {m.libelle_original}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {m.categorie}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      <strong>Annulation :</strong> {m.annulation?.texte_pluriel}
                    </p>
                    <p className="text-xs text-slate-600">
                      <strong>Réimpression :</strong> {m.reimpression?.texte_pluriel}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 10. PARAMÈTRES */}
          {activeSection === "settings" && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm max-w-xl space-y-4">
              <h2 className="text-lg font-semibold text-[#17365D]">Paramètres Smart PV</h2>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Ville par défaut des PV
                </label>
                <input
                  type="text"
                  value={ville}
                  onChange={(e) => setVille(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Date de secours (si absente dans Excel)
                </label>
                <input
                  type="text"
                  value={dateEditionFallback}
                  onChange={(e) => setDateEditionFallback(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Seuil de confiance haute IA ({aiThreshold}%)
                </label>
                <input
                  type="range"
                  min={40}
                  max={95}
                  value={aiThreshold}
                  onChange={(e) => setAiThreshold(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
