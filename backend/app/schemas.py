"""Pydantic v2 request and response schemas for the Loan Risk API."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator


class HomeOwnership(str, Enum):
    RENT = "RENT"
    OWN = "OWN"
    MORTGAGE = "MORTGAGE"
    OTHER = "OTHER"


class LoanIntent(str, Enum):
    PERSONAL = "PERSONAL"
    EDUCATION = "EDUCATION"
    MEDICAL = "MEDICAL"
    VENTURE = "VENTURE"
    HOMEIMPROVEMENT = "HOMEIMPROVEMENT"
    DEBTCONSOLIDATION = "DEBTCONSOLIDATION"


class LoanGrade(str, Enum):
    A = "A"
    B = "B"
    C = "C"
    D = "D"
    E = "E"
    F = "F"
    G = "G"


class DefaultOnFile(str, Enum):
    N = "N"
    Y = "Y"


class LoanApplicationRequest(BaseModel):
    """Input features matching the trained loan_risk_model.joblib pipeline."""

    applicant_name: str | None = Field(
        default=None,
        max_length=120,
        description="Optional display name for audit trail and UI reports.",
    )
    submitted_by_email: str | None = Field(
        default=None,
        max_length=160,
        description="Optional authenticated user email for per-user history scoping.",
    )
    submitted_by_role: str | None = Field(
        default=None,
        max_length=40,
        description="Optional role of the user submitting the request.",
    )
    person_age: int = Field(..., ge=18, le=100, description="Applicant age in years.")
    person_income: float = Field(..., gt=0, le=50_000_000, description="Annual gross income.")
    person_home_ownership: HomeOwnership = Field(
        ..., description="Home ownership status."
    )
    person_emp_length: float = Field(
        ..., ge=0, le=70, description="Employment length in years."
    )
    loan_intent: LoanIntent = Field(..., description="Purpose of the loan.")
    loan_grade: LoanGrade = Field(..., description="Assigned credit grade (A–G).")
    loan_amnt: float = Field(..., gt=0, le=10_000_000, description="Requested loan amount.")
    loan_int_rate: float = Field(
        ..., ge=1.0, le=45.0, description="Annual interest rate (%)."
    )
    loan_percent_income: float | None = Field(
        default=None,
        ge=0.0,
        le=5.0,
        description="Loan amount divided by annual income. Auto-computed if omitted.",
    )
    cb_person_default_on_file: DefaultOnFile = Field(
        ..., description="Whether credit bureau shows a historical default (Y/N)."
    )
    cb_person_cred_hist_length: int = Field(
        ..., ge=0, le=70, description="Length of credit history in years."
    )
    requested_tenure_months: int = Field(
        default=24, ge=6, le=120, description="Preferred loan repayment tenure in months."
    )

    @model_validator(mode="after")
    def compute_loan_percent_income(self) -> LoanApplicationRequest:
        if self.loan_percent_income is None:
            self.loan_percent_income = round(self.loan_amnt / self.person_income, 4)
        return self


class BatchLoanRequest(BaseModel):
    applications: list[LoanApplicationRequest] = Field(..., min_length=1, max_length=100)


class ShapFactor(BaseModel):
    feature: str
    label: str
    value: str
    shap_value: float
    impact: Literal["reduces_risk", "increases_risk"]
    magnitude: float
    description: str


class LoanRecommendation(BaseModel):
    recommended_amount: float
    suggested_tenure_months: int
    estimated_monthly_emi: float
    max_safe_loan_amount: float
    dti_ratio_percent: float
    improvement_tips: list[str]


class ModelSummaryInfo(BaseModel):
    model_name: str
    version: str
    calibrated_folds: int
    threshold: float


class ParameterAssessment(BaseModel):
    feature: str
    label: str
    entered_value: str
    status: Literal["Strong", "Acceptable", "Needs Attention", "High Risk"]
    benchmark_guideline: str
    plain_reason: str


class PredictionResponse(BaseModel):
    application_id: str
    applicant_name: str
    timestamp: str
    default_probability: float
    approval_probability: float
    risk_percentage: float
    credit_score: int
    risk_level: Literal["Low", "Medium", "High", "Critical"]
    decision: Literal["Eligible", "Manual Review", "Not Eligible"]
    predicted_label: int
    customer_segment: Literal["Prime", "Near-Prime", "Medium Risk", "High Risk"]
    decision_headline: str
    decision_explanation: str
    parameter_assessments: list[ParameterAssessment]
    input_summary: LoanApplicationRequest
    shap_factors: list[ShapFactor]
    recommendation: LoanRecommendation
    model_info: ModelSummaryInfo


class WhatIfRequest(BaseModel):
    baseline: LoanApplicationRequest
    scenario: LoanApplicationRequest


class WhatIfResponse(BaseModel):
    baseline: PredictionResponse
    scenario: PredictionResponse
    probability_delta: float
    credit_score_delta: int
    decision_changed: bool
    summary: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)
    application: LoanApplicationRequest | None = None
    last_prediction: PredictionResponse | None = None


class ChatResponse(BaseModel):
    reply: str
    suggested_questions: list[str]
    simulated_what_if: WhatIfResponse | None = None


class FeatureImportanceItem(BaseModel):
    feature: str
    label: str
    importance: float


class ModelMetadataResponse(BaseModel):
    model_name: str
    version: str
    target: str
    threshold: float
    sklearn_version: str
    xgboost_version: str
    calibrated_folds: int
    numeric_features: list[str]
    categorical_features: list[str]
    categories: dict[str, list[str]]
    numeric_medians: dict[str, float]
    global_feature_importances: list[FeatureImportanceItem]


class AuditRecord(BaseModel):
    application_id: str
    applicant_name: str
    submitted_by_email: str | None = None
    submitted_by_role: str | None = None
    timestamp: str
    loan_amnt: float
    person_income: float
    loan_grade: str
    loan_intent: str
    default_probability: float
    credit_score: int
    risk_level: str
    decision: str
    officer_status: Literal["Auto-Cleared", "Pending Review", "Officer Approved", "Officer Declined"] = "Auto-Cleared"
    officer_note: str | None = None


class ReviewActionRequest(BaseModel):
    officer_status: Literal["Officer Approved", "Officer Declined", "Pending Review"]
    officer_note: str | None = Field(default=None, max_length=500)


class DatasetInsightsResponse(BaseModel):
    total_records: int
    default_count: int
    non_default_count: int
    overall_default_rate_pct: float
    median_income: float
    median_loan_amount: float
    median_interest_rate: float
    grade_stats: list[dict[str, float | int | str]]
    intent_stats: list[dict[str, float | int | str]]
    home_ownership_stats: list[dict[str, float | int | str]]
    default_file_stats: list[dict[str, float | int | str]]
    income_bracket_stats: list[dict[str, float | int | str]]


class AnalyticsSummaryResponse(BaseModel):
    total_evaluated: int
    eligible_count: int
    manual_review_count: int
    not_eligible_count: int
    avg_default_probability: float
    avg_credit_score: int
    avg_loan_amount: float
    risk_distribution: dict[str, int]
    grade_breakdown: list[dict[str, float | int | str]]
    recent_applications: list[AuditRecord]


class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    database_connected: bool = False
    model_name: str | None = None
    version: str | None = None


# ================= AUTHENTICATION & USER MANAGEMENT SCHEMAS =================

UserRole = Literal["applicant", "customer", "analyst", "admin"]
UserStatus = Literal["active", "blocked"]


class UserRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    role: Literal["applicant", "customer"] = "applicant"


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserPublicResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: UserRole
    status: UserStatus
    department: str | None = None
    created_at: datetime
    last_login: datetime | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublicResponse


class AdminCreateUserRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    role: UserRole = "applicant"
    department: str | None = Field(default=None, max_length=120)


class AdminUpdateStatusRequest(BaseModel):
    status: UserStatus


class AdminUpdateRoleRequest(BaseModel):
    role: UserRole


class UserListResponse(BaseModel):
    total: int
    active_count: int
    blocked_count: int
    users: list[UserPublicResponse]
