export const STATUT_LABEL: Record<string, string> = {
  VALIDE: "Valide", A_VERIFIER: "À vérifier", INCOMPLET: "Incomplet", INCOHERENT: "Incohérent",
};
export const TYPE_LABEL: Record<string, string> = { annulation: "Annulation", reimpression: "Réimpression" };
export const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: iso.length > 10 ? "short" : undefined }) : "—");
export function toCsv(rows: Record<string, any>[]) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const q = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return "\ufeff" + [cols.join(";"), ...rows.map((r) => cols.map((c) => q(r[c])).join(";"))].join("\n");
}
export function saveText(text: string, filename: string, mime = "text/csv;charset=utf-8") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
