from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np


@dataclass
class ExtractConfig:
    max_lines: int = 8
    hue_peak_min_ratio: float = 0.08
    hue_window: int = 10
    axis_thickness: int = 3
    line_thickness_expand: int = 2
    min_line_pixels: int = 120
    min_x_coverage_ratio: float = 0.12
    max_interp_gap: int = 16
    max_edge_fill: int = 10


@dataclass
class AxisInfo:
    x_axis_y: int
    y_axis_x: int



def _clip_int(value: float, low: int, high: int) -> int:
    return int(max(low, min(high, round(value))))



def _detect_axes_from_light_lines(image_bgr: np.ndarray) -> AxisInfo | None:
    h, w = image_bgr.shape[:2]
    hsv = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2HSV)
    sat = hsv[:, :, 1]
    val = hsv[:, :, 2]

    light_gray_mask = ((sat < 40) & (val > 145) & (val < 245)).astype(np.uint8)

    x0, x1 = int(w * 0.12), int(w * 0.90)
    y0, y1 = int(h * 0.08), int(h * 0.90)
    roi = np.zeros_like(light_gray_mask, dtype=np.uint8)
    roi[y0:y1, x0:x1] = 1
    light_gray_mask &= roi

    h_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (max(31, w // 20), 1))
    horizontal = cv2.morphologyEx(light_gray_mask, cv2.MORPH_OPEN, h_kernel)

    min_horizontal_pixels = max(80, int((x1 - x0) * 0.35))
    row_counts = horizontal.sum(axis=1)
    candidate_rows = np.where(row_counts >= min_horizontal_pixels)[0]
    if candidate_rows.size == 0:
        return None

    x_axis_y = int(candidate_rows.max())
    row_xs = np.flatnonzero(horizontal[x_axis_y])
    if row_xs.size == 0:
        return None

    y_axis_x = int(row_xs.min())
    return AxisInfo(x_axis_y=x_axis_y, y_axis_x=y_axis_x)


def _detect_axes(image_bgr: np.ndarray) -> AxisInfo:
    h, w = image_bgr.shape[:2]
    light_axes = _detect_axes_from_light_lines(image_bgr)
    if light_axes is not None:
        return light_axes

    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blur, 60, 180)

    lines = cv2.HoughLinesP(
        edges,
        rho=1,
        theta=np.pi / 180,
        threshold=max(80, int(min(h, w) * 0.15)),
        minLineLength=int(min(h, w) * 0.4),
        maxLineGap=12,
    )

    if lines is None:
        row_sums = (gray < 120).sum(axis=1)
        col_sums = (gray < 120).sum(axis=0)
        x_axis_y = int(np.argmax(row_sums))
        y_axis_x = int(np.argmax(col_sums))
        return AxisInfo(x_axis_y=x_axis_y, y_axis_x=y_axis_x)

    horizontal_candidates: list[tuple[float, float]] = []
    vertical_candidates: list[tuple[float, float]] = []

    for line in lines[:, 0, :]:
        x1, y1, x2, y2 = map(int, line)
        dx = x2 - x1
        dy = y2 - y1
        length = float(np.hypot(dx, dy))
        if length < min(h, w) * 0.25:
            continue

        angle = abs(np.degrees(np.arctan2(dy, dx)))
        mid_x = (x1 + x2) / 2.0
        mid_y = (y1 + y2) / 2.0

        if angle <= 12 or angle >= 168:
            score = length + 0.4 * mid_y
            horizontal_candidates.append((score, mid_y))
        elif 78 <= angle <= 102:
            score = length + 0.4 * (w - mid_x)
            vertical_candidates.append((score, mid_x))

    if not horizontal_candidates:
        row_sums = (gray < 120).sum(axis=1)
        x_axis_y = int(np.argmax(row_sums))
    else:
        x_axis_y = _clip_int(max(horizontal_candidates, key=lambda t: t[0])[1], 0, h - 1)

    if not vertical_candidates:
        col_sums = (gray < 120).sum(axis=0)
        y_axis_x = int(np.argmax(col_sums))
    else:
        y_axis_x = _clip_int(max(vertical_candidates, key=lambda t: t[0])[1], 0, w - 1)

    return AxisInfo(x_axis_y=x_axis_y, y_axis_x=y_axis_x)



def _circular_hue_dist(h1: np.ndarray, h2: float) -> np.ndarray:
    d = np.abs(h1.astype(np.int16) - int(round(h2)))
    return np.minimum(d, 180 - d)



def _find_hue_peaks(hsv: np.ndarray, valid_mask: np.ndarray, config: ExtractConfig) -> list[int]:
    h_channel = hsv[:, :, 0]
    sat_channel = hsv[:, :, 1]

    mask = valid_mask & (sat_channel >= 25)
    if int(mask.sum()) == 0:
        return []

    hist = np.bincount(h_channel[mask].ravel(), minlength=180).astype(np.float32)

    kernel = np.array([1, 2, 3, 2, 1], dtype=np.float32)
    kernel /= kernel.sum()
    hist_smooth = np.convolve(np.r_[hist[-2:], hist, hist[:2]], kernel, mode="same")[2:-2]

    max_val = float(hist_smooth.max())
    if max_val <= 0:
        return []

    peaks: list[tuple[float, int]] = []
    threshold = max_val * config.hue_peak_min_ratio

    for idx in range(180):
        prev_idx = (idx - 1) % 180
        next_idx = (idx + 1) % 180
        value = hist_smooth[idx]
        if value < threshold:
            continue
        if value >= hist_smooth[prev_idx] and value >= hist_smooth[next_idx]:
            peaks.append((value, idx))

    peaks.sort(reverse=True, key=lambda t: t[0])

    selected: list[int] = []
    for _, peak_idx in peaks:
        if any(min(abs(peak_idx - x), 180 - abs(peak_idx - x)) <= config.hue_window for x in selected):
            continue
        selected.append(peak_idx)
        if len(selected) >= config.max_lines:
            break

    return selected



def _interpolate_series(xs: np.ndarray, ys: np.ndarray, max_gap: int) -> tuple[np.ndarray, np.ndarray]:
    if len(xs) <= 1:
        return xs, ys

    full_x = np.arange(xs[0], xs[-1] + 1, dtype=np.int32)
    full_y = np.interp(full_x, xs, ys).astype(np.float32)

    dense_known = np.zeros_like(full_x, dtype=bool)
    dense_known[np.searchsorted(full_x, xs)] = True

    known_positions = np.where(dense_known)[0]
    valid = np.ones_like(full_x, dtype=bool)

    for i in range(len(known_positions) - 1):
        left = known_positions[i]
        right = known_positions[i + 1]
        gap = right - left - 1
        if gap > max_gap:
            valid[left + 1 : right] = False

    return full_x[valid], full_y[valid]



def _line_points_from_mask(mask: np.ndarray, x_min: int, x_max: int, config: ExtractConfig) -> np.ndarray:
    points: list[tuple[int, float]] = []
    for x in range(x_min, x_max + 1):
        ys = np.flatnonzero(mask[:, x])
        if ys.size == 0:
            continue
        y_center = float(np.median(ys))
        points.append((x, y_center))

    if not points:
        return np.empty((0, 2), dtype=np.float32)

    arr = np.array(points, dtype=np.float32)
    xs = arr[:, 0].astype(np.int32)
    ys = arr[:, 1]
    xs_i, ys_i = _interpolate_series(xs, ys, max_gap=config.max_interp_gap)

    if len(xs_i) >= 1:
        if xs_i[0] > x_min and (xs_i[0] - x_min) <= config.max_edge_fill:
            lead_x = np.arange(x_min, xs_i[0], dtype=np.int32)
            if len(xs_i) >= 2 and xs_i[1] != xs_i[0]:
                lead_slope = float((ys_i[1] - ys_i[0]) / (xs_i[1] - xs_i[0]))
            else:
                lead_slope = 0.0
            lead_y = ys_i[0] - lead_slope * (xs_i[0] - lead_x.astype(np.float32))
            xs_i = np.concatenate([lead_x, xs_i])
            ys_i = np.concatenate([lead_y.astype(np.float32), ys_i])

        if x_max > xs_i[-1] and (x_max - xs_i[-1]) <= config.max_edge_fill:
            tail_x = np.arange(xs_i[-1] + 1, x_max + 1, dtype=np.int32)
            if len(xs_i) >= 2 and xs_i[-1] != xs_i[-2]:
                tail_slope = float((ys_i[-1] - ys_i[-2]) / (xs_i[-1] - xs_i[-2]))
            else:
                tail_slope = 0.0
            tail_y = ys_i[-1] + tail_slope * (tail_x.astype(np.float32) - xs_i[-1])
            xs_i = np.concatenate([xs_i, tail_x])
            ys_i = np.concatenate([ys_i, tail_y.astype(np.float32)])

    ys_i = np.clip(ys_i, 0, mask.shape[0] - 1)
    return np.column_stack([xs_i.astype(np.float32), ys_i.astype(np.float32)])



def _build_line_masks(image_bgr: np.ndarray, valid_mask: np.ndarray, hue_peaks: list[int], config: ExtractConfig) -> list[tuple[int, np.ndarray]]:
    hsv = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2HSV)
    h_channel = hsv[:, :, 0]
    sat_channel = hsv[:, :, 1]

    masks: list[tuple[int, np.ndarray]] = []

    for peak in hue_peaks:
        hue_dist = _circular_hue_dist(h_channel, peak)
        seed_mask = valid_mask & (sat_channel >= 40) & (hue_dist <= max(5, config.hue_window // 2))
        if int(seed_mask.sum()) < config.min_line_pixels:
            continue

        seed_bgr = image_bgr[seed_mask]
        mean_color = seed_bgr.mean(axis=0)

        color_dist = np.sqrt(np.sum((image_bgr.astype(np.float32) - mean_color.astype(np.float32)) ** 2, axis=2))
        line_mask = valid_mask & (sat_channel >= 15) & (hue_dist <= config.hue_window + 2) & (color_dist <= 70)

        if config.line_thickness_expand > 0:
            kernel = cv2.getStructuringElement(
                cv2.MORPH_ELLIPSE,
                (2 * config.line_thickness_expand + 1, 2 * config.line_thickness_expand + 1),
            )
            line_mask = cv2.morphologyEx(line_mask.astype(np.uint8), cv2.MORPH_CLOSE, kernel).astype(bool)

        num_pixels = int(line_mask.sum())
        if num_pixels < config.min_line_pixels:
            continue

        masks.append((peak, line_mask))

    return masks



def _sort_and_filter_lines(lines: list[dict[str, Any]], plot_width: int, config: ExtractConfig) -> list[dict[str, Any]]:
    filtered = []
    for line in lines:
        points = line["points"]
        if len(points) == 0:
            continue
        x_vals = points[:, 0]
        coverage = float(x_vals.max() - x_vals.min() + 1)
        if coverage < plot_width * config.min_x_coverage_ratio:
            continue
        filtered.append(line)

    filtered.sort(key=lambda item: item["color_hue"])
    return filtered



def extract_line_coordinates(image_bgr: np.ndarray, config: ExtractConfig | None = None) -> dict[str, Any]:
    config = config or ExtractConfig()

    h, w = image_bgr.shape[:2]
    axes = _detect_axes(image_bgr)

    x_axis_y = _clip_int(axes.x_axis_y, 0, h - 1)
    y_axis_x = _clip_int(axes.y_axis_x, 0, w - 1)

    valid_mask = np.zeros((h, w), dtype=bool)
    valid_mask[: x_axis_y + 1, y_axis_x:w] = True

    axis_mask = np.zeros((h, w), dtype=np.uint8)
    cv2.line(axis_mask, (0, x_axis_y), (w - 1, x_axis_y), 255, thickness=max(1, config.axis_thickness * 2 + 1))
    cv2.line(axis_mask, (y_axis_x, 0), (y_axis_x, h - 1), 255, thickness=max(1, config.axis_thickness * 2 + 1))
    valid_mask &= axis_mask == 0

    hsv = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2HSV)
    hue_peaks = _find_hue_peaks(hsv, valid_mask, config)

    line_masks = _build_line_masks(image_bgr, valid_mask, hue_peaks, config)

    lines_out: list[dict[str, Any]] = []
    x_min = y_axis_x
    x_max = w - 1

    for hue_peak, line_mask in line_masks:
        points_px = _line_points_from_mask(line_mask, x_min, x_max, config)
        if len(points_px) == 0:
            continue

        x_rel = points_px[:, 0] - y_axis_x
        y_rel = x_axis_y - points_px[:, 1]

        points = np.column_stack([x_rel.astype(np.int32), y_rel.astype(np.int32)])

        lines_out.append(
            {
                "color_hue": int(hue_peak),
                "points": points,
            }
        )

    lines_out = _sort_and_filter_lines(lines_out, plot_width=max(1, w - y_axis_x), config=config)

    result_lines: list[dict[str, Any]] = []
    for idx, line in enumerate(lines_out, start=1):
        result_lines.append(
            {
                "id": idx,
                "color_hue": line["color_hue"],
                "coordinates": [[int(x), int(y)] for x, y in line["points"]],
            }
        )

    return {
        "origin": {"x": 0, "y": 0},
        "axis_intersection_pixel": {"x": int(y_axis_x), "y": int(x_axis_y)},
        "lines": result_lines,
    }



def render_debug_overlay(image_bgr: np.ndarray, result: dict[str, Any]) -> np.ndarray:
    canvas = image_bgr.copy()
    h, w = canvas.shape[:2]

    inter = result["axis_intersection_pixel"]
    ix = _clip_int(inter["x"], 0, w - 1)
    iy = _clip_int(inter["y"], 0, h - 1)

    cv2.line(canvas, (0, iy), (w - 1, iy), (30, 220, 30), 2)
    cv2.line(canvas, (ix, 0), (ix, h - 1), (30, 220, 30), 2)

    palette = [
        (0, 0, 255),
        (0, 165, 255),
        (255, 0, 255),
        (255, 0, 0),
        (0, 255, 255),
        (128, 0, 255),
        (255, 255, 0),
    ]

    for line in result.get("lines", []):
        color = palette[(line["id"] - 1) % len(palette)]
        for x_rel, y_rel in line["coordinates"]:
            x = ix + int(x_rel)
            y = iy - int(y_rel)
            if 0 <= x < w and 0 <= y < h:
                canvas[y, x] = color

    cv2.circle(canvas, (ix, iy), 5, (0, 255, 0), -1)
    return canvas
