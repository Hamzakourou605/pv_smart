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
  Settings,
  ChevronLeft,
  ChevronRight,
  Bell,
  User,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  FileText,
  LogOut,
  Lock,
  Moon,
  Sun,
  Pencil,
  Users,
  Activity,
  UserPlus,
  KeyRound,
  Trash2,
  BarChart3,
  Printer,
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
  | "settings";

interface AuthUser {
  username: string;
  full_name: string;
  role: "admin" | "operateur";
}

interface AppNotification {
  id: string;
  type: "success" | "error";
  text: string;
  time: string;
}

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
  { id: "settings", label: "Paramètres", icon: Settings },
];

export default function App() {
  // Authentification
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem("smartpv_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  // Navigation & UI
  const [activeSection, setActiveSection] = useState<SectionId>("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("smartpv_dark_mode") === "true";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("smartpv_dark_mode", String(darkMode));
    } catch {
      // silencieux
    }
  }, [darkMode]);
  const [displayName, setDisplayName] = useState("");

  // Code d'accès Paramètres (protège Paramètres + Référentiel des motifs)
  const [settingsUnlocked, setSettingsUnlocked] = useState(false);
  const [settingsCodeInput, setSettingsCodeInput] = useState("");
  const [settingsCodeErr, setSettingsCodeErr] = useState<string | null>(null);
  const [settingsTab, setSettingsTab] = useState<"general" | "motifs">("general");

  // Notifications
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotifPanel, setShowNotifPanel] = useState(false);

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
  const [editingPv, setEditingPv] = useState<Record<string, boolean>>({});
  const [validatedGroups, setValidatedGroups] = useState<Record<string, boolean>>({});

  // Paramètres & recherches
  const [ville, setVille] = useState("Salé");
  const [dateEditionFallback, setDateEditionFallback] = useState(
    new Date().toLocaleDateString("fr-FR")
  );
  const [aiThreshold, setAiThreshold] = useState(70);
  const [searchRow, setSearchRow] = useState("");
  const [searchGroup, setSearchGroup] = useState("");
  const [searchMotif, setSearchMotif] = useState("");
  const [showAllHistory, setShowAllHistory] = useState(false);

  // Données globales
  const [stats, setStats] = useState<StatsData | null>(null);
  const [adminOverview, setAdminOverview] = useState<any>(null);
  const [adminUsersList, setAdminUsersList] = useState<any[]>([]);
  const [adminTab, setAdminTab] = useState<"overview" | "accounts" | "online" | "settings">("overview");
  const [selectedAdminUser, setSelectedAdminUser] = useState<any | null>(null);
  const [newUserForm, setNewUserForm] = useState({
    username: "",
    full_name: "",
    password: "",
    role: "operateur",
  });
  const [pwdDrafts, setPwdDrafts] = useState<Record<string, string>>({});
  const [adminMsg, setAdminMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [motifsRef, setMotifsRef] = useState<MotifRef[]>([]);
  const [historyData, setHistoryData] = useState<{ imports: any[]; pvs: any[] }>({
    imports: [],
    pvs: [],
  });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pushNotification = (type: "success" | "error", text: string) => {
    const item: AppNotification = {
      id: `${Date.now()}-${Math.random()}`,
      type,
      text,
      time: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
    };
    setNotifications((prev) => [item, ...prev].slice(0, 20));
  };

  useEffect(() => {
    if (user) {
      axios.defaults.headers.common["X-User"] = user.username;
      setDisplayName(user.full_name);
    } else {
      delete axios.defaults.headers.common["X-User"];
    }
  }, [user]);

  const refreshAll = async () => {
    if (!user) return;
    if (user.username === "admin") {
      try {
        const [ovRes, uRes] = await Promise.allSettled([
          axios.get("/api/admin/overview"),
          axios.get("/api/admin/users"),
        ]);
        if (ovRes.status === "fulfilled") {
          setAdminOverview(ovRes.value.data);
          if (selectedAdminUser) {
            const updated = (ovRes.value.data?.users || []).find(
              (u: any) => u.username === selectedAdminUser.username
            );
            if (updated) setSelectedAdminUser(updated);
          }
        }
        if (uRes.status === "fulfilled") {
          setAdminUsersList(uRes.value.data?.users || []);
        }
      } catch {
        // silencieux
      }
      return;
    }
    try {
      const [statsRes, motifsRes, histRes] = await Promise.allSettled([
        axios.get("/api/stats"),
        axios.get("/api/motifs"),
        axios.get(`/api/history${user.role === "admin" && showAllHistory ? "?all=1" : ""}`),
      ]);
      if (statsRes.status === "fulfilled") setStats(statsRes.value.data);
      if (motifsRes.status === "fulfilled") setMotifsRef(motifsRes.value.data?.motifs || []);
      if (histRes.status === "fulfilled") {
        setHistoryData(histRes.value.data || { imports: [], pvs: [] });
      }
    } catch {
      // silencieux
    }
  };

  useEffect(() => {
    if (user) refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, showAllHistory]);

  useEffect(() => {
    if (!user) return;
    axios.post("/api/auth/ping", { username: user.username }).catch(() => {});
    const timer = setInterval(() => {
      axios.post("/api/auth/ping", { username: user.username }).catch(() => {});
      if (user.username === "admin") {
        refreshAll();
      }
    }, 25000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr(null);
    setLoginLoading(true);
    try {
      const res = await axios.post("/api/auth/login", {
        username: loginUser.trim(),
        password: loginPass,
      });
      const auth: AuthUser = res.data;
      localStorage.setItem("smartpv_user", JSON.stringify(auth));
      setUser(auth);
      setLoginPass("");
    } catch (err: any) {
      setLoginErr(err?.response?.data?.error || "Identifiant ou mot de passe incorrect.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    if (user) {
      axios.post("/api/auth/logout", { username: user.username }).catch(() => {});
    }
    localStorage.removeItem("smartpv_user");
    setUser(null);
    setSelectedAdminUser(null);
    setAdminOverview(null);
    setRows([]);
    setGroups([]);
    setImportMeta(null);
    setSelectedGroup(null);
    setPreviewPvs(null);
    setValidatedGroups({});
    setEditingPv({});
    setNotifications([]);
    setHistoryData({ imports: [], pvs: [] });
    setStats(null);
    setFile(null);
    setSearchRow("");
    setSearchGroup("");
    setSearchMotif("");
    setShowAllHistory(false);
    setSettingsUnlocked(false);
    setActiveSection("dashboard");
  };

  const handleAdminCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminMsg(null);
    try {
      await axios.post("/api/admin/users", newUserForm);
      setAdminMsg({ type: "success", text: `Utilisateur "${newUserForm.username}" ajouté avec succès.` });
      setNewUserForm({ username: "", full_name: "", password: "", role: "operateur" });
      refreshAll();
    } catch (err: any) {
      setAdminMsg({ type: "error", text: err?.response?.data?.error || "Erreur lors de l'ajout." });
    }
  };

  const handleAdminChangePassword = async (targetKey: string) => {
    const pwd = (pwdDrafts[targetKey] || "").trim();
    if (pwd.length < 4) {
      setAdminMsg({ type: "error", text: "Le mot de passe doit contenir au moins 4 caractères." });
      return;
    }
    setAdminMsg(null);
    try {
      await axios.put(`/api/admin/users/${encodeURIComponent(targetKey)}/password`, { password: pwd });
      setAdminMsg({ type: "success", text: `Mot de passe mis à jour pour "${targetKey}".` });
      setPwdDrafts((prev) => ({ ...prev, [targetKey]: "" }));
    } catch (err: any) {
      setAdminMsg({ type: "error", text: err?.response?.data?.error || "Erreur lors de la mise à jour." });
    }
  };

  const handleAdminDeleteUser = async (targetKey: string) => {
    setAdminMsg(null);
    try {
      await axios.delete(`/api/admin/users/${encodeURIComponent(targetKey)}`);
      setAdminMsg({ type: "success", text: `Compte "${targetKey}" supprimé.` });
      if (selectedAdminUser?.username?.toLowerCase() === targetKey.toLowerCase()) {
        setSelectedAdminUser(null);
      }
      refreshAll();
    } catch (err: any) {
      setAdminMsg({ type: "error", text: err?.response?.data?.error || "Impossible de supprimer ce compte." });
    }
  };

  const exportUserReportCsv = (u: any) => {
    const lines = [
      ["Compte", u.full_name, u.username].join(";"),
      ["Statut", u.online ? "En ligne" : "Hors ligne", "Derniere activite", u.last_seen].join(";"),
      ["Connexions", u.login_count, "Fichiers Excel", u.files_count].join(";"),
      ["PVs realises", u.pvs_count, "Annulations", u.pvs_annulation, "Reimpressions", u.pvs_reimpression].join(";"),
      ["Series traitees", u.series_count, "Motifs distincts", u.motifs_count].join(";"),
      "",
      ["Fichier Excel", "Date import", "Lignes", "PVs/Groupes", "Series", "Motifs"].join(";"),
      ...(u.files || []).map((f: any) =>
        [f.filename, f.created_at, f.total_rows, f.groups_count ?? 0, f.series_count ?? f.total_rows, f.motifs_count ?? 0].join(";")
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Rapport_${u.username.replace(/\s+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const recomputeGroups = (updatedRows: DiplomaRow[]) => {
    const map = new Map<string, DiplomaRow[]>();
    for (const r of updatedRows) {
      const fKey = (r.code_filiere || r.filiere || "Non renseignée").trim().toUpperCase();
      const mId = r.motif_id || "MOTIF_001";
      const dKey = r.date_edition || "";
      const key = `${fKey}|${mId}|${dKey}`;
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
      if (user) form.append("username", user.username);
      const res = await axios.post("/api/import", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setImportMeta(res.data);
      setRows(res.data.rows || []);
      setGroups(res.data.groups || []);
      setSelectedGroup(res.data.groups?.[0] || null);
      setNotice(
        `Ancien Excel remplacé. ${res.data.total} diplômes analysés et regroupés en ${(res.data.groups || []).length} groupe(s).`
      );
      refreshAll();
    } catch (err: any) {
      const msg = err?.response?.data?.error || "Erreur lors de l'importation Excel.";
      setError(msg);
      pushNotification("error", msg);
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
            coherent_word: true,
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
        username: user?.username,
      });
      setPreviewPvs(res.data.pvs);
      setActiveSection("validation");
      refreshAll();
    } catch (err: any) {
      const msg = err?.response?.data?.error || "Erreur lors de la génération des PV.";
      setError(msg);
      pushNotification("error", msg);
    } finally {
      setLoadingPv(false);
    }
  };

  const toggleValidateGroup = (group: GroupItem) => {
    const nextVal = !validatedGroups[group.group_key];
    setValidatedGroups((prev) => ({ ...prev, [group.group_key]: nextVal }));
    const seriesText =
      group.series_resume || group.diplomas.map((d) => d.ancienne_serie).join(", ");
    if (nextVal) {
      const msg = `PV validé et marqué comme déjà téléchargé : ${group.filiere} (${seriesText}).`;
      pushNotification("success", msg);
      setNotice(msg);
    } else {
      const msg = `Validation retirée pour ${group.filiere} (${seriesText}).`;
      pushNotification("error", msg);
    }
  };

  const updatePvField = (
    typeKey: "annulation" | "reimpression",
    field: "titre" | "ligne_date",
    value: string
  ) => {
    setPreviewPvs((prev) => {
      if (!prev || !prev[typeKey]) return prev;
      return { ...prev, [typeKey]: { ...prev[typeKey], [field]: value } };
    });
  };

  const updatePvArrayItem = (
    typeKey: "annulation" | "reimpression",
    field: "entete" | "corps",
    idx: number,
    value: string
  ) => {
    setPreviewPvs((prev) => {
      if (!prev || !prev[typeKey]) return prev;
      const arr = [...(prev[typeKey][field] || [])];
      arr[idx] = value;
      return { ...prev, [typeKey]: { ...prev[typeKey], [field]: arr } };
    });
  };

  const handleDownload = async (
    group: GroupItem,
    typePv: "annulation" | "reimpression" | "both"
  ) => {
    setError(null);
    try {
      const isCurrentPreview = selectedGroup?.group_key === group.group_key && previewPvs;
      const payload: Record<string, any> = {
        diplomas: group.diplomas,
        motif_id: group.motif_id,
        type_pv: typePv,
        date_edition: group.date_edition || dateEditionFallback,
        ville,
      };
      if (isCurrentPreview && typePv !== "both" && previewPvs?.[typePv]) {
        payload.custom_content = previewPvs[typePv];
      } else if (isCurrentPreview && typePv === "both" && previewPvs) {
        payload.custom_pvs = previewPvs;
      }

      const res = await axios.post("/api/pv/download", payload, { responseType: "blob" });
      const ext = typePv === "both" ? "zip" : "docx";
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `SmartPV_${typePv}_${group.filiere}_${group.motif_id}.${ext}`);
      document.body.appendChild(link);
      link.click();
      link.remove();

      const labelType =
        typePv === "annulation"
          ? "Le PV d'annulation"
          : typePv === "reimpression"
          ? "Le PV de réimpression"
          : "Les PV d'annulation et de réimpression";
      const seriesText = group.series_resume || group.diplomas.map((d) => d.ancienne_serie).join(", ");
      const seriesLabel = group.count > 1 ? `avec les numéros de série ${seriesText}` : `avec le numéro de série ${seriesText}`;
      const successMsg = `${labelType} ${seriesLabel} ${group.count > 1 ? "ont été téléchargés" : "a été téléchargé"} avec succès.`;
      pushNotification("success", successMsg);
      setNotice(successMsg);
    } catch {
      const errMsg = `Erreur lors du téléchargement du PV (${group.filiere} - ${group.motif_id}).`;
      setError(errMsg);
      pushNotification("error", errMsg);
    }
  };

  const handleUnlockSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (settingsCodeInput === "HAM@2026ham!") {
      setSettingsUnlocked(true);
      setSettingsCodeErr(null);
      setSettingsCodeInput("");
    } else {
      setSettingsCodeErr("Code d'accès invalide.");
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

  const filteredGroups = useMemo(() => {
    const q = searchGroup.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        (g.filiere || "").toLowerCase().includes(q) ||
        (g.code_filiere || "").toLowerCase().includes(q) ||
        (g.motif_libelle || "").toLowerCase().includes(q) ||
        (g.motif_id || "").toLowerCase().includes(q) ||
        (g.date_edition || "").toLowerCase().includes(q) ||
        (g.series_resume || "").toLowerCase().includes(q) ||
        g.diplomas.some(
          (d) =>
            (d.ancienne_serie || "").toLowerCase().includes(q) ||
            (d.ancien_diplome || "").toLowerCase().includes(q)
        )
    );
  }, [groups, searchGroup]);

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
          Haute ({pct}%)
        </span>
      );
    }
    if (pct >= 45) {
      return (
        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
          Moyenne ({pct}%)
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
        Faible ({pct}%)
      </span>
    );
  };

  const cardBg = darkMode
    ? "bg-slate-800 border-slate-700 text-slate-100"
    : "bg-white border-slate-200 text-slate-800";

  // Écran de connexion si non connecté (avec photo campus UIR en arrière-plan)
  if (!user) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-cover bg-center relative p-4"
        style={{ backgroundImage: "url('/uir-campus.jpg')" }}
      >
        <div className="absolute inset-0 bg-[#17365D]/60 backdrop-blur-[2px]" />
        <div className="relative z-10 w-full max-w-md bg-white/95 backdrop-blur-md rounded-2xl border border-white/40 shadow-2xl p-8 space-y-6">
          <div className="flex items-center gap-3">
            <img src="/logo-uir.png" alt="Logo UIR" className="w-12 h-12 object-contain" />
            <div>
              <h1 className="text-xl font-bold text-[#17365D]">Smart PV</h1>
              <p className="text-xs text-slate-500">Gestion intelligente des diplômes</p>
            </div>
          </div>

          {loginErr && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{loginErr}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nom d'utilisateur
              </label>
              <input
                type="text"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                placeholder="ex. hamza kourou, intissar essakiati, Adil KAMEL, admin"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Mot de passe
              </label>
              <input
                type="password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="••••••••"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-2.5 rounded-lg bg-[#17365D] hover:bg-[#2878C7] text-white text-sm font-medium transition"
            >
              {loginLoading ? "Connexion..." : "Se connecter"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Vue dédiée à la session "admin" (visualisations, statistiques, présence en ligne, reporting et paramètres)
  if (user.username === "admin") {
    const adminBg = darkMode ? "bg-slate-900 text-slate-100" : "bg-[#F8FAFC] text-slate-800";
    const adminCard = darkMode
      ? "bg-slate-800 border-slate-700 text-slate-100"
      : "bg-white border-slate-200 text-slate-800";
    const adminSubCard = darkMode
      ? "bg-slate-900/60 border-slate-700"
      : "bg-slate-50/70 border-slate-200";
    const adminInput = darkMode
      ? "bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-400"
      : "bg-white border-slate-300 text-slate-800";
    const usersList = adminOverview?.users || [];
    const activeDetailUser = selectedAdminUser || usersList[0] || null;

    return (
      <div className={`min-h-screen font-sans flex flex-col transition-colors ${adminBg}`}>
        <header className="h-16 bg-[#17365D] text-white px-6 flex items-center justify-between shadow print:hidden">
          <div className="flex items-center gap-3">
            <img
              src="/logo-uir.png"
              alt="Logo UIR"
              className="w-9 h-9 rounded object-contain bg-white p-0.5"
            />
            <div>
              <div className="font-bold text-base">Smart PV — Portail Administrateur</div>
              <div className="text-[11px] text-teal-300">
                Statistiques, Visualisations, Présence & Paramètres
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg hover:bg-white/10 text-slate-200"
              title={darkMode ? "Mode clair" : "Mode sombre"}
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={refreshAll}
              className="p-2 rounded-lg hover:bg-white/10 text-slate-200"
              title="Actualiser"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              Déconnexion
            </button>
          </div>
        </header>

        {/* Barre de navigation Admin */}
        <div
          className={`border-b px-6 py-2.5 flex flex-wrap gap-2 print:hidden ${
            darkMode ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"
          }`}
        >
          {[
            { id: "overview", label: "Statistiques & Visualisations", icon: BarChart3 },
            { id: "accounts", label: "Comptes & Reporting", icon: Users },
            {
              id: "online",
              label: `En ligne (${adminOverview?.total_online ?? 0})`,
              icon: Activity,
            },
            { id: "settings", label: "Paramètres", icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = adminTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setAdminTab(tab.id as any)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition ${
                  active
                    ? "bg-[#17365D] text-white shadow-sm"
                    : darkMode
                    ? "text-slate-300 hover:bg-slate-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <main className="max-w-6xl w-full mx-auto p-6 space-y-6">
          {adminMsg && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-medium border flex items-center justify-between ${
                adminMsg.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              <span>{adminMsg.text}</span>
              <button onClick={() => setAdminMsg(null)} className="underline ml-3">
                Fermer
              </button>
            </div>
          )}

          {/* TAB 1 : STATISTIQUES & VISUALISATIONS */}
          {adminTab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                <div className={`rounded-xl border p-4 shadow-sm ${adminCard}`}>
                  <div className="text-[11px] opacity-70">Comptes actifs</div>
                  <div className="text-2xl font-bold text-[#2878C7] mt-1">
                    {adminOverview?.total_users_active ?? 0} / {adminOverview?.total_accounts ?? 0}
                  </div>
                </div>
                <div className={`rounded-xl border p-4 shadow-sm ${adminCard}`}>
                  <div className="text-[11px] opacity-70">En ligne maintenant</div>
                  <div className="text-2xl font-bold text-emerald-500 mt-1 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    {adminOverview?.total_online ?? 0}
                  </div>
                </div>
                <div className={`rounded-xl border p-4 shadow-sm ${adminCard}`}>
                  <div className="text-[11px] opacity-70">PVs réalisés</div>
                  <div className="text-2xl font-bold text-[#14B8A6] mt-1">
                    {adminOverview?.total_pvs ?? 0}
                  </div>
                </div>
                <div className={`rounded-xl border p-4 shadow-sm ${adminCard}`}>
                  <div className="text-[11px] opacity-70">Fichiers Excel</div>
                  <div className="text-2xl font-bold text-indigo-500 mt-1">
                    {adminOverview?.total_files ?? 0}
                  </div>
                </div>
                <div className={`rounded-xl border p-4 shadow-sm ${adminCard}`}>
                  <div className="text-[11px] opacity-70">Séries traitées</div>
                  <div className="text-2xl font-bold text-amber-500 mt-1">
                    {adminOverview?.total_series ?? 0}
                  </div>
                </div>
                <div className={`rounded-xl border p-4 shadow-sm ${adminCard}`}>
                  <div className="text-[11px] opacity-70">Motifs distincts</div>
                  <div className="text-2xl font-bold text-rose-500 mt-1">
                    {adminOverview?.total_motifs ?? 0}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className={`rounded-xl border p-5 shadow-sm ${adminCard}`}>
                  <h3 className="font-semibold text-sm mb-4">
                    Activité par compte (PVs, Fichiers, Séries)
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={adminOverview?.users_chart || []}>
                        <XAxis dataKey="name" stroke={darkMode ? "#94a3b8" : "#475569"} fontSize={12} />
                        <YAxis stroke={darkMode ? "#94a3b8" : "#475569"} fontSize={12} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="pvs" name="PVs faits" fill="#14B8A6" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="files" name="Fichiers" fill="#2878C7" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="series" name="Séries" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className={`rounded-xl border p-5 shadow-sm ${adminCard}`}>
                  <h3 className="font-semibold text-sm mb-4">
                    Répartition des motifs les plus fréquents
                  </h3>
                  {(adminOverview?.motifs_chart || []).length > 0 ? (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={(adminOverview?.motifs_chart || []).map((m: any) => ({
                            ...m,
                            shortName:
                              m.name && m.name.length > 22
                                ? `${m.name.slice(0, 22)}...`
                                : m.name,
                          }))}
                          layout="vertical"
                          margin={{ left: 10, right: 20 }}
                        >
                          <XAxis type="number" stroke={darkMode ? "#94a3b8" : "#475569"} fontSize={11} />
                          <YAxis
                            type="category"
                            dataKey="shortName"
                            width={140}
                            stroke={darkMode ? "#94a3b8" : "#475569"}
                            fontSize={11}
                          />
                          <Tooltip />
                          <Bar dataKey="count" name="Occurrences" fill="#17365D" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="h-64 flex items-center justify-center text-xs opacity-60">
                      Aucun motif enregistré pour le moment.
                    </div>
                  )}
                </div>
              </div>

              <div className={`rounded-xl border p-5 shadow-sm space-y-3 ${adminCard}`}>
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-sm">
                    Aperçu rapide des comptes (cliquez sur un compte pour le reporting détaillé)
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {usersList.map((u: any) => (
                    <button
                      key={u.username}
                      onClick={() => {
                        setSelectedAdminUser(u);
                        setAdminTab("accounts");
                      }}
                      className={`text-left rounded-xl border p-4 transition hover:border-[#2878C7] ${adminSubCard}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm">{u.full_name}</span>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-full font-medium ${
                            u.online
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              u.online ? "bg-emerald-500" : "bg-slate-400"
                            }`}
                          />
                          {u.online ? "En ligne" : "Hors ligne"}
                        </span>
                      </div>
                      <div className="text-[11px] opacity-70 mt-1 font-mono">{u.username}</div>
                      <div className="grid grid-cols-4 gap-2 mt-3 text-center">
                        <div className="rounded-lg bg-blue-500/10 p-1.5">
                          <div className="text-xs font-bold text-[#2878C7]">{u.pvs_count}</div>
                          <div className="text-[10px] opacity-70">PVs</div>
                        </div>
                        <div className="rounded-lg bg-teal-500/10 p-1.5">
                          <div className="text-xs font-bold text-[#14B8A6]">{u.files_count}</div>
                          <div className="text-[10px] opacity-70">Fichiers</div>
                        </div>
                        <div className="rounded-lg bg-amber-500/10 p-1.5">
                          <div className="text-xs font-bold text-amber-500">{u.series_count}</div>
                          <div className="text-[10px] opacity-70">Séries</div>
                        </div>
                        <div className="rounded-lg bg-rose-500/10 p-1.5">
                          <div className="text-xs font-bold text-rose-500">{u.motifs_count}</div>
                          <div className="text-[10px] opacity-70">Motifs</div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2 : COMPTES & REPORTING DÉTAILLÉ */}
          {adminTab === "accounts" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className={`rounded-xl border p-4 shadow-sm space-y-3 print:hidden ${adminCard}`}>
                <h3 className="font-semibold text-sm">Sélectionner un compte</h3>
                <div className="space-y-2">
                  {usersList.map((u: any) => {
                    const isSel = activeDetailUser?.username === u.username;
                    return (
                      <button
                        key={u.username}
                        onClick={() => setSelectedAdminUser(u)}
                        className={`w-full text-left rounded-xl border p-3 transition ${
                          isSel
                            ? "border-[#2878C7] bg-[#2878C7]/10"
                            : `${adminSubCard} hover:border-[#2878C7]/50`
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm">{u.full_name}</span>
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${
                              u.online ? "bg-emerald-500" : "bg-slate-400"
                            }`}
                          />
                        </div>
                        <div className="text-[11px] opacity-70 mt-0.5">
                          {u.login_count} connexion(s) • {u.files_count} fichier(s) • {u.pvs_count} PV(s)
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={`lg:col-span-2 rounded-xl border p-6 shadow-sm space-y-5 ${adminCard}`}>
                {activeDetailUser ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 border-slate-200/60">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-lg font-bold">{activeDetailUser.full_name}</h2>
                          <span
                            className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium ${
                              activeDetailUser.online
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {activeDetailUser.online ? "En ligne" : "Hors ligne"}
                          </span>
                        </div>
                        <div className="text-xs opacity-70 mt-1">
                          Identifiant : <span className="font-mono">{activeDetailUser.username}</span> •
                          Dernière connexion : {activeDetailUser.last_login} • Dernière activité :{" "}
                          {activeDetailUser.last_seen}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 print:hidden">
                        <button
                          onClick={() => exportUserReportCsv(activeDetailUser)}
                          className="px-3 py-1.5 rounded-lg bg-[#14B8A6] hover:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Rapport CSV
                        </button>
                        <button
                          onClick={() => window.print()}
                          className="px-3 py-1.5 rounded-lg bg-[#17365D] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Imprimer
                        </button>
                      </div>
                    </div>

                    {/* Reporting chiffré du compte */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className={`rounded-xl border p-3 ${adminSubCard}`}>
                        <div className="text-[11px] opacity-70">PVs réalisés</div>
                        <div className="text-xl font-bold text-[#14B8A6]">
                          {activeDetailUser.pvs_count}
                        </div>
                        <div className="text-[10px] opacity-60">
                          {activeDetailUser.pvs_annulation} Annul. • {activeDetailUser.pvs_reimpression} Réimp.
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3 ${adminSubCard}`}>
                        <div className="text-[11px] opacity-70">Fichiers Excel</div>
                        <div className="text-xl font-bold text-[#2878C7]">
                          {activeDetailUser.files_count}
                        </div>
                        <div className="text-[10px] opacity-60">
                          {activeDetailUser.rows_count ?? 0} lignes importées
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3 ${adminSubCard}`}>
                        <div className="text-[11px] opacity-70">Séries traitées</div>
                        <div className="text-xl font-bold text-amber-500">
                          {activeDetailUser.series_count}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3 ${adminSubCard}`}>
                        <div className="text-[11px] opacity-70">Motifs distincts</div>
                        <div className="text-xl font-bold text-rose-500">
                          {activeDetailUser.motifs_count}
                        </div>
                      </div>
                    </div>

                    {/* Visualisation des motifs du compte */}
                    {(activeDetailUser.motifs_list || []).length > 0 && (
                      <div className={`rounded-xl border p-4 ${adminSubCard}`}>
                        <h4 className="text-xs font-semibold mb-3">
                          Motifs traités par {activeDetailUser.full_name}
                        </h4>
                        <div className="h-44">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={activeDetailUser.motifs_list}>
                              <XAxis
                                dataKey="name"
                                tickFormatter={(v: string) =>
                                  v.length > 16 ? `${v.slice(0, 16)}...` : v
                                }
                                fontSize={10}
                                stroke={darkMode ? "#94a3b8" : "#475569"}
                              />
                              <YAxis fontSize={11} stroke={darkMode ? "#94a3b8" : "#475569"} />
                              <Tooltip />
                              <Bar dataKey="count" name="Diplômes" fill="#2878C7" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}

                    {/* Tableau simple des fichiers Excel utilisés */}
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold">Fichiers Excel utilisés</h4>
                      {activeDetailUser.files && activeDetailUser.files.length > 0 ? (
                        <div className="overflow-x-auto rounded-xl border border-slate-200/60">
                          <table className="w-full text-xs">
                            <thead className={darkMode ? "bg-slate-900/70" : "bg-slate-100"}>
                              <tr>
                                <th className="text-left p-2.5">Fichier</th>
                                <th className="text-left p-2.5">Date</th>
                                <th className="text-right p-2.5">Lignes</th>
                                <th className="text-right p-2.5">Groupes PV</th>
                                <th className="text-right p-2.5">Séries</th>
                                <th className="text-right p-2.5">Motifs</th>
                              </tr>
                            </thead>
                            <tbody>
                              {activeDetailUser.files.map((f: any, idx: number) => (
                                <tr
                                  key={idx}
                                  className="border-t border-slate-200/40"
                                >
                                  <td className="p-2.5 font-medium">{f.filename}</td>
                                  <td className="p-2.5 opacity-75">{f.created_at}</td>
                                  <td className="p-2.5 text-right">{f.total_rows}</td>
                                  <td className="p-2.5 text-right">{f.groups_count ?? 0}</td>
                                  <td className="p-2.5 text-right">{f.series_count ?? f.total_rows}</td>
                                  <td className="p-2.5 text-right">{f.motifs_count ?? 0}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="text-xs opacity-60 italic">
                          Aucun fichier Excel utilisé par ce compte.
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="text-sm opacity-60">Aucun compte à afficher.</div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3 : QUI EST EN LIGNE */}
          {adminTab === "online" && (
            <div className={`rounded-xl border p-6 shadow-sm space-y-4 ${adminCard}`}>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold">Utilisateurs en ligne</h2>
                  <p className="text-xs opacity-70">
                    Actualisation automatique toutes les 25 secondes •{" "}
                    {adminOverview?.total_online ?? 0} connecté(s) actuellement
                  </p>
                </div>
                <button
                  onClick={refreshAll}
                  className="px-3 py-1.5 rounded-lg bg-[#2878C7] text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Actualiser
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {usersList.map((u: any) => (
                  <div
                    key={u.username}
                    className={`rounded-xl border p-4 flex items-center justify-between ${adminSubCard}`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-3.5 h-3.5 rounded-full ${
                          u.online
                            ? "bg-emerald-500 ring-4 ring-emerald-500/20 animate-pulse"
                            : "bg-slate-400"
                        }`}
                      />
                      <div>
                        <div className="font-semibold text-sm">{u.full_name}</div>
                        <div className="text-xs opacity-70">
                          <span className="font-mono">{u.username}</span> • Dernière activité :{" "}
                          {u.last_seen}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-xs px-3 py-1 rounded-full font-semibold ${
                        u.online
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {u.online ? "En ligne" : "Hors ligne"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4 : PARAMÈTRES ADMIN */}
          {adminTab === "settings" && (
            <div className="space-y-6">
              {/* Mode sombre / clair */}
              <div className={`rounded-xl border p-5 shadow-sm flex items-center justify-between ${adminCard}`}>
                <div>
                  <h3 className="font-semibold text-sm">Apparence de l'interface</h3>
                  <p className="text-xs opacity-70">
                    Basculer entre le mode clair et le mode sombre pour le portail administrateur.
                  </p>
                </div>
                <button
                  onClick={() => setDarkMode(!darkMode)}
                  className="px-4 py-2 rounded-xl bg-[#17365D] text-white text-xs font-semibold inline-flex items-center gap-2"
                >
                  {darkMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
                  {darkMode ? "Passer en Mode Clair" : "Passer en Mode Sombre"}
                </button>
              </div>

              {/* Ajouter un utilisateur */}
              <form
                onSubmit={handleAdminCreateUser}
                className={`rounded-xl border p-5 shadow-sm space-y-4 ${adminCard}`}
              >
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#14B8A6]" />
                  <h3 className="font-semibold text-sm">Ajouter un nouvel utilisateur</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Identifiant (ex: sara benali)"
                    value={newUserForm.username}
                    onChange={(e) =>
                      setNewUserForm((p) => ({ ...p, username: e.target.value }))
                    }
                    className={`rounded-lg border px-3 py-2 text-xs ${adminInput}`}
                  />
                  <input
                    type="text"
                    required
                    placeholder="Nom complet"
                    value={newUserForm.full_name}
                    onChange={(e) =>
                      setNewUserForm((p) => ({ ...p, full_name: e.target.value }))
                    }
                    className={`rounded-lg border px-3 py-2 text-xs ${adminInput}`}
                  />
                  <input
                    type="password"
                    required
                    placeholder="Mot de passe"
                    value={newUserForm.password}
                    onChange={(e) =>
                      setNewUserForm((p) => ({ ...p, password: e.target.value }))
                    }
                    className={`rounded-lg border px-3 py-2 text-xs ${adminInput}`}
                  />
                  <div className="flex gap-2">
                    <select
                      value={newUserForm.role}
                      onChange={(e) =>
                        setNewUserForm((p) => ({ ...p, role: e.target.value }))
                      }
                      className={`rounded-lg border px-3 py-2 text-xs flex-1 ${adminInput}`}
                    >
                      <option value="operateur">Opérateur</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#14B8A6] hover:bg-teal-600 text-white text-xs font-semibold"
                    >
                      Ajouter
                    </button>
                  </div>
                </div>
              </form>

              {/* Changer les mots de passe & gérer les comptes */}
              <div className={`rounded-xl border p-5 shadow-sm space-y-4 ${adminCard}`}>
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#2878C7]" />
                  <h3 className="font-semibold text-sm">
                    Gestion des mots de passe et des comptes utilisateurs
                  </h3>
                </div>
                <div className="space-y-3">
                  {adminUsersList.map((u: any) => (
                    <div
                      key={u.key}
                      className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${adminSubCard}`}
                    >
                      <div>
                        <div className="font-semibold text-sm">
                          {u.full_name}{" "}
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/15 text-[#2878C7] ml-1">
                            {u.role}
                          </span>
                        </div>
                        <div className="text-xs opacity-70 font-mono">{u.username}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          placeholder="Nouveau mot de passe"
                          value={pwdDrafts[u.key] || ""}
                          onChange={(e) =>
                            setPwdDrafts((prev) => ({ ...prev, [u.key]: e.target.value }))
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs w-44 ${adminInput}`}
                        />
                        <button
                          onClick={() => handleAdminChangePassword(u.key)}
                          className="px-3 py-1.5 rounded-lg bg-[#2878C7] hover:bg-blue-700 text-white text-xs font-semibold"
                        >
                          Changer
                        </button>
                        {u.key !== "admin" && (
                          <button
                            onClick={() => handleAdminDeleteUser(u.key)}
                            className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600"
                            title="Supprimer ce compte"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen flex font-sans ${
        darkMode ? "bg-slate-900 text-slate-100" : "bg-[#F8FAFC] text-slate-800"
      }`}
    >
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
        <header
          className={`h-16 border-b px-6 flex items-center justify-between shrink-0 ${
            darkMode ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"
          }`}
        >
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span className={`font-semibold ${darkMode ? "text-white" : "text-[#17365D]"}`}>
              Smart PV
            </span>
            <span>/</span>
            <span className={`font-medium ${darkMode ? "text-slate-200" : "text-slate-800"}`}>
              {activeNavLabel}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`p-2 rounded-lg transition ${
                darkMode
                  ? "text-amber-300 hover:bg-slate-700"
                  : "text-slate-500 hover:bg-slate-100"
              }`}
              title={darkMode ? "Passer en mode clair" : "Passer en mode sombre"}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={refreshAll}
              className={`p-2 rounded-lg transition ${
                darkMode
                  ? "text-slate-300 hover:bg-slate-700"
                  : "text-slate-500 hover:bg-slate-100"
              }`}
              title="Actualiser"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* Cloche de notifications */}
            <div className="relative">
              <button
                onClick={() => setShowNotifPanel(!showNotifPanel)}
                className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#14B8A6] text-white text-[10px] flex items-center justify-center font-bold">
                    {notifications.length}
                  </span>
                )}
              </button>
              {showNotifPanel && (
                <div
                  className={`absolute right-0 mt-2 w-80 rounded-xl border shadow-lg z-50 p-3 space-y-2 ${cardBg}`}
                >
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-xs font-semibold">Notifications</span>
                    {notifications.length > 0 && (
                      <button
                        onClick={() => setNotifications([])}
                        className="text-[11px] text-[#2878C7] hover:underline"
                      >
                        Tout effacer
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">Aucune notification.</p>
                  ) : (
                    <div className="max-h-64 overflow-y-auto space-y-2">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-2 rounded-lg text-xs flex items-start gap-2 ${
                            n.type === "error"
                              ? "bg-red-50 text-red-700 border border-red-200"
                              : "bg-teal-50 text-teal-800 border border-teal-200"
                          }`}
                        >
                          {n.type === "error" ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          )}
                          <div className="flex-1">
                            <div>{n.text}</div>
                            <div className="text-[10px] opacity-70 mt-0.5">{n.time}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-[#17365D] text-white flex items-center justify-center text-xs font-semibold">
                <User className="w-4 h-4" />
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-semibold">{displayName || user.full_name}</div>
                <div className="text-[10px] text-slate-400 uppercase">{user.role}</div>
              </div>
              <button
                onClick={handleLogout}
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                title="Déconnexion"
              >
                <LogOut className="w-4 h-4" />
              </button>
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
                  <h1 className="text-2xl font-bold">Tableau de bord</h1>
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
                  <div key={c.label} className={`rounded-xl border p-4 shadow-sm ${cardBg}`}>
                    <div className="text-xs text-slate-400">{c.label}</div>
                    <div className="text-2xl font-bold mt-1">{c.val}</div>
                  </div>
                ))}
              </div>

              {/* 4 graphiques Recharts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className={`rounded-xl border p-5 shadow-sm ${cardBg}`}>
                  <h3 className="text-sm font-semibold mb-3">PV générés par filière</h3>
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

                <div className={`rounded-xl border p-5 shadow-sm ${cardBg}`}>
                  <h3 className="text-sm font-semibold mb-3">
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

                <div className={`rounded-xl border p-5 shadow-sm ${cardBg}`}>
                  <h3 className="text-sm font-semibold mb-3">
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

                <div className={`rounded-xl border p-5 shadow-sm ${cardBg}`}>
                  <h3 className="text-sm font-semibold mb-3">Qualité des données</h3>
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
            </div>
          )}

          {/* 2 & 3. NOUVEAU TRAITEMENT / IMPORTATION EXCEL */}
          {(activeSection === "workflow" || activeSection === "import") && (
            <div className="space-y-6">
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
                className={`rounded-xl border-2 border-dashed p-8 text-center transition ${
                  dragOver ? "border-[#14B8A6] bg-teal-50/40" : "border-slate-300"
                } ${cardBg}`}
              >
                <Upload className="w-10 h-10 text-[#2878C7] mx-auto mb-3" />
                <h2 className="text-lg font-semibold">
                  Importer votre fichier Excel (.xlsx / .xlsm)
                </h2>
                <p className="text-sm text-slate-400 mt-1 mb-4">
                  Glissez-déposez le fichier ici ou cliquez pour parcourir. Détection automatique des
                  colonnes, des dates d'édition et des motifs.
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
                    {loadingImport ? "Analyse en cours..." : "Analyser & Classifier"}
                  </button>
                </div>
                {file && (
                  <p className="text-xs text-slate-500 mt-3">
                    Fichier sélectionné : <strong>{file.name}</strong> (
                    {Math.round(file.size / 1024)} Ko)
                  </p>
                )}
              </div>

              {/* Aperçu Excel */}
              {rows.length > 0 && (
                <div className={`rounded-xl border p-5 shadow-sm space-y-4 ${cardBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="font-semibold">
                        Aperçu des données ({rows.length} lignes) — Feuille : {importMeta?.sheet}
                      </h3>
                      <p className="text-xs text-slate-400">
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
                          className="pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm text-slate-800"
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
                      <thead className="bg-slate-50 text-slate-600 sticky top-0">
                        <tr className="border-b border-slate-200">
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
                          <tr key={i} className="border-b border-slate-100">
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
            <div className={`rounded-xl border p-5 shadow-sm space-y-4 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">Classification des motifs</h2>
                  <p className="text-sm text-slate-400">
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
                    <thead className="bg-slate-50 text-slate-600 sticky top-0">
                      <tr className="border-b border-slate-200">
                        <th className="py-2 px-3">Série</th>
                        <th className="py-2 px-3">Filière</th>
                        <th className="py-2 px-3">Motif original (Excel)</th>
                        <th className="py-2 px-3">Motif reconnu</th>
                        <th className="py-2 px-3">Détection</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={i} className="border-b border-slate-100">
                          <td className="py-2 px-3 font-mono text-xs">{r.ancienne_serie}</td>
                          <td className="py-2 px-3 text-xs font-medium">{r.filiere}</td>
                          <td className="py-2 px-3 text-xs text-slate-400">{r.motif_original}</td>
                          <td className="py-2 px-3">
                            <select
                              value={r.motif_id || ""}
                              onChange={(e) => handleOverrideMotif(i, e.target.value)}
                              className="border border-slate-300 rounded px-2 py-1 text-xs max-w-xs text-slate-800"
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

          {/* 5. REGROUPEMENT DES DIPLÔMES (avec barre de recherche PV) */}
          {activeSection === "grouping" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">
                    Regroupement des diplômes ({filteredGroups.length} / {groups.length} PV)
                  </h2>
                  <p className="text-sm text-slate-400">
                    Recherchez un PV précis par filière, motif, numéro de série, diplôme ou date.
                  </p>
                </div>
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchGroup}
                    onChange={(e) => setSearchGroup(e.target.value)}
                    placeholder="Rechercher un PV (série, filière, motif, date)..."
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-800 bg-white"
                  />
                </div>
              </div>

              {filteredGroups.length === 0 ? (
                <div className={`rounded-xl border p-6 text-sm text-slate-400 ${cardBg}`}>
                  Aucun PV trouvé. Importez un fichier Excel ou modifiez votre recherche.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredGroups.map((g) => {
                    const isValidated = Boolean(validatedGroups[g.group_key]);
                    return (
                    <div
                      key={g.group_key}
                      className={`rounded-xl border p-5 shadow-sm flex flex-col justify-between space-y-3 ${
                        isValidated ? "border-emerald-400 ring-1 ring-emerald-200" : ""
                      } ${cardBg}`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold text-[#2878C7] uppercase">
                              {g.filiere} {g.code_filiere ? `(${g.code_filiere})` : ""} •{" "}
                              {g.annee}
                            </span>
                            <h3 className="font-semibold mt-0.5">{g.motif_libelle}</h3>
                          </div>
                          {confidenceBadge(g.ml_methode, g.ml_confiance)}
                        </div>
                        <div className="mt-2 text-xs text-slate-400 space-y-1">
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
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          onClick={() => handleGeneratePv(g)}
                          disabled={loadingPv}
                          className="flex-1 px-3 py-2 rounded-lg bg-[#17365D] hover:bg-[#2878C7] text-white text-xs font-medium"
                        >
                          Prévisualiser & Modifier
                        </button>
                        <button
                          onClick={() => handleDownload(g, "both")}
                          className="px-3 py-2 rounded-lg bg-[#14B8A6] hover:bg-teal-600 text-white text-xs font-medium inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Word (.zip)
                        </button>
                        <button
                          onClick={() => toggleValidateGroup(g)}
                          className={`px-3 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1 border transition ${
                            isValidated
                              ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                              : "bg-white hover:bg-slate-50 text-slate-700 border-slate-300"
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isValidated ? "Validé" : "Valider"}
                        </button>
                      </div>
                    </div>
                  );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 6 & 7. VALIDATION DES PV & DOCUMENTS GÉNÉRÉS */}
          {(activeSection === "validation" || activeSection === "documents") && (
            <div className="space-y-6">
              {selectedGroup && previewPvs ? (
                <>
                  <div className={`rounded-xl border p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 ${cardBg}`}>
                    <div className="text-sm">
                      <span className="font-semibold">{selectedGroup.filiere}</span> —{" "}
                      <span className="text-slate-400">{selectedGroup.motif_libelle}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleValidateGroup(selectedGroup)}
                        className={`px-4 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition ${
                          validatedGroups[selectedGroup.group_key]
                            ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                            : "bg-white hover:bg-slate-50 text-slate-700 border-slate-300"
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {validatedGroups[selectedGroup.group_key]
                          ? "Validé / Déjà téléchargé"
                          : "Marquer comme validé / téléchargé"}
                      </button>
                      <button
                        onClick={() => handleDownload(selectedGroup, "both")}
                        className="px-4 py-2 rounded-lg bg-[#14B8A6] hover:bg-teal-600 text-white text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <Download className="w-4 h-4" />
                        Tout télécharger (.zip)
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {(["annulation", "reimpression"] as const).map((typeKey) => {
                    const pv = previewPvs[typeKey];
                    if (!pv) return null;
                    const isEditing = Boolean(editingPv[typeKey]);
                    return (
                      <div
                        key={typeKey}
                        className={`rounded-xl border p-6 shadow-sm space-y-4 ${cardBg}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-[#17365D]" />
                            <h3 className="font-semibold">{pv.titre}</h3>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() =>
                                setEditingPv((prev) => ({ ...prev, [typeKey]: !prev[typeKey] }))
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border ${
                                isEditing
                                  ? "bg-[#17365D] text-white border-[#17365D]"
                                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                              }`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              {isEditing ? "Terminer l'édition" : "Modifier"}
                            </button>
                            <button
                              onClick={() => handleDownload(selectedGroup, typeKey)}
                              className="px-3 py-1.5 rounded-lg bg-[#14B8A6] hover:bg-teal-600 text-white text-xs font-medium inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Télécharger .docx
                            </button>
                          </div>
                        </div>

                        {/* Aperçu fidèle au document Word UIR (modifiable en direct) */}
                        <div className="border border-slate-200 rounded-lg p-5 bg-white text-slate-800 space-y-3 text-sm">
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

                          {isEditing ? (
                            <input
                              type="text"
                              value={pv.titre || ""}
                              onChange={(e) => updatePvField(typeKey, "titre", e.target.value)}
                              className="w-full text-center font-bold text-base text-[#17365D] border border-slate-300 rounded px-2 py-1"
                            />
                          ) : (
                            <div className="text-center font-bold text-base text-[#17365D]">
                              {pv.titre}
                            </div>
                          )}

                          {(pv.entete || []).map((line: string, i: number) =>
                            isEditing ? (
                              <input
                                key={i}
                                type="text"
                                value={line}
                                onChange={(e) =>
                                  updatePvArrayItem(typeKey, "entete", i, e.target.value)
                                }
                                className="w-full text-center font-medium text-xs border border-slate-300 rounded px-2 py-1"
                              />
                            ) : (
                              <div key={i} className="text-center font-medium text-xs">
                                {line}
                              </div>
                            )
                          )}

                          {(pv.corps || []).map((para: string, i: number) =>
                            isEditing ? (
                              <textarea
                                key={i}
                                rows={4}
                                value={para}
                                onChange={(e) =>
                                  updatePvArrayItem(typeKey, "corps", i, e.target.value)
                                }
                                className="w-full leading-relaxed text-sm border border-slate-300 rounded p-2"
                              />
                            ) : (
                              <p key={i} className="leading-relaxed text-justify">
                                {para}
                              </p>
                            )
                          )}

                          {isEditing ? (
                            <input
                              type="text"
                              value={pv.ligne_date || ""}
                              onChange={(e) => updatePvField(typeKey, "ligne_date", e.target.value)}
                              className="w-full text-right italic border border-slate-300 rounded px-2 py-1"
                            />
                          ) : (
                            pv.ligne_date && (
                              <div className="text-right italic pt-2">{pv.ligne_date}</div>
                            )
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
                </>
              ) : (
                <div className={`rounded-xl border p-6 text-sm text-slate-400 ${cardBg}`}>
                  Sélectionnez un groupe dans « Regroupement des diplômes » puis cliquez sur «
                  Prévisualiser & Valider PV ».
                </div>
              )}
            </div>
          )}

          {/* 8. HISTORIQUE (propre à chaque utilisateur) */}
          {activeSection === "history" && (
            <div className={`rounded-xl border p-5 shadow-sm space-y-4 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">
                    Historique de {displayName || user.full_name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Chaque utilisateur consulte uniquement ses propres imports et PV générés.
                  </p>
                </div>
                {user.role === "admin" && (
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAllHistory}
                      onChange={(e) => setShowAllHistory(e.target.checked)}
                    />
                    Voir tout l'historique (Admin)
                  </label>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-400">
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Filière</th>
                      <th className="py-2 px-3">Motif</th>
                      <th className="py-2 px-3">Date édition</th>
                      <th className="py-2 px-3">Diplômes</th>
                      {showAllHistory && <th className="py-2 px-3">Utilisateur</th>}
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
                        {showAllHistory && <td className="py-2 px-3 text-xs">{p.owner}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 9. PARAMÈTRES (protégé par code d'accès + contient Référentiel des motifs + Dark/Light + Nom/Prénom) */}
          {activeSection === "settings" && (
            <div className="space-y-6">
              {!settingsUnlocked ? (
                <div className={`rounded-xl border p-6 shadow-sm max-w-md space-y-4 ${cardBg}`}>
                  <div className="flex items-center gap-2 text-[#17365D]">
                    <Lock className="w-5 h-5" />
                    <h2 className="text-lg font-semibold">Accès Paramètres & Référentiel</h2>
                  </div>
                  <p className="text-xs text-slate-400">
                    Entrez le code d'accès administrateur pour ouvrir les paramètres et le
                    référentiel des motifs.
                  </p>
                  {settingsCodeErr && (
                    <div className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded">
                      {settingsCodeErr}
                    </div>
                  )}
                  <form onSubmit={handleUnlockSettings} className="space-y-3">
                    <input
                      type="password"
                      value={settingsCodeInput}
                      onChange={(e) => setSettingsCodeInput(e.target.value)}
                      placeholder="Code d'accès"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800"
                      required
                    />
                    <button
                      type="submit"
                      className="w-full py-2 rounded-lg bg-[#17365D] hover:bg-[#2878C7] text-white text-sm font-medium"
                    >
                      Déverrouiller
                    </button>
                  </form>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSettingsTab("general")}
                      className={`px-4 py-2 rounded-lg text-sm font-medium ${
                        settingsTab === "general"
                          ? "bg-[#17365D] text-white"
                          : "bg-white border border-slate-300 text-slate-700"
                      }`}
                    >
                      Paramètres généraux
                    </button>
                    <button
                      onClick={() => setSettingsTab("motifs")}
                      className={`px-4 py-2 rounded-lg text-sm font-medium ${
                        settingsTab === "motifs"
                          ? "bg-[#17365D] text-white"
                          : "bg-white border border-slate-300 text-slate-700"
                      }`}
                    >
                      Référentiel des {motifsRef.length} motifs
                    </button>
                  </div>

                  {settingsTab === "general" ? (
                    <div className={`rounded-xl border p-6 shadow-sm max-w-xl space-y-4 ${cardBg}`}>
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-medium">Apparence</div>
                          <div className="text-xs text-slate-400">Mode clair ou mode sombre</div>
                        </div>
                        <button
                          onClick={() => setDarkMode(!darkMode)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium inline-flex items-center gap-2"
                        >
                          {darkMode ? (
                            <>
                              <Sun className="w-4 h-4 text-amber-400" /> Mode Clair
                            </>
                          ) : (
                            <>
                              <Moon className="w-4 h-4 text-[#17365D]" /> Mode Sombre
                            </>
                          )}
                        </button>
                      </div>

                      <div>
                        <label className="block text-sm font-medium mb-1">
                          Nom et Prénom de l'utilisateur
                        </label>
                        <input
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium mb-1">
                          Ville par défaut des PV
                        </label>
                        <input
                          type="text"
                          value={ville}
                          onChange={(e) => setVille(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium mb-1">
                          Date de secours (si absente dans Excel)
                        </label>
                        <input
                          type="text"
                          value={dateEditionFallback}
                          onChange={(e) => setDateEditionFallback(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium mb-1">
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
                  ) : (
                    <div className={`rounded-xl border p-5 shadow-sm space-y-4 ${cardBg}`}>
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <h3 className="text-lg font-semibold">
                          Référentiel des {motifsRef.length} motifs officiels
                        </h3>
                        <input
                          type="text"
                          value={searchMotif}
                          onChange={(e) => setSearchMotif(e.target.value)}
                          placeholder="Filtrer un motif..."
                          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm text-slate-800"
                        />
                      </div>
                      <div className="space-y-3 max-h-[540px] overflow-y-auto">
                        {filteredMotifs.map((m) => (
                          <div key={m.id} className="border border-slate-200 rounded-lg p-4 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold">
                                {m.id} — {m.libelle_original}
                              </span>
                              <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                {m.categorie}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400">
                              <strong>Annulation :</strong> {m.annulation?.texte_pluriel}
                            </p>
                            <p className="text-xs text-slate-400">
                              <strong>Réimpression :</strong> {m.reimpression?.texte_pluriel}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
