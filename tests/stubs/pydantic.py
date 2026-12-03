"""Substitut minimal de pydantic v2, utilisé UNIQUEMENT si pydantic n'est pas installé (exécution hors ligne)."""
MISSING = object()


class _FieldInfo:
    def __init__(self, default=MISSING, default_factory=None, alias=None):
        self.default, self.default_factory, self.alias = default, default_factory, alias


def Field(default=MISSING, *, default_factory=None, alias=None, **kw):
    return _FieldInfo(default, default_factory, alias)


def ConfigDict(**kw):
    return kw


def field_validator(*a, **k):
    return lambda f: f


class BaseModel:
    def __init__(self, **kw):
        self.__dict__["_order"] = []
        for klass in reversed(type(self).__mro__):
            for name in getattr(klass, "__annotations__", {}):
                if name not in self._order:
                    self._order.append(name)
        for name in self._order:
            info = MISSING
            for klass in type(self).__mro__:
                if name in klass.__dict__:
                    info = klass.__dict__[name]
                    break
            alias = info.alias if isinstance(info, _FieldInfo) else None
            if alias and alias in kw:
                v = kw[alias]
            elif name in kw:
                v = kw[name]
            elif isinstance(info, _FieldInfo):
                v = info.default_factory() if info.default_factory else info.default
                if v is MISSING:
                    raise ValueError(f"champ requis : {name}")
            elif info is MISSING:
                raise ValueError(f"champ requis : {name}")
            else:
                v = info
            self.__dict__[name] = v

    def model_dump(self, by_alias=False):
        def dump(v):
            if isinstance(v, BaseModel):
                return v.model_dump(by_alias=by_alias)
            if isinstance(v, list):
                return [dump(x) for x in v]
            if isinstance(v, dict):
                return {k: dump(x) for k, x in v.items()}
            return v
        out = {}
        for name in self._order:
            info = None
            for klass in type(self).__mro__:
                if name in klass.__dict__:
                    info = klass.__dict__[name]
                    break
            key = info.alias if by_alias and isinstance(info, _FieldInfo) and info.alias else name
            out[key] = dump(self.__dict__[name])
        return out
