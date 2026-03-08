from __future__ import annotations

from typing import Any

import numpy as np


def _parse_date_to_int(date_text: str) -> int:
    normalized = str(date_text).strip().replace("/", "-")
    dt = np.datetime64(normalized, "D")
    return int(dt.astype("int64"))


def _parse_bound(value: str, kind: str) -> float:
    if kind == "date":
        return float(_parse_date_to_int(value))
    return float(value)


def _map_linear(value: float, src_min: float, src_max: float, dst_min: float, dst_max: float) -> float:
    if abs(src_max - src_min) < 1e-12:
        return float(dst_min)
    ratio = (value - src_min) / (src_max - src_min)
    return float(dst_min + ratio * (dst_max - dst_min))


def apply_intervals_to_result(
    extracted_result: dict[str, Any],
    x_start: str,
    x_end: str,
    y_start: str,
    y_end: str,
    x_kind: str = "number",
) -> dict[str, Any]:
    lines = extracted_result.get("lines", [])
    if not lines:
        return {
            "x_kind": x_kind,
            "x_start": x_start,
            "x_end": x_end,
            "y_start": float(y_start),
            "y_end": float(y_end),
            "lines": [],
        }

    x_values: list[float] = []
    y_values: list[float] = []
    for line in lines:
        for x_rel, y_rel in line.get("coordinates", []):
            x_values.append(float(x_rel))
            y_values.append(float(y_rel))

    if not x_values or not y_values:
        raise ValueError("No coordinates found in extracted result")

    src_x_min = float(min(x_values))
    src_x_max = float(max(x_values))
    src_y_min = float(min(y_values))
    src_y_max = float(max(y_values))

    dst_x_min = _parse_bound(x_start, x_kind)
    dst_x_max = _parse_bound(x_end, x_kind)
    dst_y_min = float(y_start)
    dst_y_max = float(y_end)

    scaled_lines: list[dict[str, Any]] = []
    for line in lines:
        points_out: list[dict[str, Any]] = []
        for x_rel, y_rel in line.get("coordinates", []):
            x_num = _map_linear(float(x_rel), src_x_min, src_x_max, dst_x_min, dst_x_max)
            y_num = _map_linear(float(y_rel), src_y_min, src_y_max, dst_y_min, dst_y_max)

            point: dict[str, Any] = {
                "x_rel": int(x_rel),
                "y_rel": int(y_rel),
                "y_value": round(float(y_num), 6),
            }
            if x_kind == "date":
                x_int = int(round(x_num))
                point["x_value_int"] = x_int
                point["x_value_date"] = str(np.datetime64(x_int, "D"))
            else:
                point["x_value"] = round(float(x_num), 6)
            points_out.append(point)

        scaled_lines.append(
            {
                "id": int(line["id"]),
                "color_hue": int(line["color_hue"]),
                "points": points_out,
            }
        )

    return {
        "x_kind": x_kind,
        "mapping_basis": "global-minmax-of-extracted-points",
        "source_range": {
            "x_rel_min": src_x_min,
            "x_rel_max": src_x_max,
            "y_rel_min": src_y_min,
            "y_rel_max": src_y_max,
        },
        "target_range": {
            "x_start": x_start,
            "x_end": x_end,
            "y_start": dst_y_min,
            "y_end": dst_y_max,
        },
        "lines": scaled_lines,
    }
