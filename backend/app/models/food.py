import uuid
from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Food(Base):
    """Catalog, custom, or cached Open Food Facts food item."""

    __tablename__ = "foods"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True
    )
    name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    brand: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    barcode: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    off_id: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    serving_size_g: Mapped[float] = mapped_column(Float, nullable=False, default=100.0)
    serving_label: Mapped[str] = mapped_column(String(80), nullable=False, default="1 serving")
    protein_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    calories: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    carbs_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    fat_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    diet_type: Mapped[str] = mapped_column(String(32), nullable=False, default="non_veg")
    is_favorite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_custom: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    user = relationship("User", back_populates="foods")
    food_logs = relationship("FoodLog", back_populates="food")


class FoodLog(Base):
    """A single logged food intake entry (protein-first, offline-sync idempotent)."""

    __tablename__ = "food_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    client_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, unique=True, nullable=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    food_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("foods.id", ondelete="SET NULL"), nullable=True
    )
    food_name: Mapped[str] = mapped_column(String(200), nullable=False)
    servings: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    protein_g: Mapped[float] = mapped_column(Float, nullable=False)
    calories: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    carbs_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    fat_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    meal_type: Mapped[str] = mapped_column(String(32), nullable=False, default="snack")
    source: Mapped[str] = mapped_column(String(32), nullable=False, default="manual")
    logged_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    logged_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    user = relationship("User", back_populates="food_logs")
    food = relationship("Food", back_populates="food_logs")
