"""Process-wide singletons, overridable in tests via FastAPI dependency_overrides."""

from functools import lru_cache
from secrets import compare_digest

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import Settings, get_settings
from .services.chain import Chain
from .services.store import Store


_operator_bearer = HTTPBearer(auto_error=False, scheme_name="Operator")


def require_operator(
    credentials: HTTPAuthorizationCredentials | None = Depends(_operator_bearer),
    settings: Settings = Depends(get_settings),
) -> None:
    token = settings.operator_api_token
    if not token or not token.get_secret_value().strip():
        raise HTTPException(403, "Escrituras de operador deshabilitadas")
    if credentials is None or not compare_digest(credentials.credentials.encode(), token.get_secret_value().encode()):
        raise HTTPException(401, "Se requiere una credencial de operador", headers={"WWW-Authenticate": "Bearer"})


def require_local_demo(settings: Settings = Depends(get_settings)) -> None:
    if not settings.local_demo_enabled:
        raise HTTPException(404, "Escenarios de demo deshabilitados")


@lru_cache
def get_store() -> Store:
    return Store(get_settings().database_path)


@lru_cache
def get_chain() -> Chain:
    return Chain(get_settings())


__all__ = ["Settings", "get_settings", "get_store", "get_chain", "require_operator", "require_local_demo"]
