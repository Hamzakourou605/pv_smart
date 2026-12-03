from collections import Counter, defaultdict


def dashboard(repos):
    dips = repos.diplomas.find({}, projection={"motif_id": 1, "motif_original": 1, "filiere": 1, "code_filiere": 1,
                                               "annee": 1, "statut_dossier": 1, "qualite.statut": 1})
    pvs = repos.pv.find({}, projection={"type": 1, "genere_le": 1, "reference": 1, "motif_libelle": 1,
                                         "genere_par": 1, "nb_laureats": 1, "filiere": 1})
    st = Counter((d.get("qualite") or {}).get("statut") for d in dips)
    by_motif = Counter(d.get("motif_original") or "—" for d in dips)
    by_fil = Counter(d.get("code_filiere") or d.get("filiere") or "—" for d in dips)
    by_year = Counter(d.get("annee") or "—" for d in dips)
    by_type = Counter(p["type"] for p in pvs)
    evol = defaultdict(Counter)
    for p in pvs:
        evol[p["genere_le"][:7]][p["type"]] += 1
    return {
        "kpi": {
            "total_diplomes": len(dips),
            "motifs_distincts": len({d.get("motif_id") for d in dips if d.get("motif_id")}),
            "pv_annulation": by_type.get("annulation", 0),
            "pv_reimpression": by_type.get("reimpression", 0),
            "en_attente": sum(1 for d in dips if d.get("statut_dossier") == "en_attente"),
            "traites": sum(1 for d in dips if d.get("statut_dossier") == "traite"),
            "a_verifier": st.get("A_VERIFIER", 0) + st.get("INCOHERENT", 0),
            "incomplets": st.get("INCOMPLET", 0),
        },
        "motifs": [{"name": k, "value": v} for k, v in by_motif.most_common(15)],
        "filieres": [{"name": k, "value": v} for k, v in by_fil.most_common(15)],
        "annees": [{"name": k, "value": v} for k, v in sorted(by_year.items())],
        "types": [{"name": k, "value": v} for k, v in by_type.items()],
        "evolution": [{"mois": m, "annulation": c.get("annulation", 0), "reimpression": c.get("reimpression", 0)}
                      for m, c in sorted(evol.items())],
        "activite": [{k: p.get(k) for k in ("reference", "type", "motif_libelle", "genere_par", "genere_le", "nb_laureats")}
                     for p in sorted(pvs, key=lambda x: x["genere_le"], reverse=True)[:10]],
        "qualite": dict(st),
    }


def quality_summary(repos):
    dips = repos.diplomas.find({})
    codes = Counter(a["code"] for d in dips for a in (d.get("qualite") or {}).get("anomalies", []))
    st = Counter((d.get("qualite") or {}).get("statut") for d in dips)
    return {"total": len(dips), "statuts": dict(st), "par_code": dict(codes)}


def anomalies(repos, statut=None, code=None, page=1, page_size=50):
    items = []
    for d in repos.diplomas.find({}, sort=[("ancienne_serie", 1)]):
        q = d.get("qualite") or {}
        if statut and q.get("statut") != statut:
            continue
        for a in q.get("anomalies", []):
            if code and a["code"] != code:
                continue
            items.append({"diploma_id": d["_id"], "ancienne_serie": d["ancienne_serie"], "filiere": d.get("filiere"),
                          "annee": d.get("annee"), "statut": q["statut"], **a})
    total, page_size = len(items), min(200, max(1, int(page_size)))
    s = (max(1, int(page)) - 1) * page_size
    return {"items": items[s:s + page_size], "total": total, "page": int(page), "page_size": page_size}
