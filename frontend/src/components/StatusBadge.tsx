import { Badge } from "./ui";
import { STATUT_LABEL, TYPE_LABEL } from "../utils/format";

export function QualiteBadge({ statut }: { statut: string }) {
  const tone = ({ VALIDE: "green", A_VERIFIER: "amber", INCOMPLET: "blue", INCOHERENT: "red" } as const)[statut as "VALIDE"] || "gray";
  return <Badge tone={tone}>{STATUT_LABEL[statut] || statut}</Badge>;
}
export function DossierBadge({ statut }: { statut: string }) {
  return <Badge tone={statut === "traite" ? "green" : "gray"}>{statut === "traite" ? "Traité" : "En attente"}</Badge>;
}
export function TypeBadge({ type }: { type: string }) {
  return <Badge tone={type === "annulation" ? "red" : "cyan"}>{TYPE_LABEL[type] || type}</Badge>;
}
export function ValidationBadge({ statut }: { statut: string }) {
  return statut === "valide" ? <Badge tone="green">Validé</Badge>
    : statut === "valide_manuellement" ? <Badge tone="amber">Validé manuellement</Badge> : <Badge>{statut}</Badge>;
}
