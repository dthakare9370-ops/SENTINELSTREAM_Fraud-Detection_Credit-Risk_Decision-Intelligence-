"""FastAPI routes for loan risk prediction, explainability, what-if analysis, and PostgreSQL-backed analytics."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user, require_roles
from app.models.db_models import User
from app.predictor import predictor
from app.schemas import (
    AnalyticsSummaryResponse,
    AuditRecord,
    BatchLoanRequest,
    ChatRequest,
    ChatResponse,
    DatasetInsightsResponse,
    LoanApplicationRequest,
    ModelMetadataResponse,
    PredictionResponse,
    ReviewActionRequest,
    WhatIfRequest,
    WhatIfResponse,
)

router = APIRouter(prefix="/api/v1", tags=["Loan Risk Prediction"])


@router.post(
    "/predict",
    response_model=PredictionResponse,
    status_code=status.HTTP_200_OK,
    summary="Predict loan default risk with TreeSHAP explainability and persist to PostgreSQL",
)
def predict_loan_risk(
    payload: LoanApplicationRequest,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> PredictionResponse:
    try:
        return predictor.predict(payload, record_audit=True, db=db, current_user=current_user)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Prediction failed: {exc}",
        ) from exc


@router.post(
    "/predict/batch",
    response_model=list[PredictionResponse],
    status_code=status.HTTP_200_OK,
    summary="Batch predict loan default risk for up to 100 applications",
)
def predict_loan_risk_batch(
    payload: BatchLoanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst")),
) -> list[PredictionResponse]:
    try:
        return predictor.predict_batch(payload.applications, db=db, current_user=current_user)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Batch prediction failed: {exc}",
        ) from exc


@router.post(
    "/what-if",
    response_model=WhatIfResponse,
    status_code=status.HTTP_200_OK,
    summary="Compare baseline application against a modified scenario",
)
def simulate_what_if(payload: WhatIfRequest) -> WhatIfResponse:
    try:
        return predictor.run_what_if(payload)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"What-if simulation failed: {exc}",
        ) from exc


@router.post(
    "/assistant/chat",
    response_model=ChatResponse,
    status_code=status.HTTP_200_OK,
    summary="Ask the AI Risk Assistant about predictions, SHAP drivers, or what-if scenarios",
)
def assistant_chat(payload: ChatRequest) -> ChatResponse:
    try:
        return predictor.answer_chat(payload)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Assistant failed: {exc}",
        ) from exc


@router.get(
    "/model/info",
    response_model=ModelMetadataResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve loaded model metadata, feature schema, and global importances",
)
def get_model_info() -> ModelMetadataResponse:
    try:
        return predictor.get_model_metadata()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve model info: {exc}",
        ) from exc


@router.get(
    "/analytics/summary",
    response_model=AnalyticsSummaryResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve role-scoped evaluation metrics and audit trail from PostgreSQL",
)
def get_analytics_summary(
    email: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AnalyticsSummaryResponse:
    # Borrowers & existing customers can only inspect their own evaluations
    if current_user.role in ("applicant", "customer"):
        scoped_email = current_user.email
    else:
        scoped_email = email
    return predictor.get_analytics_summary(email=scoped_email, db=db)


@router.patch(
    "/analytics/applications/{application_id}/review",
    response_model=AuditRecord,
    status_code=status.HTTP_200_OK,
    summary="Update manual officer review status on an evaluated application (Officer/Admin)",
)
def review_application(
    application_id: str,
    payload: ReviewActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst")),
) -> AuditRecord:
    updated = predictor.update_officer_review(
        application_id=application_id,
        review=payload,
        reviewed_by_email=current_user.email,
        db=db,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Application {application_id} not found.",
        )
    return updated


@router.delete(
    "/analytics/history",
    status_code=status.HTTP_200_OK,
    summary="Clear prediction audit history (Admin only)",
)
def clear_analytics_history(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
) -> dict[str, int]:
    cleared = predictor.clear_history(db=db)
    return {"cleared": cleared}


@router.get(
    "/dataset/insights",
    response_model=DatasetInsightsResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve aggregated training dataset insights from credit_risk_dataset",
)
def get_dataset_insights(
    _: User = Depends(require_roles("admin", "analyst")),
) -> DatasetInsightsResponse:
    try:
        return predictor.get_dataset_insights()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to compute dataset insights: {exc}",
        ) from exc
