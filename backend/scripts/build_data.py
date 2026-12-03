"""Génère backend/data/motifs.json et backend/data/templates/*.json.

Les 39 libellés sont conservés EXACTEMENT (fautes comprises). Les textes sont ensuite
stockés en entier dans le JSON : l'administrateur peut les modifier sans toucher au code.
Usage : python backend/scripts/build_data.py
"""
import json
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"

SIGNATAIRES = [
    {"nom": "Adil KAMEL", "fonction": "Responsable de la Scolarité"},
    {"nom": "Lina BENNANI", "fonction": "Directrice de la Scolarité"},
]

# ── familles d'effets : (annulation singulier, annulation pluriel, réimpression sing., réimpression plur.) ──
FAM = {
    "DAMAGED": (
        "a été endommagé et est devenu inutilisable. Par conséquent, il est désormais considéré comme invalide, et il a été décidé d'annuler ce diplôme.",
        "ont été endommagés et sont devenus inutilisables. Par conséquent, ils sont désormais considérés comme invalides, et il a été décidé d'annuler ces diplômes.",
        "a été endommagé et est devenu inutilisable ; il a donc été déclaré invalide.",
        "ont été endommagés et sont devenus inutilisables ; ils ont donc été déclarés invalides.",
    ),
    "DMGCHECK": (
        "est endommagé et ne peut plus être utilisé. Par conséquent, il est considéré comme invalide et son annulation a été décidée.",
        "sont endommagés et ne peuvent plus être utilisés. Par conséquent, ils sont considérés comme invalides et leur annulation a été décidée.",
        "est endommagé et ne peut plus être utilisé ; il a donc été déclaré invalide.",
        "sont endommagés et ne peuvent plus être utilisés ; ils ont donc été déclarés invalides.",
    ),
    "TORN": (
        "est déchiré et ne peut plus être utilisé. Par conséquent, il est considéré comme invalide et son annulation a été décidée.",
        "sont déchirés et ne peuvent plus être utilisés. Par conséquent, ils sont considérés comme invalides et leur annulation a été décidée.",
        "est déchiré et ne peut plus être utilisé ; il a donc été déclaré invalide.",
        "sont déchirés et ne peuvent plus être utilisés ; ils ont donc été déclarés invalides.",
    ),
    "PAPIER": (
        "est endommagé. Par conséquent, le diplôme concerné est considéré comme invalide et son annulation a été décidée.",
        "est endommagé. Par conséquent, les diplômes concernés sont considérés comme invalides et leur annulation a été décidée.",
        "est endommagé ; le diplôme concerné a donc été déclaré invalide.",
        "est endommagé ; les diplômes concernés ont donc été déclarés invalides.",
    ),
    "PRINT": (
        "présente une anomalie d’impression qui le rend inutilisable. Par conséquent, il est désormais considéré comme invalide et son annulation a été décidée.",
        "présentent une anomalie d’impression qui les rend inutilisables. Par conséquent, ils sont désormais considérés comme invalides et leur annulation a été décidée.",
        "présente une anomalie d’impression ; il a donc été déclaré invalide.",
        "présentent une anomalie d’impression ; ils ont donc été déclarés invalides.",
    ),
    "DEGRAD": (
        "présente un texte difficilement lisible qui le rend inutilisable. Par conséquent, il est considéré comme invalide et son annulation a été décidée.",
        "présentent un texte difficilement lisible qui les rend inutilisables. Par conséquent, ils sont considérés comme invalides et leur annulation a été décidée.",
        "présente un texte difficilement lisible ; il a donc été déclaré invalide.",
        "présentent un texte difficilement lisible ; ils ont donc été déclarés invalides.",
    ),
    "RECTIF": (
        "a nécessité une rectification afin de garantir l’exactitude des informations qui y figurent. Par conséquent, le diplôme initial a été déclaré invalide et son annulation a été décidée.",
        "ont nécessité une rectification afin de garantir l’exactitude des informations qui y figurent. Par conséquent, les diplômes initiaux ont été déclarés invalides et leur annulation a été décidée.",
        "a nécessité une rectification afin de garantir l’exactitude des informations qui y figurent.",
        "ont nécessité une rectification afin de garantir l’exactitude des informations qui y figurent.",
    ),
    "UPDATE": (
        "a nécessité une mise à jour de sa présentation. Par conséquent, le diplôme initial a été déclaré invalide et son annulation a été décidée.",
        "ont nécessité une mise à jour de leur présentation. Par conséquent, les diplômes initiaux ont été déclarés invalides et leur annulation a été décidée.",
        "a nécessité une mise à jour de sa présentation.",
        "ont nécessité une mise à jour de leur présentation.",
    ),
    "REPLACED": (
        "doit être remplacé par un duplicata. Par conséquent, le diplôme initial est déclaré invalide et son annulation a été décidée.",
        "doivent être remplacés par des duplicata. Par conséquent, les diplômes initiaux sont déclarés invalides et leur annulation a été décidée.",
        "doit être remplacé par un duplicata ; le diplôme initial a donc été déclaré invalide.",
        "doivent être remplacés par des duplicata ; les diplômes initiaux ont donc été déclarés invalides.",
    ),
}
SUJET = {
    "std": ("le diplôme portant le numéro de série {SERIE_ANCIENNE}", "les diplômes portant les numéros de série {SERIES_ANCIENNES}"),
    "papier": ("le papier du diplôme portant le numéro de série {SERIE_ANCIENNE}", "le papier des diplômes portant les numéros de série {SERIES_ANCIENNES}"),
}
SUJET_R = {
    "std": ("le diplôme concerné", "les diplômes concernés"),
    "papier": ("le papier du diplôme concerné", "le papier des diplômes concernés"),
}
FAM_SUJET = {"PAPIER": "papier"}
# intro se terminant par « que » : le sujet suit directement (pas de virgule)
# (n, libellé exact, catégorie, intro, famille, action_de_correction | None, validation_requise, note)
M = [
 (1, "Erreur texte de références décrets en arabe", "Erreur_texte_references", "Suite à une erreur relevée dans le texte des références des décrets, rédigé en langue arabe, figurant sur <LES> {PROMOTION},", "RECTIF", "à la correction du texte des références des décrets en langue arabe", False, ""),
 (2, "Insertion logo ABET", "Mention_complementaire", "Suite à l’insertion du logo ABET sur <LES> {PROMOTION},", "UPDATE", "à l’insertion du logo ABET", False, ""),
 (3, "Annulé (Diplôme endommagé)", "Diplome_endommage", "Suite à la vérification de l’état des diplômes {PROMOTION}, il a été constaté que", "DMGCHECK", None, False, ""),
 (4, "Intitulé de filière érroné", "Erreur_filiere_option", "Suite à une erreur relevée dans l’intitulé de la filière figurant sur <LES> {PROMOTION},", "RECTIF", "à la correction de l’intitulé du programme", False, ""),
 (5, "Mise à jour du texte de références décrets", "Erreur_texte_references", "Suite à une mise à jour du texte relatif aux références des décrets figurant sur <LES> {PROMOTION},", "RECTIF", "à la mise à jour du texte des références des décrets", False, ""),
 (6, "Papier diplôme endommagé", "Diplome_endommage", "Après vérification de l’état du support papier des diplômes {PROMOTION}, il a été constaté que", "PAPIER", None, False, ""),
 (7, "Saisie erronée de la date du jury : 26/07/2024 au lieu du 17/07/2024", "Erreur_date_jury_session", "Suite à une saisie erronée de la date du jury (26/07/2024 au lieu du 17/07/2024) sur <LES> {PROMOTION},", "RECTIF", "à la correction de la date du jury (17/07/2024 au lieu du 26/07/2024)", False, ""),
 (8, "Changement de l'option : ILSCM vers IM", "Erreur_filiere_option", "Suite au changement de l’option de ILSCM vers IM concernant <LES> {PROMOTION},", "UPDATE", "au changement de l’option (de ILSCM vers IM)", False, ""),
 (9, "Double impression", "Probleme_impression", "Suite à une double impression survenue lors de l’impression des diplômes {PROMOTION},", "PRINT", None, False, ""),
 (10, "Diplôme endommagé", "Diplome_endommage", "Suite à un constat d’endommagement concernant <LES> {PROMOTION},", "DAMAGED", None, False, ""),
 (11, "Bourrage papier", "Probleme_impression", "Suite à un incident de bourrage papier survenu lors de l’impression des diplômes {PROMOTION},", "DAMAGED", None, False, ""),
 (12, "Duplicata pour perte de diplôme (Refus de visa par l'UM5)", "Duplicata", "Dans le cadre de l’établissement d’un duplicata pour perte de diplôme (refus de visa par l’UM5),", "REPLACED", "à l’établissement d’un duplicata", True, "Contexte administratif (perte, refus de visa UM5) à confirmer avant génération définitive."),
 (13, "Défaut parmétrage imprimante (Portrait)", "Probleme_impression", "Suite à un défaut de paramétrage de l’imprimante (mode Portrait) survenu lors de l’impression des diplômes {PROMOTION},", "PRINT", None, False, ""),
 (14, "Impression inversée", "Probleme_impression", "Suite à une impression inversée constatée lors de l’impression des diplômes {PROMOTION},", "PRINT", None, False, ""),
 (15, "Parmétrage imprimente (Portrait_FC)", "Probleme_impression", "Suite à un défaut de paramétrage de l’imprimante (paramétrage « Portrait_FC ») survenu lors de l’impression des diplômes {PROMOTION},", "PRINT", None, False, ""),
 (16, "Annulé (Diplôme endommagé : Signature)", "Diplome_endommage", "Suite à un endommagement constaté au niveau de la signature <DES> {PROMOTION},", "DAMAGED", None, True, "La nature exacte de l’endommagement lié à la signature n’est pas précisée : à confirmer."),
 (17, "Annulé (Diplôme endommagé après signature)", "Diplome_endommage", "Suite à un endommagement constaté après la signature <DES> {PROMOTION},", "DAMAGED", None, False, ""),
 (18, "Bourrage", "Probleme_impression", "Suite à un incident de bourrage survenu lors de l’impression des diplômes {PROMOTION},", "DAMAGED", None, False, ""),
 (19, "Diplôme endommagé (déchirré)", "Diplome_endommage", "Après vérification, il a été constaté que", "TORN", None, False, ""),
 (20, "Annulé (Défaut d'impression)", "Probleme_impression", "Suite à un défaut d’impression constaté sur <LES> {PROMOTION},", "PRINT", None, False, ""),
 (21, "Annulé (erreur de la date du jury et la session de diplomation.", "Erreur_date_jury_session", "Suite à une erreur relevée dans la date du jury et dans la session de diplomation figurant sur <LES> {PROMOTION},", "RECTIF", "à la correction de la date du jury et de la session de diplomation", True, "Les valeurs erronées ne sont pas précisées dans le motif : à confirmer."),
 (22, "Annulé (Erreur texte de références décrets en arabe))", "Erreur_texte_references", "Suite à l’erreur constatée dans les références des décrets en arabe imprimées sur <LES> {PROMOTION},", "RECTIF", "à la correction des références des décrets en arabe", False, ""),
 (23, "Changement de numéro de la CIN après visa du MES", "Changement_document_identite", "Suite à un changement de numéro de la carte d’identité nationale intervenu après le visa du MES concernant <LES> {PROMOTION},", "RECTIF", "à la mise à jour du numéro de la carte d’identité nationale", True, "Le nouveau numéro n’est jamais repris dans le PV ; contexte administratif à confirmer."),
 (24, "Changement de numéro du passeport après visa du MES", "Changement_document_identite", "Suite à un changement de numéro du passeport intervenu après le visa du MES concernant <LES> {PROMOTION},", "RECTIF", "à la mise à jour du numéro du passeport", True, "Le nouveau numéro n’est jamais repris dans le PV ; contexte administratif à confirmer."),
 (25, 'Correction de l\'option : de "Logistique Internationale" vers "Supply Chain Management"', "Erreur_filiere_option", "Suite à la correction de l’option, de « Logistique Internationale » vers « Supply Chain Management », concernant <LES> {PROMOTION},", "UPDATE", "à la correction de l’option (de « Logistique Internationale » vers « Supply Chain Management »)", False, ""),
 (26, "Correction du lieu de naissance en arabe", "Erreur_etat_civil", "Suite à la correction du lieu de naissance en langue arabe figurant sur <LES> {PROMOTION},", "RECTIF", "à la correction du lieu de naissance en arabe", False, ""),
 (27, "Correction du prénom en arabe", "Erreur_etat_civil", "Suite à la correction du prénom en langue arabe figurant sur <LES> {PROMOTION},", "RECTIF", "à la correction du prénom en arabe", False, ""),
 (28, "Diplôme endommagé suite à un bourrage papier survenu lors de l'impression du logo CTI chez Grapho Pub", "Probleme_impression", "Suite à un bourrage papier survenu chez Grapho Pub lors de l’impression du logo CTI sur <LES> {PROMOTION},", "DAMAGED", None, False, ""),
 (29, "Défaut parmétrage imprimante", "Probleme_impression", "Suite à un défaut de paramétrage de l’imprimante survenu lors de l’impression des diplômes {PROMOTION},", "PRINT", None, False, ""),
 (30, "Dégradation de la qualité d'impression : texte difficilement lisible", "Probleme_impression", "Suite à une dégradation de la qualité d’impression des diplômes {PROMOTION}, rendant le texte difficilement lisible,", "DEGRAD", None, False, ""),
 (31, "Dégradation de la qualité d'impression : texte difficilement lisible)", "Probleme_impression", "Suite à la constatation d’une dégradation de la qualité d’impression (texte difficilement lisible) sur <LES> {PROMOTION},", "DEGRAD", None, False, ""),
 (32, "Erreur au niveau de la date de naissance", "Erreur_etat_civil", "Suite à une erreur relevée au niveau de la date de naissance figurant sur <LES> {PROMOTION},", "RECTIF", "à la correction de la date de naissance", False, ""),
 (33, "Erreur au niveau du lieu de naissance", "Erreur_etat_civil", "Suite à une erreur relevée au niveau du lieu de naissance figurant sur <LES> {PROMOTION},", "RECTIF", "à la correction du lieu de naissance", False, ""),
 (34, 'Erreur au niveau du nom en français ("OUCHANE" au lieu de "OUCHEN")', "Erreur_etat_civil", "Suite à une erreur relevée au niveau du nom en français (« OUCHANE » au lieu de « OUCHEN ») figurant sur <LES> {PROMOTION},", "RECTIF", "à la correction du nom en français (« OUCHEN » au lieu de « OUCHANE »)", False, ""),
 (35, "Erreur au niveau du prénom en arabe", "Erreur_etat_civil", "Suite à une erreur relevée au niveau du prénom en langue arabe figurant sur <LES> {PROMOTION},", "RECTIF", "à la correction du prénom en arabe", False, ""),
 (36, 'Manque de l\'option sur le diplôme : "International Accounting, Management Control and Auditing"', "Erreur_filiere_option", "Suite à l’absence de l’option « International Accounting, Management Control and Auditing » sur <LES> {PROMOTION},", "UPDATE", "à l’ajout de l’option « International Accounting, Management Control and Auditing »", False, ""),
 (37, "Papier diplôme endommagé (Bourrage papier)", "Diplome_endommage", "Suite à un bourrage papier ayant endommagé le papier des diplômes {PROMOTION},", "DAMAGED", None, False, ""),
 (38, "Signature du président dans la case de la signature de l'Université Mohammed V", "Erreur_signature", "Suite à l’apposition de la signature du président dans la case réservée à la signature de l’Université Mohammed V sur <LES> {PROMOTION},", "RECTIF", "à la correction de l’emplacement de la signature", True, "Mesure de correction exacte (nouvelle signature ?) à confirmer."),
 (39, "Supression d'un membre de « Directeur de thèse »", "Composition_jury_these", "Suite à la suppression d’un membre de la mention « Directeur de thèse » figurant sur <LES> {PROMOTION},", "RECTIF", "à la suppression d’un membre de la mention « Directeur de thèse »", True, "Le membre supprimé n’est pas identifié dans le motif : à confirmer."),
]

