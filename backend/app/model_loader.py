"""Model loading and cross-version unpickling utilities for the Loan Risk model."""

from __future__ import annotations

import json
import logging
import os
import struct
import threading
import warnings
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import joblib
import sklearn.compose._column_transformer as ct_module
import xgboost as xgb
import xgboost.core as xgb_core

logger = logging.getLogger(__name__)

DEFAULT_MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "loan_risk_model.joblib"


class _RemainderColsList(list):
    """Compatibility shim for scikit-learn 1.6.x ColumnTransformer remainder lists."""


def _parse_ubjson(buf: bytes) -> Any:
    """Parse an XGBoost UBJSON buffer into Python objects for safe cross-platform reload."""
    pos = 0
    length = len(buf)

    def read_int(tag: str) -> int:
        nonlocal pos
        if tag == "i":
            val = struct.unpack(">b", buf[pos : pos + 1])[0]
            pos += 1
            return val
        if tag == "U":
            val = struct.unpack(">B", buf[pos : pos + 1])[0]
            pos += 1
            return val
        if tag == "I":
            val = struct.unpack(">h", buf[pos : pos + 2])[0]
            pos += 2
            return val
        if tag == "l":
            val = struct.unpack(">i", buf[pos : pos + 4])[0]
            pos += 4
            return val
        if tag == "L":
            val = struct.unpack(">q", buf[pos : pos + 8])[0]
            pos += 8
            return val
        raise ValueError(f"Unsupported UBJSON integer tag '{tag}' at offset {pos}")

    def read_str() -> str:
        nonlocal pos
        tag = chr(buf[pos])
        pos += 1
        size = read_int(tag)
        text = buf[pos : pos + size].decode("utf-8", errors="replace")
        pos += size
        return text

    def parse_value() -> Any:
        nonlocal pos
        if pos >= length:
            raise EOFError("Unexpected end of UBJSON stream")
        tag = chr(buf[pos])
        pos += 1
        if tag == "Z":
            return None
        if tag == "T":
            return True
        if tag == "F":
            return False
        if tag in ("i", "U", "I", "l", "L"):
            return read_int(tag)
        if tag == "d":
            val = struct.unpack(">f", buf[pos : pos + 4])[0]
            pos += 4
            return val
        if tag == "D":
            val = struct.unpack(">d", buf[pos : pos + 8])[0]
            pos += 8
            return val
        if tag == "S":
            return read_str()
        if tag == "[":
            if chr(buf[pos]) == "$":
                pos += 1
                elem_tag = chr(buf[pos])
                pos += 1
                if chr(buf[pos]) != "#":
                    raise ValueError(f"Expected '#' in typed UBJSON array at offset {pos}")
                pos += 1
                cnt_tag = chr(buf[pos])
                pos += 1
                count = read_int(cnt_tag)
                if elem_tag in ("i", "U", "I", "l", "L"):
                    return [read_int(elem_tag) for _ in range(count)]
                if elem_tag == "d":
                    vals = struct.unpack(f">{count}f", buf[pos : pos + 4 * count])
                    pos += 4 * count
                    return list(vals)
                if elem_tag == "D":
                    vals = struct.unpack(f">{count}d", buf[pos : pos + 8 * count])
                    pos += 8 * count
                    return list(vals)
                raise ValueError(f"Unsupported typed UBJSON array element '{elem_tag}'")
            if chr(buf[pos]) == "#":
                pos += 1
                cnt_tag = chr(buf[pos])
                pos += 1
                count = read_int(cnt_tag)
                return [parse_value() for _ in range(count)]
            items = []
            while chr(buf[pos]) != "]":
                items.append(parse_value())
            pos += 1
            return items
        if tag == "{":
            if chr(buf[pos]) == "#":
                pos += 1
                cnt_tag = chr(buf[pos])
                pos += 1
                count = read_int(cnt_tag)
                return {read_str(): parse_value() for _ in range(count)}
            obj = {}
            while chr(buf[pos]) != "}":
                key = read_str()
                obj[key] = parse_value()
            pos += 1
            return obj
        raise ValueError(f"Unknown UBJSON tag '{tag}' at offset {pos - 1}")

    return parse_value()


def _patch_sklearn_imputers(model: Any) -> None:
    """Ensure SimpleImputer instances unpickled from sklearn 1.6.x work on newer sklearn."""
    for cc in getattr(model, "calibrated_classifiers_", []):
        estimator = getattr(cc, "estimator", None)
        named_steps = getattr(estimator, "named_steps", {})
        preprocessor = named_steps.get("preprocessor")
        if preprocessor is None:
            continue
        for _, trans, _ in getattr(preprocessor, "transformers_", []):
            for _, step in getattr(trans, "named_steps", {}).items():
                if hasattr(step, "_fit_dtype") and not hasattr(step, "_fill_dtype"):
                    step._fill_dtype = step._fit_dtype


@dataclass
class LoadedModelBundle:
    """Container holding the deserialized model pipeline and training metadata."""

    model: Any
    threshold: float
    feature_names: list[str]
    numeric_features: list[str]
    categorical_features: list[str]
    target: str
    model_name: str
    version: str
    sklearn_version: str
    xgboost_version: str
    model_path: str
    categories: dict[str, list[str]] = field(default_factory=dict)
    numeric_medians: dict[str, float] = field(default_factory=dict)
    transformed_feature_names: list[str] = field(default_factory=list)


