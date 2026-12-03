from app.models import AuditLog


def log(repos, user, action, entity="", entity_id="", details=None, avant=None, apres=None):
    """Journalise une opération (utilisateur, date, entité, valeurs avant/après)."""
    doc = AuditLog(user_id=(user or {}).get("_id", ""), user_email=(user or {}).get("email", ""), action=action,
                   entity=entity, entity_id=str(entity_id), details=details or {}, avant=avant, apres=apres)
    return repos.audit.insert(doc.to_mongo())