def clean(s):
    return " ".join(s.split())

def forms(intro, fam, sing):
    """Remplace <LES>/<DES> selon le nombre ; renvoie le texte du paragraphe."""
    i = 0 if sing else 1
    les, des = ("le diplôme", "les diplômes")[i], ("du diplôme", "des diplômes")[i]
    intro = intro.replace("<LES>", les).replace("<DES>", des)
    return intro

def build():
    motifs = []
    for n, lib, cat, intro, fam, action, valid, note in M:
        sk = FAM_SUJET.get(fam, "std")
        eA, eR = FAM[fam][:2], FAM[fam][2:]
        # intro "il a été constaté que" : phrase directe ; sinon l'intro finit par une virgule
        def para(sing, annul):
            i = 0 if sing else 1
            t = forms(intro, fam, sing)
            sujet = SUJET[sk][i] if annul else SUJET_R[sk][i]
            eff = (eA if annul else eR)[i]
            return clean(f"{t} {sujet} {eff}")
        base_req = ["ancienne_serie"]
        motifs.append({
            "id": f"MOTIF_{n:03d}",
            "libelle_original": lib,
            "categorie": cat,
            "annulation": {
                "titre": "PV d’annulation des diplômes",
                "texte_singulier": para(True, True),
                "texte_pluriel": para(False, True),
                "champs_obligatoires": base_req + (["date_jury", "session"] if n == 21 else []),
                "validation_requise": valid,
            },
            "reimpression": {
                "titre": "PV de réimpression des diplômes",
                "texte_singulier": para(True, False),
                "texte_pluriel": para(False, False),
                "action_correction": action,
                "champs_obligatoires": base_req + ["nouvelle_serie", "ancien_diplome", "filiere", "annee"]
                                         + (["date_jury", "session"] if n == 21 else []),
                "validation_requise": valid,
            },
            "note_validation": note,
            "statut": "a_verifier" if valid else "valide",
        })
    return motifs