class ModelLoader:
    """Thread-safe singleton loader for the loan risk joblib bundle."""

    _lock = threading.Lock()
    _instance: ModelLoader | None = None
    _bundle: LoadedModelBundle | None = None

    def __new__(cls) -> ModelLoader:
        with cls._lock:
            if cls._instance is None:
                cls._instance = super().__new__(cls)
            return cls._instance

    def load(self, model_path: str | Path | None = None) -> LoadedModelBundle:
        """Load the joblib model bundle once and cache it in memory."""
        with self._lock:
            if self._bundle is not None:
                return self._bundle

            resolved_path = Path(
                model_path or os.getenv("MODEL_PATH", str(DEFAULT_MODEL_PATH))
            ).resolve()
            if not resolved_path.exists():
                raise FileNotFoundError(f"Model file not found at {resolved_path}")

            logger.info("Loading loan risk model from %s", resolved_path)

            added_remainder_shim = False
            if not hasattr(ct_module, "_RemainderColsList"):
                ct_module._RemainderColsList = _RemainderColsList
                added_remainder_shim = True

            orig_booster_setstate = xgb_core.Booster.__setstate__

            def safe_booster_setstate(booster_self: Any, state: dict[str, Any]) -> None:
                try:
                    orig_booster_setstate(booster_self, state)
                except xgb_core.XGBoostError:
                    buf = state.get("handle")
                    if buf is None:
                        raise
                    parsed = _parse_ubjson(bytes(buf))
                    temp_booster = xgb.Booster()
                    model_bytes = json.dumps(parsed["Model"]).encode("utf-8")
                    temp_booster.load_model(bytearray(model_bytes))
                    state_copy = dict(state)
                    state_copy["handle"] = temp_booster.handle
                    temp_booster.handle = None
                    booster_self.__dict__.update(state_copy)

            xgb_core.Booster.__setstate__ = safe_booster_setstate
            try:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    raw = joblib.load(resolved_path)
            finally:
                xgb_core.Booster.__setstate__ = orig_booster_setstate
                if added_remainder_shim and hasattr(ct_module, "_RemainderColsList"):
                    delattr(ct_module, "_RemainderColsList")

            if isinstance(raw, dict):
                model = raw["model"]
                threshold = float(raw.get("threshold", 0.5))
                feature_names = list(raw.get("feature_names", []))
                numeric_features = list(raw.get("numeric_features", []))
                categorical_features = list(raw.get("categorical_features", []))
                target = str(raw.get("target", "loan_status"))
                model_name = str(raw.get("model_name", "XGBoost"))
                version = str(raw.get("version", "1.0"))
                sklearn_version = str(raw.get("sklearn_version", "unknown"))
                xgboost_version = str(raw.get("xgboost_version", "unknown"))
            else:
                model = raw
                threshold = 0.5
                feature_names = list(getattr(model, "feature_names_in_", []))
                numeric_features = []
                categorical_features = []
                target = "loan_status"
                model_name = type(model).__name__
                version = "1.0"
                sklearn_version = "unknown"
                xgboost_version = "unknown"

            _patch_sklearn_imputers(model)

            categories, medians, transformed_names = self._extract_preprocessor_info(model)

            self._bundle = LoadedModelBundle(
                model=model,
                threshold=threshold,
                feature_names=feature_names,
                numeric_features=numeric_features,
                categorical_features=categorical_features,
                target=target,
                model_name=model_name,
                version=version,
                sklearn_version=sklearn_version,
                xgboost_version=xgboost_version,
                model_path=str(resolved_path),
                categories=categories,
                numeric_medians=medians,
                transformed_feature_names=transformed_names,
            )
            logger.info(
                "Model loaded successfully: %s v%s (threshold=%.4f, features=%d)",
                model_name,
                version,
                threshold,
                len(feature_names),
            )
            return self._bundle

    @staticmethod
    def _extract_preprocessor_info(
        model: Any,
    ) -> tuple[dict[str, list[str]], dict[str, float], list[str]]:
        categories: dict[str, list[str]] = {}
        medians: dict[str, float] = {}
        transformed_names: list[str] = []

        calibrated = getattr(model, "calibrated_classifiers_", [])
        if not calibrated:
            return categories, medians, transformed_names

        pre = calibrated[0].estimator.named_steps.get("preprocessor")
        if pre is None:
            return categories, medians, transformed_names

        if hasattr(pre, "get_feature_names_out"):
            transformed_names = [str(name) for name in pre.get_feature_names_out()]

        for name, trans, cols in getattr(pre, "transformers_", []):
            steps = getattr(trans, "named_steps", {})
            if name == "num" and "imputer" in steps:
                stats = getattr(steps["imputer"], "statistics_", [])
                for col, stat in zip(cols, stats):
                    medians[str(col)] = float(stat)
            elif name == "cat" and "onehot" in steps:
                cats = getattr(steps["onehot"], "categories_", [])
                for col, cat_vals in zip(cols, cats):
                    categories[str(col)] = [str(v) for v in cat_vals]

        return categories, medians, transformed_names

    @property
    def is_loaded(self) -> bool:
        return self._bundle is not None

    def get_bundle(self) -> LoadedModelBundle:
        if self._bundle is None:
            return self.load()
        return self._bundle


model_loader = ModelLoader()
