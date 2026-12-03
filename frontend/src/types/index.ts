export type Role = "administrateur" | "gestionnaire" | "lecteur";
export interface User { id: string; email: string; nom: string; role: Role; actif: boolean }
export interface Anomalie { code: string; niveau: string; message: string }
export interface Diploma {
  id: string; ancienne_serie: string; nouvelle_serie: string; ancien_diplome: string; nouveau_diplome: string;
  nom: string; prenom: string; genre: string; genre_source: string; filiere: string; code_filiere: string;
  option: string; date_jury: string; session: string; annee: string; motif_original: string; motif_id: string | null;
  date_edition: string; observations: string; pv_existant: boolean; statut_dossier: string;
  qualite: { statut: string; anomalies: Anomalie[] };
}
export interface Page<T> { items: T[]; total: number; page: number; page_size: number }
export interface TemplateBlock {
  titre: string; texte_singulier: string; texte_pluriel: string; action_correction?: string | null;
  champs_obligatoires: string[]; validation_requise: boolean;
}
export interface Motif {
  id: string; libelle_original: string; categorie: string; statut: string; note_validation: string;
  occurrences?: number;
  modeles?: Record<string, { version: number; valide: boolean; validation_requise: boolean } | null>;
}
export interface PVContenu {
  titre: string; entete: string[]; corps: string[]; ligne_date: string;
  signataires: { nom: string; fonction: string }[];
}
export interface PVResult {
  contenu?: PVContenu; erreurs: string[]; avertissements?: string[]; validation_requise?: boolean;
  modele_valide?: boolean; incoherents?: boolean; series_anciennes?: string[]; series_nouvelles?: string[];
}
export interface PVGroup { index: number; diploma_ids: string[]; nb: number; incompatibilites: string[]; pv: Record<string, PVResult> }
export interface PVDoc {
  id: string; reference: string; type: string; motif_id: string; motif_libelle: string; version_modele: number;
  series_anciennes: string[]; series_nouvelles: string[]; numeros_diplomes: string[]; filiere: string; annee: string;
  nb_laureats: number; date_pv: string; ville: string; contenu: PVContenu; texte_modifie: boolean;
  statut_validation: string; genere_par: string; genere_le: string;
}
