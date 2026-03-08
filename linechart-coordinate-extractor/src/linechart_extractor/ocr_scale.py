from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
import re
from typing import Any

import cv2
import numpy as np

try:
    from rapidocr_onnxruntime import RapidOCR
except Exception:
    RapidOCR = None


@dataclass
class OCRItem:
    text: str
    confidence: float
    box: np.ndarray
    center_x: float
    center_y: float


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except Exception:
        return default


def _parse_numeric_text(text: str) -> float | None:
    cleaned = text.strip().replace(" ", "")
    cleaned = cleaned.replace("O", "0").replace("o", "0").replace("。", ".").replace("，", ".")
    if not cleaned:
        return None
    if not re.fullmatch(r"-?\d+(?:\.\d+)?", cleaned):
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def _parse_date_text(text: str) -> datetime | None:
    cleaned = text.strip().replace(" ", "")
    matched = re.search(r"(20\d{2})[/-](\d{1,2})[/-](\d{1,2})", cleaned)
    if not matched:
        return None
    year = int(matched.group(1))
    month = int(matched.group(2))
    day = int(matched.group(3))
    try:
        return datetime(year, month, day)
    except ValueError:
        return None


def _box_to_array(box: Any) -> np.ndarray:
    arr = np.array(box, dtype=np.float32).reshape(-1, 2)
    if arr.shape[0] < 4:
        raise ValueError("invalid OCR box")
    return arr


def _run_rapid_ocr(image_bgr: np.ndarray) -> list[OCRItem]:
    if RapidOCR is None:
        raise RuntimeError(
            "OCR backend not available. Install dependency: pip install rapidocr-onnxruntime"
        )

    engine = RapidOCR()
    output, _ = engine(image_bgr)
    if not output:
        return []

    items: list[OCRItem] = []
    for row in output:
        if len(row) < 3:
            continue
        box = _box_to_array(row[0])
        text = str(row[1])
        confidence = _safe_float(row[2], 0.0)
        center = box.mean(axis=0)
        items.append(
            OCRItem(
                text=text,
                confidence=confidence,
                box=box,
                center_x=float(center[0]),
                center_y=float(center[1]),
            )
        )
    return items


def _fit_linear(xs: np.ndarray, ys: np.ndarray) -> tuple[float, float] | None:
    if len(xs) < 2 or len(ys) < 2:
        return None
    coeff = np.polyfit(xs.astype(np.float64), ys.astype(np.float64), deg=1)
    slope = float(coeff[0])
    intercept = float(coeff[1])
    if not np.isfinite(slope) or not np.isfinite(intercept):
        return None
    return slope, intercept


def _estimate_x_tick_from_box(box: np.ndarray) -> tuple[float, float]:
    y_min = float(box[:, 1].min())
    top_candidates = box[box[:, 1] <= y_min + 3.5]
    if top_candidates.shape[0] == 0:
        center = box.mean(axis=0)
        return float(center[0]), float(center[1])

    right_top_idx = int(np.argmax(top_candidates[:, 0]))
    right_top = top_candidates[right_top_idx]
    return float(right_top[0]), float(right_top[1])


def _collect_y_anchors(
    ocr_items: list[OCRItem],
    y_axis_x: int,
    x_axis_y: int,
    min_confidence: float,
) -> list[dict[str, Any]]:
    anchors: list[dict[str, Any]] = []
    for item in ocr_items:
        if item.confidence < min_confidence:
            continue
        value = _parse_numeric_text(item.text)
        if value is None:
            continue
        if item.center_x < y_axis_x - 170:
            continue
        if item.center_x > y_axis_x + 35:
            continue
        if item.center_y > x_axis_y + 25:
            continue
        y_rel = float(x_axis_y) - float(item.center_y)
        anchors.append(
            {
                "text": item.text,
                "confidence": item.confidence,
                "value": value,
                "pixel_x": float(item.center_x),
                "pixel_y": float(item.center_y),
                "y_rel": y_rel,
            }
        )

    by_value: dict[float, dict[str, Any]] = {}
    for anchor in anchors:
        key = round(float(anchor["value"]), 4)
        current = by_value.get(key)
        if current is None or float(anchor["confidence"]) > float(current["confidence"]):
            by_value[key] = anchor

    return sorted(by_value.values(), key=lambda item: float(item["y_rel"]))


def _collect_x_anchors(
    ocr_items: list[OCRItem],
    y_axis_x: int,
    x_axis_y: int,
    min_confidence: float,
) -> list[dict[str, Any]]:
    anchors: list[dict[str, Any]] = []
    for item in ocr_items:
        if item.confidence < min_confidence:
            continue
        dt = _parse_date_text(item.text)
        if dt is None:
            continue
        tick_x, tick_y = _estimate_x_tick_from_box(item.box)
        if tick_y < x_axis_y - 12:
            continue
        if tick_x < y_axis_x - 20:
            continue
        x_rel = float(tick_x) - float(y_axis_x)
        anchors.append(
            {
                "text": item.text,
                "confidence": item.confidence,
                "date": dt.strftime("%Y-%m-%d"),
                "date_num": float(dt.toordinal()),
                "pixel_x": float(tick_x),
                "pixel_y": float(tick_y),
                "x_rel": x_rel,
            }
        )

    by_date: dict[str, dict[str, Any]] = {}
    for anchor in anchors:
        key = str(anchor["date"])
        current = by_date.get(key)
        if current is None or float(anchor["confidence"]) > float(current["confidence"]):
            by_date[key] = anchor

    return sorted(by_date.values(), key=lambda item: float(item["x_rel"]))


