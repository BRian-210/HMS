import hashlib
import os
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request, Response, status
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .database import get_session
from .models import (
    AuditEvent,
    Facility,
    FacilityMembership,
    LoginSession,
    UserAccount,
)

SESSION_COOKIE = "northstar_session"
SESSION_DURATION = timedelta(hours=12)
password_hash = PasswordHash.recommended()
DUMMY_PASSWORD_HASH = password_hash.hash(secrets.token_urlsafe(24))
ALLOWED_ORIGINS = {
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:8080,http://localhost:5173",
    ).split(",")
    if origin.strip()
}
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "true").lower() == "true"

ROLE_PERMISSIONS: dict[str, dict[str, set[str]]] = {
    "/api/auth/me": {"GET": {"system_admin", "facility_admin", "receptionist", "doctor", "nurse", "laboratory_technician", "pharmacist", "accountant"}},
    "/api/auth/logout": {"POST": {"system_admin", "facility_admin", "receptionist", "doctor", "nurse", "laboratory_technician", "pharmacist", "accountant"}},
    "/api/dashboard": {"GET": {"system_admin", "facility_admin", "receptionist", "doctor", "nurse", "laboratory_technician", "pharmacist", "accountant"}},
    "/api/patients": {
        "GET": {"system_admin", "facility_admin", "receptionist", "doctor", "nurse", "laboratory_technician", "pharmacist", "accountant"},
        "POST": {"system_admin", "facility_admin", "receptionist"},
    },
    "/api/appointments": {
        "GET": {"system_admin", "facility_admin", "receptionist", "doctor", "nurse"},
        "POST": {"system_admin", "facility_admin", "receptionist", "doctor"},
    },
    "/api/appointments/{appointment_id}": {"PATCH": {"system_admin", "facility_admin", "receptionist", "doctor", "nurse"}},
    "/api/departments": {
        "GET": {"system_admin", "facility_admin", "receptionist", "doctor", "nurse", "laboratory_technician", "pharmacist", "accountant"},
        "POST": {"system_admin", "facility_admin"},
    },
    "/api/departments/{department_id}": {"PATCH": {"system_admin", "facility_admin"}},
    "/api/staff": {"GET": {"system_admin", "facility_admin", "doctor", "nurse"}},
    "/api/staff/{staff_id}/shift": {"PATCH": {"system_admin", "facility_admin", "nurse"}},
    "/api/lab-results": {
        "GET": {"system_admin", "facility_admin", "doctor", "nurse", "laboratory_technician"},
        "POST": {"system_admin", "facility_admin", "doctor", "nurse"},
    },
    "/api/lab-results/{result_id}": {"PATCH": {"system_admin", "facility_admin", "doctor", "laboratory_technician"}},
    "/api/beds": {"GET": {"system_admin", "facility_admin", "doctor", "nurse"}},
    "/api/beds/{bed_id}": {"PATCH": {"system_admin", "facility_admin", "nurse"}},
    "/api/admissions": {
        "GET": {"system_admin", "facility_admin", "receptionist", "doctor", "nurse"},
        "POST": {"system_admin", "facility_admin", "doctor", "nurse"},
    },
    "/api/admissions/{admission_id}/discharge": {"PATCH": {"system_admin", "facility_admin", "doctor", "nurse"}},
    "/api/clinical-records": {
        "GET": {"system_admin", "facility_admin", "doctor", "nurse"},
        "POST": {"system_admin", "facility_admin", "doctor", "nurse"},
    },
    "/api/pharmacy": {"GET": {"system_admin", "facility_admin", "doctor", "nurse", "pharmacist"}},
    "/api/pharmacy/{medication_id}/stock": {"PATCH": {"system_admin", "facility_admin", "pharmacist"}},
    "/api/prescriptions": {
        "GET": {"system_admin", "facility_admin", "doctor", "nurse", "pharmacist"},
        "POST": {"system_admin", "facility_admin", "doctor"},
    },
    "/api/invoices": {"GET": {"system_admin", "facility_admin", "accountant"}},
    "/api/invoices/{invoice_id}/payments": {"POST": {"system_admin", "facility_admin", "accountant"}},
    "/api/payments": {"GET": {"system_admin", "facility_admin", "accountant"}},
    "/api/insurance-claims": {
        "GET": {"system_admin", "facility_admin", "accountant"},
        "POST": {"system_admin", "facility_admin", "accountant"},
    },
    "/api/insurance-claims/{claim_id}": {"PATCH": {"system_admin", "facility_admin", "accountant"}},
}


