"""Core inference, TreeSHAP explainability, recommendation, and risk assistant service."""

from __future__ import annotations

import re
import threading
import uuid
from collections import Counter, defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import xgboost as xgb
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.model_loader import LoadedModelBundle, model_loader
from app.models.db_models import LoanApplication, User
from app.schemas import (
    AnalyticsSummaryResponse,
    AuditRecord,
    ChatRequest,
    ChatResponse,
    DatasetInsightsResponse,
    DefaultOnFile,
    FeatureImportanceItem,
    LoanApplicationRequest,
    LoanGrade,
    LoanRecommendation,
    ModelMetadataResponse,
    ModelSummaryInfo,
    ParameterAssessment,
    PredictionResponse,
    ReviewActionRequest,
    ShapFactor,
    WhatIfRequest,
    WhatIfResponse,
)

def _enum_val(value: Any) -> str:
    return str(value.value) if hasattr(value, "value") else str(value)

FEATURE_LABELS: dict[str, str] = {
    "person_age": "Applicant Age",
    "person_income": "Annual Income",
    "person_emp_length": "Employment Length",
    "loan_amnt": "Requested Loan Amount",
    "loan_int_rate": "Interest Rate",
    "loan_percent_income": "Loan-to-Income Ratio",
    "cb_person_cred_hist_length": "Credit History Length",
    "person_home_ownership": "Home Ownership",
    "loan_intent": "Loan Purpose",
    "loan_grade": "Credit Grade",
    "cb_person_default_on_file": "Prior Default on File",
}

MODEL_COLUMN_ORDER: list[str] = [
    "person_age",
    "person_income",
    "person_home_ownership",
    "person_emp_length",
    "loan_intent",
    "loan_grade",
    "loan_amnt",
    "loan_int_rate",
    "loan_percent_income",
    "cb_person_default_on_file",
    "cb_person_cred_hist_length",
]


def _format_feature_value(feature: str, raw_val: Any) -> str:
    if feature in ("person_income", "loan_amnt"):
        return f"${float(raw_val):,.0f}"
    if feature == "loan_int_rate":
        return f"{float(raw_val):.2f}%"
    if feature == "loan_percent_income":
        return f"{float(raw_val) * 100:.1f}%"
    if feature in ("person_emp_length", "cb_person_cred_hist_length", "person_age"):
        num = float(raw_val)
        return f"{int(num)} yrs" if num.is_integer() else f"{num:.1f} yrs"
    if feature == "cb_person_default_on_file":
        return "Yes (Historical Default)" if str(raw_val) == "Y" else "No Prior Default"
    return str(raw_val)


def _describe_shap_factor(feature: str, formatted_val: str, impact: str) -> str:
    direction = "increases default risk" if impact == "increases_risk" else "reduces default risk"
    label = FEATURE_LABELS.get(feature, feature)
    return f"{label} ({formatted_val}) {direction}"


def _calculate_emi(principal: float, annual_rate_pct: float, months: int) -> float:
    if principal <= 0 or months <= 0:
        return 0.0
    monthly_rate = (annual_rate_pct / 100.0) / 12.0
    if monthly_rate == 0:
        return round(principal / months, 2)
    factor = (1 + monthly_rate) ** months
    emi = principal * monthly_rate * factor / (factor - 1)
    return round(emi, 2)


