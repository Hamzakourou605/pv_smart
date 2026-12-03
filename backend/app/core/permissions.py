RANK = {"lecteur": 1, "gestionnaire": 2, "administrateur": 3}


def allowed(role: str, minimum: str) -> bool:
    return RANK.get(role, 0) >= RANK[minimum]