def _build_real_lines(
    lines: list[dict[str, Any]],
    x_map: tuple[float, float] | None,
    y_map: tuple[float, float] | None,
) -> list[dict[str, Any]]:
    out_lines: list[dict[str, Any]] = []
    for line in lines:
        points = line.get("coordinates", [])
        real_points: list[dict[str, Any]] = []
        for x_rel, y_rel in points:
            point: dict[str, Any] = {"x_rel": int(x_rel), "y_rel": int(y_rel)}
            if x_map is not None:
                date_num = x_map[0] * float(x_rel) + x_map[1]
                dt = datetime.fromordinal(int(round(date_num)))
                point["date"] = dt.strftime("%Y-%m-%d")
            if y_map is not None:
                value = y_map[0] * float(y_rel) + y_map[1]
                point["value"] = round(float(value), 6)
            real_points.append(point)

        out_lines.append(
            {
                "id": int(line["id"]),
                "color_hue": int(line["color_hue"]),
                "points": real_points,
            }
        )
    return out_lines


def build_real_scale_output_with_ocr(
    image_bgr: np.ndarray,
    extracted_result: dict[str, Any],
    min_confidence: float = 0.55,
) -> dict[str, Any]:
    inter = extracted_result["axis_intersection_pixel"]
    y_axis_x = int(inter["x"])
    x_axis_y = int(inter["y"])

    ocr_items = _run_rapid_ocr(image_bgr)
    y_anchors = _collect_y_anchors(ocr_items, y_axis_x=y_axis_x, x_axis_y=x_axis_y, min_confidence=min_confidence)
    x_anchors = _collect_x_anchors(ocr_items, y_axis_x=y_axis_x, x_axis_y=x_axis_y, min_confidence=min_confidence)

    y_map: tuple[float, float] | None = None
    if len(y_anchors) >= 2:
        y_rel = np.array([float(item["y_rel"]) for item in y_anchors], dtype=np.float64)
        values = np.array([float(item["value"]) for item in y_anchors], dtype=np.float64)
        fit = _fit_linear(y_rel, values)
        if fit is not None and fit[0] > 0:
            y_map = fit

    x_map: tuple[float, float] | None = None
    if len(x_anchors) >= 2:
        x_rel = np.array([float(item["x_rel"]) for item in x_anchors], dtype=np.float64)
        date_nums = np.array([float(item["date_num"]) for item in x_anchors], dtype=np.float64)
        fit = _fit_linear(x_rel, date_nums)
        if fit is not None and fit[0] > 0:
            x_map = fit

    lines_real = _build_real_lines(extracted_result.get("lines", []), x_map=x_map, y_map=y_map)

    return {
        "ocr_backend": "rapidocr_onnxruntime",
        "ocr_min_confidence": float(min_confidence),
        "x_scale_detected": x_map is not None,
        "y_scale_detected": y_map is not None,
        "axis_intersection_pixel": {"x": y_axis_x, "y": x_axis_y},
        "x_anchors": x_anchors,
        "y_anchors": y_anchors,
        "x_mapping": None if x_map is None else {"slope": x_map[0], "intercept": x_map[1]},
        "y_mapping": None if y_map is None else {"slope": y_map[0], "intercept": y_map[1]},
        "lines": lines_real,
    }


def render_ocr_overlay(
    image_bgr: np.ndarray,
    real_scale_output: dict[str, Any],
) -> np.ndarray:
    canvas = image_bgr.copy()
    x_anchors = real_scale_output.get("x_anchors", [])
    y_anchors = real_scale_output.get("y_anchors", [])

    for anchor in y_anchors:
        x = int(round(float(anchor["pixel_x"])))
        y = int(round(float(anchor["pixel_y"])))
        value = anchor["value"]
        cv2.circle(canvas, (x, y), 4, (0, 200, 0), -1)
        cv2.putText(
            canvas,
            f"{value}",
            (x + 6, y - 4),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.45,
            (0, 160, 0),
            1,
            cv2.LINE_AA,
        )

    for anchor in x_anchors:
        x = int(round(float(anchor["pixel_x"])))
        y = int(round(float(anchor["pixel_y"])))
        date_text = str(anchor["date"])
        cv2.circle(canvas, (x, y), 4, (220, 90, 20), -1)
        cv2.putText(
            canvas,
            date_text,
            (x - 30, y - 8),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.4,
            (220, 90, 20),
            1,
            cv2.LINE_AA,
        )

    return canvas