class LoanRiskPredictor:
    """Service layer wrapping the calibrated XGBoost pipeline, TreeSHAP, and policy logic."""

    def __init__(self) -> None:
        self._audit_lock = threading.Lock()
        self._audit_log: deque[AuditRecord] = deque(maxlen=250)
        self._dataset_cache: DatasetInsightsResponse | None = None

    @staticmethod
    def _to_dataframe(payload: LoanApplicationRequest, bundle: LoadedModelBundle) -> pd.DataFrame:
        row = {
            "person_age": payload.person_age,
            "person_income": payload.person_income,
            "person_home_ownership": _enum_val(payload.person_home_ownership),
            "person_emp_length": payload.person_emp_length,
            "loan_intent": _enum_val(payload.loan_intent),
            "loan_grade": _enum_val(payload.loan_grade),
            "loan_amnt": payload.loan_amnt,
            "loan_int_rate": payload.loan_int_rate,
            "loan_percent_income": (
                payload.loan_percent_income
                if payload.loan_percent_income is not None
                else round(payload.loan_amnt / payload.person_income, 4)
            ),
            "cb_person_default_on_file": _enum_val(payload.cb_person_default_on_file),
            "cb_person_cred_hist_length": payload.cb_person_cred_hist_length,
        }
        cols = bundle.feature_names or MODEL_COLUMN_ORDER
        # Preserve exact training column order expected by ColumnTransformer
        ordered_cols = list(getattr(bundle.model, "feature_names_in_", cols))
        return pd.DataFrame([{col: row[col] for col in ordered_cols}])

    @staticmethod
    def _map_transformed_to_original(transformed_name: str, bundle: LoadedModelBundle) -> str:
        if transformed_name.startswith("num__"):
            return transformed_name[len("num__") :]
        if transformed_name.startswith("cat__"):
            rest = transformed_name[len("cat__") :]
            for cat_col in bundle.categorical_features:
                if rest.startswith(f"{cat_col}_"):
                    return cat_col
            return rest
        return transformed_name

    def _compute_shap_factors(
        self,
        df: pd.DataFrame,
        payload: LoanApplicationRequest,
        bundle: LoadedModelBundle,
    ) -> list[ShapFactor]:
        calibrated_list = getattr(bundle.model, "calibrated_classifiers_", [])
        if not calibrated_list:
            return []

        fold_contribs: list[np.ndarray] = []
        transformed_names = bundle.transformed_feature_names

        for cc in calibrated_list:
            pipeline = cc.estimator
            pre = pipeline.named_steps["preprocessor"]
            clf = pipeline.named_steps["classifier"]
            X_trans = pre.transform(df)
            if hasattr(X_trans, "toarray"):
                X_trans = X_trans.toarray()
            booster = clf.get_booster()
            # pred_contribs returns shape (n_samples, n_features + 1); last column is bias
            contribs = booster.predict(xgb.DMatrix(X_trans), pred_contribs=True)[0][:-1]
            fold_contribs.append(contribs)

        mean_contribs = np.mean(fold_contribs, axis=0)
        if len(transformed_names) != len(mean_contribs):
            transformed_names = [f"f_{i}" for i in range(len(mean_contribs))]

        grouped: dict[str, float] = defaultdict(float)
        for t_name, val in zip(transformed_names, mean_contribs):
            orig_feat = self._map_transformed_to_original(t_name, bundle)
            grouped[orig_feat] += float(val)

        raw_dict = df.iloc[0].to_dict()
        factors: list[ShapFactor] = []
        for feat, shap_val in grouped.items():
            impact = "increases_risk" if shap_val > 0 else "reduces_risk"
            formatted_val = _format_feature_value(feat, raw_dict.get(feat, ""))
            factors.append(
                ShapFactor(
                    feature=feat,
                    label=FEATURE_LABELS.get(feat, feat),
                    value=formatted_val,
                    shap_value=round(shap_val, 4),
                    impact=impact,
                    magnitude=round(abs(shap_val), 4),
                    description=_describe_shap_factor(feat, formatted_val, impact),
                )
            )

        factors.sort(key=lambda f: f.magnitude, reverse=True)
        return factors

    @staticmethod
    def _derive_risk_profile(
        default_prob: float,
        threshold: float,
    ) -> tuple[int, str, str, str, int]:
        # Smooth internal credit score (300 - 850) calibrated from default probability
        credit_score = int(round(max(300, min(850, 845 - (default_prob ** 0.72) * 515))))
        predicted_label = int(default_prob >= threshold)

        manual_review_floor = max(0.32, threshold - 0.15)
        if default_prob < manual_review_floor:
            decision = "Eligible"
        elif default_prob < threshold:
            decision = "Manual Review"
        else:
            decision = "Not Eligible"

        if default_prob < 0.18:
            risk_level = "Low"
            segment = "Prime"
        elif default_prob < manual_review_floor:
            risk_level = "Medium"
            segment = "Near-Prime"
        elif default_prob < threshold:
            risk_level = "High"
            segment = "Medium Risk"
        else:
            risk_level = "Critical"
            segment = "High Risk"

        return credit_score, risk_level, decision, segment, predicted_label

    @staticmethod
    def _build_recommendation(
        payload: LoanApplicationRequest,
        default_prob: float,
        decision: str,
        shap_factors: list[ShapFactor],
    ) -> LoanRecommendation:
        lpi = (
            payload.loan_percent_income
            if payload.loan_percent_income is not None
            else payload.loan_amnt / payload.person_income
        )
        max_safe = round(min(payload.person_income * 0.28, max(payload.loan_amnt, 2500.0)), 2)
        if decision == "Eligible":
            recommended_amt = round(payload.loan_amnt, 2)
        elif decision == "Manual Review":
            recommended_amt = round(min(payload.loan_amnt * 0.8, payload.person_income * 0.25), 2)
        else:
            recommended_amt = round(min(payload.loan_amnt * 0.55, payload.person_income * 0.18), 2)
        recommended_amt = max(1000.0, recommended_amt)

        if recommended_amt <= 5000:
            suggested_tenure = 12
        elif recommended_amt <= 15000:
            suggested_tenure = 24
        elif recommended_amt <= 30000:
            suggested_tenure = 36
        else:
            suggested_tenure = 48

        if payload.requested_tenure_months and decision == "Eligible":
            suggested_tenure = payload.requested_tenure_months

        emi = _calculate_emi(recommended_amt, payload.loan_int_rate, suggested_tenure)

        tips: list[str] = []
        top_risks = [f.feature for f in shap_factors if f.impact == "increases_risk"][:4]

        if "loan_percent_income" in top_risks or lpi > 0.30:
            tips.append(
                f"Reduce loan-to-income ratio below 25% (currently {lpi * 100:.1f}%) by lowering requested principal to ~${max_safe:,.0f}."
            )
        if "loan_int_rate" in top_risks or payload.loan_int_rate > 14.0:
            tips.append(
                "Compare secured or co-signed offers to lower interest rate below 12%, which significantly cuts repayment burden."
            )
        loan_grade_val = _enum_val(payload.loan_grade)
        default_file_val = _enum_val(payload.cb_person_default_on_file)

        if "loan_grade" in top_risks or loan_grade_val in ("D", "E", "F", "G"):
            tips.append(
                f"Current loan grade ({loan_grade_val}) carries elevated risk pricing; 6–12 months of on-time payments can improve grade tier."
            )
        if "cb_person_default_on_file" in top_risks or default_file_val == "Y":
            tips.append(
                "Resolve or settle the prior bureau default record and maintain zero delinquencies to unlock Prime eligibility."
            )
        if "person_emp_length" in top_risks or payload.person_emp_length < 2:
            tips.append(
                "Longer continuous employment tenure (2+ years) strengthens underwriting stability."
            )
        if not tips:
            if default_prob < 0.20:
                tips.append(
                    "Strong creditworthiness profile — eligible for standard Prime terms and flexible tenure options."
                )
            else:
                tips.append(
                    "Adding a co-applicant or extending tenure slightly can improve monthly debt-service coverage."
                )

        return LoanRecommendation(
            recommended_amount=recommended_amt,
            suggested_tenure_months=suggested_tenure,
            estimated_monthly_emi=emi,
            max_safe_loan_amount=max_safe,
            dti_ratio_percent=round(lpi * 100, 2),
            improvement_tips=tips[:4],
        )

    @staticmethod
    def _build_parameter_assessments(
        payload: LoanApplicationRequest,
        shap_factors: list[ShapFactor],
        decision: str,
        recommendation: LoanRecommendation,
    ) -> tuple[str, str, list[ParameterAssessment]]:
        shap_map = {f.feature: f for f in shap_factors}
        lpi = (
            payload.loan_percent_income
            if payload.loan_percent_income is not None
            else payload.loan_amnt / payload.person_income
        )
        lpi_pct = lpi * 100.0
        grade_val = _enum_val(payload.loan_grade)
        home_val = _enum_val(payload.person_home_ownership)
        intent_val = _enum_val(payload.loan_intent)
        default_val = _enum_val(payload.cb_person_default_on_file)

        assessments: list[ParameterAssessment] = []

        # 1. Loan-to-Income Ratio
        if lpi_pct <= 20:
            lpi_status = "Strong"
            lpi_reason = f"Your requested loan is only {lpi_pct:.1f}% of your annual income, leaving comfortable repayment headroom."
        elif lpi_pct <= 32:
            lpi_status = "Acceptable"
            lpi_reason = f"At {lpi_pct:.1f}% of annual income, your borrowing ratio is within standard affordability limits."
        elif lpi_pct <= 45:
            lpi_status = "Needs Attention"
            lpi_reason = f"Borrowing {lpi_pct:.1f}% of your annual income stretches monthly cash flow; under 30% is preferred."
        else:
            lpi_status = "High Risk"
            lpi_reason = f"A {lpi_pct:.1f}% loan-to-income ratio creates heavy repayment strain compared to your income."
        assessments.append(
            ParameterAssessment(
                feature="loan_percent_income",
                label="Loan-to-Income Ratio",
                entered_value=f"{lpi_pct:.1f}%",
                status=lpi_status,
                benchmark_guideline="Recommended: Under 30% of annual income",
                plain_reason=lpi_reason,
            )
        )

        # 2. Annual Income & Loan Amount
        if payload.person_income >= 60000:
            inc_status = "Strong"
            inc_reason = f"Strong gross annual income (${payload.person_income:,.0f}) supports consistent debt servicing."
        elif payload.person_income >= 35000:
            inc_status = "Acceptable"
            inc_reason = f"Annual income of ${payload.person_income:,.0f} meets baseline eligibility for moderate loan sizes."
        else:
            inc_status = "Needs Attention"
            inc_reason = f"Annual income of ${payload.person_income:,.0f} limits safe borrowing capacity to ~${recommendation.max_safe_loan_amount:,.0f}."
        assessments.append(
            ParameterAssessment(
                feature="person_income",
                label="Annual Income",
                entered_value=f"${payload.person_income:,.0f}",
                status=inc_status,
                benchmark_guideline="Higher verifiable income lowers repayment risk",
                plain_reason=inc_reason,
            )
        )

        # 3. Credit Grade
        if grade_val in ("A", "B"):
            g_status = "Strong"
            g_reason = f"Credit Grade {grade_val} reflects top-tier creditworthiness and lowest historical default rates."
        elif grade_val == "C":
            g_status = "Acceptable"
            g_reason = "Credit Grade C represents moderate risk and qualifies when income and debt ratio are healthy."
        elif grade_val == "D":
            g_status = "Needs Attention"
            g_reason = "Credit Grade D indicates elevated risk pricing; stricter income and zero-default checks apply."
        else:
            g_status = "High Risk"
            g_reason = f"Credit Grade {grade_val} sits in the highest risk tier and requires substantial risk mitigation."
        assessments.append(
            ParameterAssessment(
                feature="loan_grade",
                label="Credit Grade",
                entered_value=f"Grade {grade_val}",
                status=g_status,
                benchmark_guideline="Preferred: Grade A, B, or C",
                plain_reason=g_reason,
            )
        )

        # 4. Interest Rate
        if payload.loan_int_rate <= 10.5:
            r_status = "Strong"
            r_reason = f"A {payload.loan_int_rate:.2f}% rate keeps monthly installments low and affordable."
        elif payload.loan_int_rate <= 14.5:
            r_status = "Acceptable"
            r_reason = f"Interest rate of {payload.loan_int_rate:.2f}% is within standard market pricing."
        else:
            r_status = "High Risk"
            r_reason = f"An elevated {payload.loan_int_rate:.2f}% APR increases total interest burden and default risk."
        assessments.append(
            ParameterAssessment(
                feature="loan_int_rate",
                label="Interest Rate (APR)",
                entered_value=f"{payload.loan_int_rate:.2f}%",
                status=r_status,
                benchmark_guideline="Preferred: Below 14.0% APR",
                plain_reason=r_reason,
            )
        )

        # 5. Prior Default Record
        if default_val == "N":
            d_status = "Strong"
            d_reason = "No prior defaults appear on your credit bureau file, which strongly supports approval."
        else:
            d_status = "High Risk"
            d_reason = "A historical default is recorded on your credit file, significantly raising underwriting risk."
        assessments.append(
            ParameterAssessment(
                feature="cb_person_default_on_file",
                label="Credit Bureau Default History",
                entered_value="Clean (No Prior Default)" if default_val == "N" else "Prior Default Recorded",
                status=d_status,
                benchmark_guideline="Required for Prime: No prior defaults",
                plain_reason=d_reason,
            )
        )

        # 6. Employment Stability
        if payload.person_emp_length >= 3:
            e_status = "Strong"
            e_reason = f"{payload.person_emp_length:g} years of employment demonstrates reliable income continuity."
        elif payload.person_emp_length >= 1:
            e_status = "Acceptable"
            e_reason = f"{payload.person_emp_length:g} years of employment meets minimum tenure requirements."
        else:
            e_status = "Needs Attention"
            e_reason = "Under 1 year in your current role reduces income stability confidence."
        assessments.append(
            ParameterAssessment(
                feature="person_emp_length",
                label="Employment Tenure",
                entered_value=f"{payload.person_emp_length:g} yrs",
                status=e_status,
                benchmark_guideline="Preferred: 2+ years continuous employment",
                plain_reason=e_reason,
            )
        )

        # 7. Credit History & Home Ownership
        if payload.cb_person_cred_hist_length >= 4:
            ch_status = "Strong"
            ch_reason = f"{payload.cb_person_cred_hist_length} years of credit history provides a solid track record."
        elif payload.cb_person_cred_hist_length >= 2:
            ch_status = "Acceptable"
            ch_reason = f"{payload.cb_person_cred_hist_length} years of credit history meets basic length checks."
        else:
            ch_status = "Needs Attention"
            ch_reason = "Limited credit history (<2 years) makes long-term repayment consistency harder to verify."
        assessments.append(
            ParameterAssessment(
                feature="cb_person_cred_hist_length",
                label="Credit History Length",
                entered_value=f"{payload.cb_person_cred_hist_length} yrs",
                status=ch_status,
                benchmark_guideline="Preferred: 3+ years active credit history",
                plain_reason=ch_reason,
            )
        )

        home_map = {
            "OWN": ("Strong", "Owning your home outright lowers fixed monthly housing obligations."),
            "MORTGAGE": ("Strong", "Active mortgage status typically correlates with stable residential & credit standing."),
            "RENT": ("Acceptable", "Renting adds recurring housing expense factored into debt-service capacity."),
            "OTHER": ("Needs Attention", "Non-standard housing status receives conservative underwriting review."),
        }
        h_status, h_reason = home_map.get(home_val, ("Acceptable", "Standard housing review."))
        assessments.append(
            ParameterAssessment(
                feature="person_home_ownership",
                label="Housing Status",
                entered_value=home_val.title(),
                status=h_status,  # type: ignore[arg-type]
                benchmark_guideline="Own / Mortgage provides stronger asset stability",
                plain_reason=h_reason,
            )
        )

        # Headline & Summary Explanation referencing the most impactful drivers
        risk_drivers = [f for f in shap_factors if f.impact == "increases_risk"][:3]
        help_drivers = [f for f in shap_factors if f.impact == "reduces_risk"][:3]

        if decision == "Eligible":
            headline = "Congratulations — Your profile meets our loan eligibility criteria."
            pos_labels = ", ".join(f.label for f in help_drivers[:3]) or "your overall financial stability"
            explanation = (
                f"You qualify for a ${recommendation.recommended_amount:,.0f} loan over "
                f"{recommendation.suggested_tenure_months} months (est. ${recommendation.estimated_monthly_emi:,.2f}/mo). "
                f"Key strengths supporting your approval include {pos_labels}, with a manageable "
                f"loan-to-income ratio of {lpi_pct:.1f}%."
            )
        elif decision == "Manual Review":
            headline = "Your application qualifies for Manual Underwriter Review."
            neg_labels = ", ".join(f.label for f in risk_drivers[:2]) or "borrowing ratio"
            pos_labels = ", ".join(f.label for f in help_drivers[:2]) or "income profile"
            explanation = (
                f"Your application sits close to our automated approval boundary. While {pos_labels} work in your favor, "
                f"an underwriter will verify {neg_labels}. Adjusting the loan amount toward "
                f"${recommendation.recommended_amount:,.0f} can qualify you for instant approval."
            )
        else:
            headline = "Not Eligible Under Current Requested Terms"
            neg_details = "; ".join(
                f"{a.label} ({a.entered_value})"
                for a in assessments
                if a.status in ("High Risk", "Needs Attention")
            )
            if not neg_details:
                neg_details = ", ".join(f.label for f in risk_drivers[:3])
            explanation = (
                f"Your request could not be approved primarily due to: {neg_details}. "
                f"Based on your current income of ${payload.person_income:,.0f}, a safer borrowing target is "
                f"${recommendation.recommended_amount:,.0f} over {recommendation.suggested_tenure_months} months."
            )

        return headline, explanation, assessments

    def predict(
        self,
        payload: LoanApplicationRequest,
        record_audit: bool = True,
        db: Session | None = None,
        current_user: User | None = None,
    ) -> PredictionResponse:
        bundle = model_loader.get_bundle()
        df = self._to_dataframe(payload, bundle)

        proba = bundle.model.predict_proba(df)[0]
        default_prob = float(proba[1])
        approval_prob = float(1.0 - default_prob)

        credit_score, risk_level, decision, segment, predicted_label = self._derive_risk_profile(
            default_prob, bundle.threshold
        )
        shap_factors = self._compute_shap_factors(df, payload, bundle)
        recommendation = self._build_recommendation(payload, default_prob, decision, shap_factors)
        decision_headline, decision_explanation, parameter_assessments = self._build_parameter_assessments(
            payload, shap_factors, decision, recommendation
        )

        app_id = f"LN-{uuid.uuid4().hex[:8].upper()}"
        timestamp = datetime.now(timezone.utc).isoformat()
        applicant_name = (payload.applicant_name or "").strip() or f"Applicant {app_id[-4:]}"

        response = PredictionResponse(
            application_id=app_id,
            applicant_name=applicant_name,
            timestamp=timestamp,
            default_probability=round(default_prob, 4),
            approval_probability=round(approval_prob, 4),
            risk_percentage=round(default_prob * 100, 2),
            credit_score=credit_score,
            risk_level=risk_level,
            decision=decision,
            predicted_label=predicted_label,
            customer_segment=segment,
            decision_headline=decision_headline,
            decision_explanation=decision_explanation,
            parameter_assessments=parameter_assessments,
            input_summary=payload,
            shap_factors=shap_factors,
            recommendation=recommendation,
            model_info=ModelSummaryInfo(
                model_name=bundle.model_name,
                version=bundle.version,
                calibrated_folds=len(getattr(bundle.model, "calibrated_classifiers_", [])),
                threshold=round(bundle.threshold, 4),
            ),
        )

        if record_audit:
            officer_status = "Pending Review" if decision == "Manual Review" else "Auto-Cleared"
            submitted_email = (
                current_user.email if current_user is not None else payload.submitted_by_email
            )
            submitted_role = (
                current_user.role if current_user is not None else payload.submitted_by_role
            )
            lpi_val = (
                payload.loan_percent_income
                if payload.loan_percent_income is not None
                else round(payload.loan_amnt / payload.person_income, 4)
            )
            if db is not None:
                db_row = LoanApplication(
                    application_id=app_id,
                    user_id=current_user.id if current_user is not None else None,
                    applicant_name=applicant_name,
                    submitted_by_email=submitted_email,
                    submitted_by_role=submitted_role,
                    person_age=payload.person_age,
                    person_income=payload.person_income,
                    person_home_ownership=_enum_val(payload.person_home_ownership),
                    person_emp_length=payload.person_emp_length,
                    loan_intent=_enum_val(payload.loan_intent),
                    loan_grade=_enum_val(payload.loan_grade),
                    loan_amnt=payload.loan_amnt,
                    loan_int_rate=payload.loan_int_rate,
                    loan_percent_income=lpi_val,
                    cb_person_default_on_file=_enum_val(payload.cb_person_default_on_file),
                    cb_person_cred_hist_length=payload.cb_person_cred_hist_length,
                    requested_tenure_months=payload.requested_tenure_months,
                    default_probability=round(default_prob, 4),
                    credit_score=credit_score,
                    risk_level=risk_level,
                    decision=decision,
                    officer_status=officer_status,
                )
                db.add(db_row)
                db.commit()
            else:
                with self._audit_lock:
                    self._audit_log.appendleft(
                        AuditRecord(
                            application_id=app_id,
                            applicant_name=applicant_name,
                            submitted_by_email=submitted_email,
                            submitted_by_role=submitted_role,
                            timestamp=timestamp,
                            loan_amnt=payload.loan_amnt,
                            person_income=payload.person_income,
                            loan_grade=_enum_val(payload.loan_grade),
                            loan_intent=_enum_val(payload.loan_intent),
                            default_probability=round(default_prob, 4),
                            credit_score=credit_score,
                            risk_level=risk_level,
                            decision=decision,
                            officer_status=officer_status,  # type: ignore[arg-type]
                        )
                    )

        return response

    def predict_batch(
        self,
        applications: list[LoanApplicationRequest],
        db: Session | None = None,
        current_user: User | None = None,
    ) -> list[PredictionResponse]:
        return [
            self.predict(app, record_audit=True, db=db, current_user=current_user)
            for app in applications
        ]

    def run_what_if(self, request: WhatIfRequest) -> WhatIfResponse:
        baseline_res = self.predict(request.baseline, record_audit=False)
        scenario_res = self.predict(request.scenario, record_audit=False)
        prob_delta = round(scenario_res.default_probability - baseline_res.default_probability, 4)
        score_delta = scenario_res.credit_score - baseline_res.credit_score
        decision_changed = scenario_res.decision != baseline_res.decision

        direction = "decreased" if prob_delta < 0 else "increased" if prob_delta > 0 else "remained unchanged"
        summary = (
            f"Default risk {direction} by {abs(prob_delta) * 100:.2f} percentage points "
            f"(Score: {baseline_res.credit_score} -> {scenario_res.credit_score})."
        )
        if decision_changed:
            summary += f" Decision shifted from {baseline_res.decision} to {scenario_res.decision}."

        return WhatIfResponse(
            baseline=baseline_res,
            scenario=scenario_res,
            probability_delta=prob_delta,
            credit_score_delta=score_delta,
            decision_changed=decision_changed,
            summary=summary,
        )

    def answer_chat(self, request: ChatRequest) -> ChatResponse:
        bundle = model_loader.get_bundle()
        msg = request.message.strip()
        lower = msg.lower()
        app = request.application
        pred = request.last_prediction

        if app is not None and pred is None:
            pred = self.predict(app, record_audit=False)

        # Check for live what-if intent in natural language when baseline application exists
        simulated: WhatIfResponse | None = None
        if app is not None and any(
            kw in lower for kw in ("what if", "if i", "reduce", "increase", "change", "lower", "raise")
        ):
            updated = app.model_copy(deep=True)
            changed = False

            amt_match = re.search(r"(?:loan|amount|borrow)\D{0,15}(\d[\d,]*)", lower)
            if amt_match:
                val = float(amt_match.group(1).replace(",", ""))
                if 100 <= val <= 10_000_000:
                    updated.loan_amnt = val
                    updated.loan_percent_income = round(val / updated.person_income, 4)
                    changed = True

            inc_match = re.search(r"(?:income|salary|earn)\D{0,15}(\d[\d,]*)", lower)
            if inc_match:
                val = float(inc_match.group(1).replace(",", ""))
                if val > 0:
                    updated.person_income = val
                    updated.loan_percent_income = round(updated.loan_amnt / val, 4)
                    changed = True

            rate_match = re.search(r"(?:rate|interest|apr)\D{0,15}(\d+(?:\.\d+)?)", lower)
            if rate_match:
                val = float(rate_match.group(1))
                if 1.0 <= val <= 45.0:
                    updated.loan_int_rate = val
                    changed = True

            grade_match = re.search(r"grade\s*(?:to|is|=|:)?\s*([a-g])\b", lower)
            if grade_match:
                updated.loan_grade = LoanGrade(grade_match.group(1).upper())
                changed = True

            if "no default" in lower or "clear default" in lower:
                updated.cb_person_default_on_file = DefaultOnFile.N
                changed = True

            if changed:
                simulated = self.run_what_if(WhatIfRequest(baseline=app, scenario=updated))
                reply = (
                    f"Simulated with the live {bundle.model_name} model: {simulated.summary} "
                    f"New default risk is {simulated.scenario.risk_percentage:.2f}% "
                    f"({simulated.scenario.decision}, Credit Score {simulated.scenario.credit_score})."
                )
                return ChatResponse(
                    reply=reply,
                    suggested_questions=[
                        "Why did my original risk score look like that?",
                        "What loan amount is safest for my income?",
                        "What are the bank eligibility thresholds?",
                    ],
                    simulated_what_if=simulated,
                )

        if any(kw in lower for kw in ("why", "factor", "shap", "explain", "reason", "reject", "score")):
            if pred is None:
                reply = (
                    "Submit or load a loan application first so I can inspect the exact TreeSHAP "
                    "contributions driving that applicant's risk score."
                )
            else:
                risk_drivers = [f for f in pred.shap_factors if f.impact == "increases_risk"][:3]
                help_drivers = [f for f in pred.shap_factors if f.impact == "reduces_risk"][:2]
                risk_txt = (
                    ", ".join(f"{f.label} ({f.value}, +{f.shap_value:.2f})" for f in risk_drivers)
                    or "no major negative drivers"
                )
                help_txt = (
                    ", ".join(f"{f.label} ({f.value}, {f.shap_value:.2f})" for f in help_drivers)
                    or "none"
                )
                reply = (
                    f"For {pred.applicant_name}, the calibrated {bundle.model_name} model predicts a "
                    f"{pred.risk_percentage:.2f}% default probability (Decision: {pred.decision}, "
                    f"Credit Score: {pred.credit_score}).\n\n"
                    f"• Top risk-increasing factors (TreeSHAP): {risk_txt}.\n"
                    f"• Top protective factors: {help_txt}."
                )
        elif any(kw in lower for kw in ("recommend", "improve", "tip", "eligible", "amount", "emi")):
            if pred is None:
                reply = (
                    f"Under current underwriting rules, applicants with default risk below "
                    f"{(bundle.threshold - 0.15) * 100:.1f}% are Eligible, up to {bundle.threshold * 100:.1f}% "
                    f"go to Manual Review, and {bundle.threshold * 100:.1f}%+ are Not Eligible. "
                    f"Run an evaluation to get personalized loan sizing."
                )
            else:
                rec = pred.recommendation
                tips_joined = " ".join(f"({i+1}) {t}" for i, t in enumerate(rec.improvement_tips))
                reply = (
                    f"Recommended safe loan size is ${rec.recommended_amount:,.0f} over "
                    f"{rec.suggested_tenure_months} months (estimated EMI ${rec.estimated_monthly_emi:,.2f}/mo, "
                    f"DTI {rec.dti_ratio_percent:.1f}%). Actionable steps: {tips_joined}"
                )
        elif any(kw in lower for kw in ("policy", "threshold", "model", "how", "rule")):
            reply = (
                f"SentinelStream uses a 5-fold calibrated {bundle.model_name} v{bundle.version} classifier "
                f"with an optimized decision threshold of {bundle.threshold:.4f} ({bundle.threshold * 100:.2f}%).\n"
                f"• Eligible: default probability < {(bundle.threshold - 0.15) * 100:.1f}%\n"
                f"• Manual Review: {(bundle.threshold - 0.15) * 100:.1f}% to {bundle.threshold * 100:.1f}%\n"
                f"• Not Eligible: >= {bundle.threshold * 100:.1f}%"
            )
        else:
            if pred is not None:
                reply = (
                    f"Current evaluation for {pred.applicant_name}: {pred.decision} "
                    f"({pred.risk_percentage:.2f}% default risk, Credit Score {pred.credit_score}, "
                    f"Segment: {pred.customer_segment}). Ask me why this decision was made, "
                    f"or try a scenario like 'What if loan amount is 8000 and grade is B?'."
                )
            else:
                reply = (
                    "I'm the SentinelStream AI Risk Assistant. Evaluate an applicant on the Loan Assessment tab, "
                    "then ask me to explain the SHAP drivers, check policy thresholds, or run live what-if scenarios."
                )

        return ChatResponse(
            reply=reply,
            suggested_questions=[
                "Why did the model give this risk score?",
                "What if loan amount is 6000 and grade is B?",
                "How can the applicant improve eligibility?",
                "Explain the policy decision thresholds",
            ],
            simulated_what_if=simulated,
        )

    def get_model_metadata(self) -> ModelMetadataResponse:
        bundle = model_loader.get_bundle()
        calibrated_list = getattr(bundle.model, "calibrated_classifiers_", [])
        grouped_imp: dict[str, float] = defaultdict(float)

        if calibrated_list:
            importances = []
            for cc in calibrated_list:
                clf = cc.estimator.named_steps["classifier"]
                if hasattr(clf, "feature_importances_"):
                    importances.append(clf.feature_importances_)
            if importances:
                mean_imp = np.mean(importances, axis=0)
                names = bundle.transformed_feature_names
                if len(names) == len(mean_imp):
                    for t_name, imp in zip(names, mean_imp):
                        orig = self._map_transformed_to_original(t_name, bundle)
                        grouped_imp[orig] += float(imp)

        total_imp = sum(grouped_imp.values()) or 1.0
        imp_items = [
            FeatureImportanceItem(
                feature=feat,
                label=FEATURE_LABELS.get(feat, feat),
                importance=round((val / total_imp) * 100, 2),
            )
            for feat, val in grouped_imp.items()
        ]
        imp_items.sort(key=lambda x: x.importance, reverse=True)

        return ModelMetadataResponse(
            model_name=bundle.model_name,
            version=bundle.version,
            target=bundle.target,
            threshold=round(bundle.threshold, 4),
            sklearn_version=bundle.sklearn_version,
            xgboost_version=bundle.xgboost_version,
            calibrated_folds=len(calibrated_list),
            numeric_features=bundle.numeric_features,
            categorical_features=bundle.categorical_features,
            categories=bundle.categories,
            numeric_medians=bundle.numeric_medians,
            global_feature_importances=imp_items,
        )

    def get_analytics_summary(
        self,
        email: str | None = None,
        db: Session | None = None,
    ) -> AnalyticsSummaryResponse:
        if db is not None:
            stmt = select(LoanApplication).order_by(LoanApplication.created_at.desc())
            if email:
                stmt = stmt.where(LoanApplication.submitted_by_email == email.strip().lower())
            rows = list(db.scalars(stmt.limit(250)).all())
            records = [
                AuditRecord(
                    application_id=r.application_id,
                    applicant_name=r.applicant_name,
                    submitted_by_email=r.submitted_by_email,
                    submitted_by_role=r.submitted_by_role,
                    timestamp=r.created_at.isoformat(),
                    loan_amnt=r.loan_amnt,
                    person_income=r.person_income,
                    loan_grade=r.loan_grade,
                    loan_intent=r.loan_intent,
                    default_probability=r.default_probability,
                    credit_score=r.credit_score,
                    risk_level=r.risk_level,
                    decision=r.decision,
                    officer_status=r.officer_status,  # type: ignore[arg-type]
                    officer_note=r.officer_note,
                )
                for r in rows
            ]
        else:
            with self._audit_lock:
                records = list(self._audit_log)

            if email:
                target = email.strip().lower()
                records = [
                    r
                    for r in records
                    if (r.submitted_by_email or "").strip().lower() == target
                ]

        total = len(records)
        if total == 0:
            return AnalyticsSummaryResponse(
                total_evaluated=0,
                eligible_count=0,
                manual_review_count=0,
                not_eligible_count=0,
                avg_default_probability=0.0,
                avg_credit_score=0,
                avg_loan_amount=0.0,
                risk_distribution={"Low": 0, "Medium": 0, "High": 0, "Critical": 0},
                grade_breakdown=[],
                recent_applications=[],
            )

        decision_counts = Counter(r.decision for r in records)
        risk_counts = Counter(r.risk_level for r in records)
        grade_groups: dict[str, list[AuditRecord]] = defaultdict(list)
        for r in records:
            grade_groups[r.loan_grade].append(r)

        grade_breakdown = []
        for grade in sorted(grade_groups.keys()):
            items = grade_groups[grade]
            grade_breakdown.append(
                {
                    "grade": grade,
                    "count": len(items),
                    "avg_risk_pct": round(
                        sum(i.default_probability for i in items) / len(items) * 100, 2
                    ),
                }
            )

        return AnalyticsSummaryResponse(
            total_evaluated=total,
            eligible_count=decision_counts.get("Eligible", 0),
            manual_review_count=decision_counts.get("Manual Review", 0),
            not_eligible_count=decision_counts.get("Not Eligible", 0),
            avg_default_probability=round(
                sum(r.default_probability for r in records) / total, 4
            ),
            avg_credit_score=int(round(sum(r.credit_score for r in records) / total)),
            avg_loan_amount=round(sum(r.loan_amnt for r in records) / total, 2),
            risk_distribution={
                "Low": risk_counts.get("Low", 0),
                "Medium": risk_counts.get("Medium", 0),
                "High": risk_counts.get("High", 0),
                "Critical": risk_counts.get("Critical", 0),
            },
            grade_breakdown=grade_breakdown,
            recent_applications=records[:50],
        )

    def update_officer_review(
        self,
        application_id: str,
        review: ReviewActionRequest,
        reviewed_by_email: str | None = None,
        db: Session | None = None,
    ) -> AuditRecord | None:
        if db is not None:
            row = db.scalar(
                select(LoanApplication).where(
                    LoanApplication.application_id == application_id
                )
            )
            if row is None:
                return None
            row.officer_status = review.officer_status
            row.officer_note = review.officer_note
            row.reviewed_by_email = reviewed_by_email
            db.commit()
            db.refresh(row)
            return AuditRecord(
                application_id=row.application_id,
                applicant_name=row.applicant_name,
                submitted_by_email=row.submitted_by_email,
                submitted_by_role=row.submitted_by_role,
                timestamp=row.created_at.isoformat(),
                loan_amnt=row.loan_amnt,
                person_income=row.person_income,
                loan_grade=row.loan_grade,
                loan_intent=row.loan_intent,
                default_probability=row.default_probability,
                credit_score=row.credit_score,
                risk_level=row.risk_level,
                decision=row.decision,
                officer_status=row.officer_status,  # type: ignore[arg-type]
                officer_note=row.officer_note,
            )

        with self._audit_lock:
            for idx, rec in enumerate(self._audit_log):
                if rec.application_id == application_id:
                    updated = rec.model_copy(
                        update={
                            "officer_status": review.officer_status,
                            "officer_note": review.officer_note,
                        }
                    )
                    self._audit_log[idx] = updated
                    return updated
        return None

    def get_dataset_insights(self) -> DatasetInsightsResponse:
        if self._dataset_cache is not None:
            return self._dataset_cache

        csv_candidates = [
            Path(__file__).resolve().parent.parent.parent / "credit_risk_dataset (1).csv",
            Path(__file__).resolve().parent.parent / "models" / "credit_risk_dataset.csv",
        ]
        csv_path = next((p for p in csv_candidates if p.exists()), None)
        if csv_path is None:
            raise FileNotFoundError("credit_risk_dataset (1).csv not found for dataset insights.")

        df = pd.read_csv(csv_path)
        total = int(len(df))
        defaults = int(df["loan_status"].sum())
        non_defaults = total - defaults

        grade_df = df.groupby("loan_grade", as_index=False)["loan_status"].agg(["count", "mean"])
        grade_stats = [
            {
                "grade": str(row["loan_grade"]),
                "count": int(row["count"]),
                "default_rate_pct": round(float(row["mean"]) * 100, 2),
            }
            for _, row in grade_df.sort_values("loan_grade").iterrows()
        ]

        intent_df = df.groupby("loan_intent", as_index=False)["loan_status"].agg(["count", "mean"])
        intent_stats = [
            {
                "intent": str(row["loan_intent"]),
                "count": int(row["count"]),
                "default_rate_pct": round(float(row["mean"]) * 100, 2),
            }
            for _, row in intent_df.sort_values("mean", ascending=False).iterrows()
        ]

        home_df = df.groupby("person_home_ownership", as_index=False)["loan_status"].agg(["count", "mean"])
        home_stats = [
            {
                "home_ownership": str(row["person_home_ownership"]),
                "count": int(row["count"]),
                "default_rate_pct": round(float(row["mean"]) * 100, 2),
            }
            for _, row in home_df.sort_values("count", ascending=False).iterrows()
        ]

        def_df = df.groupby("cb_person_default_on_file", as_index=False)["loan_status"].agg(["count", "mean"])
        default_file_stats = [
            {
                "status": "Prior Default (Y)" if str(row["cb_person_default_on_file"]) == "Y" else "No Prior Default (N)",
                "count": int(row["count"]),
                "default_rate_pct": round(float(row["mean"]) * 100, 2),
            }
            for _, row in def_df.iterrows()
        ]

        bins = [0, 30000, 50000, 75000, 120000, float("inf")]
        labels = ["<$30k", "$30k–$50k", "$50k–$75k", "$75k–$120k", "$120k+"]
        df["income_bracket"] = pd.cut(df["person_income"], bins=bins, labels=labels, right=False)
        inc_df = df.groupby("income_bracket", observed=False)["loan_status"].agg(["count", "mean"]).reset_index()
        income_bracket_stats = [
            {
                "bracket": str(row["income_bracket"]),
                "count": int(row["count"]),
                "default_rate_pct": round(float(row["mean"]) * 100, 2),
            }
            for _, row in inc_df.iterrows()
        ]

        self._dataset_cache = DatasetInsightsResponse(
            total_records=total,
            default_count=defaults,
            non_default_count=non_defaults,
            overall_default_rate_pct=round((defaults / total) * 100, 2),
            median_income=round(float(df["person_income"].median()), 2),
            median_loan_amount=round(float(df["loan_amnt"].median()), 2),
            median_interest_rate=round(float(df["loan_int_rate"].median()), 2),
            grade_stats=grade_stats,
            intent_stats=intent_stats,
            home_ownership_stats=home_stats,
            default_file_stats=default_file_stats,
            income_bracket_stats=income_bracket_stats,
        )
        return self._dataset_cache

    def clear_history(self, db: Session | None = None) -> int:
        if db is not None:
            res = db.execute(delete(LoanApplication))
            db.commit()
            return int(res.rowcount or 0)
        with self._audit_lock:
            count = len(self._audit_log)
            self._audit_log.clear()
            return count


predictor = LoanRiskPredictor()
