import asyncio
from getpass import getpass

from sqlalchemy import select

from .database import SessionLocal, engine
from .models import Facility, FacilityMembership, UserAccount, new_id
from .security import hash_password

ROLES = (
    "system_admin",
    "facility_admin",
    "receptionist",
    "doctor",
    "nurse",
    "laboratory_technician",
    "pharmacist",
    "accountant",
)


async def provision_user() -> None:
    email = input("Account email: ").strip().lower()
    full_name = input("Full name: ").strip()
    role = input(f"Role ({', '.join(ROLES)}): ").strip()
    if "@" not in email or len(email) > 254:
        raise ValueError("Enter a valid email address")
    if not full_name or len(full_name) > 160:
        raise ValueError("Full name must be between 1 and 160 characters")
    if role not in ROLES:
        raise ValueError("Choose one of the listed roles")

    password = getpass("Initial password (at least 12 characters): ")
    confirmation = getpass("Confirm password: ")
    if len(password) < 12:
        raise ValueError("Password must contain at least 12 characters")
    if password != confirmation:
        raise ValueError("Passwords do not match")

    async with SessionLocal() as session:
        facilities = (
            await session.scalars(
                select(Facility).execution_options(allow_unscoped=True)
            )
        ).all()
        if len(facilities) != 1:
            raise RuntimeError("Provisioning requires exactly one configured facility")
        existing = await session.scalar(
            select(UserAccount)
            .where(UserAccount.email == email)
            .execution_options(allow_unscoped=True)
        )
        if existing:
            raise ValueError("An account already uses that email")

        user = UserAccount(
            id=new_id(),
            email=email,
            full_name=full_name,
            password_hash=hash_password(password),
            is_active=True,
        )
        session.add(user)
        session.add(
            FacilityMembership(
                user_id=user.id,
                facility_id=facilities[0].id,
                role=role,
                is_active=True,
            )
        )
        await session.commit()


if __name__ == "__main__":
    try:
        asyncio.run(provision_user())
    finally:
        asyncio.run(engine.dispose())
