import os

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import Session, with_loader_criteria

from .models import TenantOwned


def _positive_int(name: str, default: int) -> int:
    value = int(os.getenv(name, str(default)))
    if value < 1:
        raise ValueError(f"{name} must be greater than zero")
    return value


DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL must be configured")

engine = create_async_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_size=_positive_int("DB_POOL_SIZE", 5),
    max_overflow=_positive_int("DB_MAX_OVERFLOW", 10),
    pool_timeout=_positive_int("DB_POOL_TIMEOUT", 30),
    pool_recycle=_positive_int("DB_POOL_RECYCLE", 1800),
)


class TenantSyncSession(Session):
    pass


class TenantAsyncSession(AsyncSession):
    sync_session_class = TenantSyncSession


TENANT_MODELS = tuple(TenantOwned.__subclasses__())


@event.listens_for(TenantSyncSession, "do_orm_execute")
def apply_facility_scope(execute_state) -> None:
    if not execute_state.is_select or execute_state.execution_options.get("allow_unscoped"):
        return

    facility_id = execute_state.session.info.get("facility_id")
    if not facility_id:
        raise RuntimeError("A facility scope is required for hospital data queries")

    statement = execute_state.statement
    for model in TENANT_MODELS:
        statement = statement.options(
            with_loader_criteria(
                model,
                lambda entity: entity.facility_id == facility_id,
                include_aliases=True,
            )
        )
    execute_state.statement = statement


@event.listens_for(TenantSyncSession, "before_flush")
def enforce_facility_on_writes(session, _flush_context, _instances) -> None:
    facility_id = session.info.get("facility_id")
    for instance in session.new:
        if isinstance(instance, TenantOwned):
            if not facility_id:
                raise RuntimeError("A facility scope is required to write hospital data")
            if instance.facility_id and instance.facility_id != facility_id:
                raise RuntimeError("A hospital record cannot be assigned to another facility")
            instance.facility_id = facility_id

    for instance in session.dirty.union(session.deleted):
        if isinstance(instance, TenantOwned):
            if not facility_id or instance.facility_id != facility_id:
                raise RuntimeError("A hospital record cannot be changed outside its facility")


SessionLocal = async_sessionmaker(
    engine, expire_on_commit=False, class_=TenantAsyncSession
)


async def get_session():
    async with SessionLocal() as session:
        yield session
