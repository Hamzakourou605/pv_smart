"""Substitut minimal de pymongo (hors ligne uniquement) : seuls les imports sont nécessaires aux tests."""
ASCENDING, DESCENDING = 1, -1


class MongoClient:  # pragma: no cover
    def __init__(self, *a, **k):
        raise RuntimeError("pymongo n'est pas installé")
