from .base import Repository, clean_text, esc


class DiplomaRepository(Repository):
    def filter_from(self, q=None, serie=None, motif_id=None, code=None, annee=None, statut=None,
                    statut_dossier=None, filiere=None, pv_existant=None):
        f, and_ = {}, []
        if motif_id:
            f["motif_id"] = clean_text(motif_id, 20)
        if code:
            f["code_filiere"] = clean_text(code, 20)
        if filiere:
            f["filiere"] = clean_text(filiere)
        if annee:
            f["annee"] = clean_text(annee, 4)
        if statut:
            f["qualite.statut"] = clean_text(statut, 20)
        if statut_dossier:
            f["statut_dossier"] = clean_text(statut_dossier, 20)
        if pv_existant is not None:
            f["pv_existant"] = bool(pv_existant)
        if serie:
            s = esc(clean_text(serie, 30))
            and_.append({"$or": [{"ancienne_serie": {"$regex": "^" + s}}, {"nouvelle_serie": {"$regex": "^" + s}}]})
        if q:
            s = esc(clean_text(q, 60))
            and_.append({"$or": [{k: {"$regex": s, "$options": "i"}} for k in
                                 ("nom", "prenom", "ancienne_serie", "nouvelle_serie", "ancien_diplome", "motif_original")]})
        if and_:
            f["$and"] = and_
        return f

    def page(self, flt, page=1, page_size=50):
        page, page_size = max(1, int(page)), min(200, max(1, int(page_size)))
        total = self.count(flt)
        items = self.find(flt, sort=[("ancienne_serie", 1)], skip=(page - 1) * page_size, limit=page_size)
        return {"items": items, "total": total, "page": page, "page_size": page_size}

    def all_series(self):
        return {d["ancienne_serie"] for d in self.find({}, projection={"ancienne_serie": 1})}

    def by_series(self, series):
        return {d["ancienne_serie"]: d for d in self.find({"ancienne_serie": {"$in": list(series)}})}