STRUCT_ANN = {
    "type": "annulation", "kind": "structure",
    "titre_singulier": "PV d’annulation de diplôme", "titre_pluriel": "PV d’annulation des diplômes",
    "entete_singulier": ["Portant le numéro de série : {SERIE_ANCIENNE}"],
    "entete_pluriel": ["Portant les numéros de série : {SERIES_ANCIENNES}"],
    "formule_date": "Fait à {VILLE}, le {DATE_PV}",
    "ville_defaut": "Salé", "signataires": SIGNATAIRES,
}
STRUCT_REIMP = {
    "type": "reimpression", "kind": "structure",
    "titre_singulier": "PV de réimpression de diplôme", "titre_pluriel": "PV de réimpression des diplômes",
    "entete_singulier": ["Concernant {LE_LAUREAT} de la filière {FILIERE_TXT} de l'année {ANNEE}",
                         "Numéro de diplôme : {NUMEROS_DIPLOMES}",
                         "Portant le numéro de série : {SERIES_ANCIENNES}"],
    "entete_pluriel": ["Concernant {LE_LAUREAT} de la filière {FILIERE_TXT} de l'année {ANNEE}",
                       "Numéros de diplôme : {NUMEROS_DIPLOMES}",
                       "Portant les numéros de série : {SERIES_ANCIENNES}"],
    "cloture_avec_correction_singulier": "Nous avons donc procédé {ACTION_CORRECTION} et à la réimpression du diplôme {DU_LAUREAT} portant le numéro de série suivant : {SERIES_NOUVELLES}.",
    "cloture_avec_correction_pluriel": "Nous avons donc procédé {ACTION_CORRECTION} et à la réimpression des diplômes {DU_LAUREAT} portant les numéros de série suivants : {SERIES_NOUVELLES}.",
    "cloture_sans_correction_singulier": "Nous avons donc procédé à la réimpression du diplôme {DU_LAUREAT} portant le numéro de série suivant : {SERIES_NOUVELLES}.",
    "cloture_sans_correction_pluriel": "Nous avons donc procédé à la réimpression des diplômes {DU_LAUREAT} portant les numéros de série suivants : {SERIES_NOUVELLES}.",
    "diplome_inchange_singulier": "Le numéro de diplôme demeure inchangé.",
    "diplome_inchange_pluriel": "Les numéros de diplôme demeurent inchangés.",
    "diplome_modifie_singulier": "Le nouveau numéro de diplôme est : {NOUVEAUX_NUMEROS_DIPLOMES}.",
    "diplome_modifie_pluriel": "Les nouveaux numéros de diplôme sont : {NOUVEAUX_NUMEROS_DIPLOMES}.",
    "ville_defaut": "Salé", "formule_date": "Fait à {VILLE}, le {DATE_PV}", "signataires": SIGNATAIRES,
}

if __name__ == "__main__":
    (DATA / "templates").mkdir(parents=True, exist_ok=True)
    motifs = build()
    assert len(motifs) == 39
    dump = lambda p, o: p.write_text(json.dumps(o, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    dump(DATA / "motifs.json", motifs)
    dump(DATA / "templates" / "pv_annulation.json", STRUCT_ANN)
    dump(DATA / "templates" / "pv_reimpression.json", STRUCT_REIMP)
    print("OK", len(motifs), "motifs")
