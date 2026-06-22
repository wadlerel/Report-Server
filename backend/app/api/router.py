from fastapi import APIRouter

from app.api.endpoints import auth, reports, runs, datasources

router = APIRouter()

router.include_router(auth.router)
router.include_router(reports.router)
router.include_router(runs.router)
router.include_router(datasources.router)
router.include_router(datasources.reports_router)