@dataclass(frozen=True)
class Principal:
    user_id: str
    facility_id: str
    facility_name: str
    email: str
    full_name: str
    role: str


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, stored_hash: str) -> bool:
    return password_hash.verify(password, stored_hash)


def _token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _aware_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


async def enforce_request_access(
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> None:
    path = request.url.path
    if not path.startswith("/api/"):
        return

    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")
        if origin not in ALLOWED_ORIGINS:
            raise HTTPException(status_code=403, detail="Request origin is not allowed")

    route = request.scope.get("route")
    route_path = getattr(route, "path", path)
    if route_path == "/api/auth/login":
        return

    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    auth_session = await session.scalar(
        select(LoginSession)
        .where(LoginSession.token_hash == _token_digest(token))
        .execution_options(allow_unscoped=True)
    )
    now = datetime.now(timezone.utc)
    if (
        not auth_session
        or auth_session.revoked_at is not None
        or _aware_utc(auth_session.expires_at) <= now
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session is invalid or expired")

    user = await session.scalar(
        select(UserAccount)
        .where(UserAccount.id == auth_session.user_id)
        .execution_options(allow_unscoped=True)
    )
    membership = await session.scalar(
        select(FacilityMembership)
        .where(
            FacilityMembership.user_id == auth_session.user_id,
            FacilityMembership.facility_id == auth_session.facility_id,
            FacilityMembership.is_active.is_(True),
        )
        .execution_options(allow_unscoped=True)
    )
    if not user or not user.is_active or not membership:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account is inactive")
    facility = await session.scalar(
        select(Facility)
        .where(Facility.id == membership.facility_id)
        .execution_options(allow_unscoped=True)
    )
    if not facility:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account facility is unavailable")

    session.info["facility_id"] = membership.facility_id
    permissions = ROLE_PERMISSIONS.get(route_path, {})
    if request.method not in permissions:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")
    if membership.role not in permissions[request.method]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")

    request.state.principal = Principal(
        user_id=user.id,
        facility_id=membership.facility_id,
        facility_name=facility.name,
        email=user.email,
        full_name=user.full_name,
        role=membership.role,
    )
    resource = request.url.path
    patient_id = request.query_params.get("patient_id")
    if patient_id:
        resource = f"{resource}?patient_id={patient_id}"
    session.add(
        AuditEvent(
            user_id=user.id,
            facility_id=membership.facility_id,
            action=f"{request.method} {route_path}",
            resource=resource,
        )
    )
    await session.commit()


async def create_login_session(
    user: UserAccount,
    membership: FacilityMembership,
    session: AsyncSession,
    response: Response,
) -> None:
    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + SESSION_DURATION
    session.add(
        LoginSession(
            token_hash=_token_digest(token),
            user_id=user.id,
            facility_id=membership.facility_id,
            expires_at=expires_at,
        )
    )
    session.add(
        AuditEvent(
            user_id=user.id,
            facility_id=membership.facility_id,
            action="auth.login",
            resource="session",
            created_at=datetime.now(timezone.utc),
        )
    )
    await session.commit()
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        max_age=int(SESSION_DURATION.total_seconds()),
        path="/api",
    )


def clear_login_cookie(response: Response) -> None:
    response.delete_cookie(
        key=SESSION_COOKIE,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/api",
    )
