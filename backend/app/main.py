from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401  Ensure all ORM models are registered on Base.metadata
from app.config import get_settings
from app.database import AsyncSessionLocal, Base, engine
from app.routers import auth, dashboard, exercises, foods, intelligence, workouts
from app.seeds.exercises_seed import seed_exercises
from app.seeds.staples_seed import seed_staple_foods


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize tables (dev/SQLite convenience) and seed exercises & staple foods on startup."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as session:
        await seed_exercises(session)
        await seed_staple_foods(session)
    yield


settings = get_settings()

app = FastAPI(
    title="GetFit API",
    version="1.0.0",
    description="Mobile-first gym and protein-focused nutrition tracker API.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(foods.router)
app.include_router(exercises.router)
app.include_router(workouts.router)
app.include_router(intelligence.router)


@app.get("/health", tags=["health"])
async def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "getfit-api"}
