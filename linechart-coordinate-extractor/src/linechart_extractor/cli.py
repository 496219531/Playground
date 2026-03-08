from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2

from .extractor import ExtractConfig, extract_line_coordinates, render_debug_overlay
from .interval_scale import apply_intervals_to_result
from .ocr_scale import build_real_scale_output_with_ocr, render_ocr_overlay



def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Extract line coordinates from a line-chart image")
    parser.add_argument("--image", required=True, help="Input chart image path")
    parser.add_argument("--out", required=True, help="Output JSON path")
    parser.add_argument("--debug-image", default="", help="Optional debug overlay image output path")
    parser.add_argument("--out-real", default="", help="Optional output JSON with OCR-detected real scales")
    parser.add_argument("--debug-ocr-image", default="", help="Optional OCR anchors debug image path")
    parser.add_argument("--ocr-min-confidence", type=float, default=0.55, help="Min OCR confidence")
    parser.add_argument("--out-interval", default="", help="Optional output JSON with manually-applied real intervals")
    parser.add_argument("--x-kind", choices=["number", "date"], default="number", help="x axis real type")
    parser.add_argument("--x-start", default="", help="x axis interval start value")
    parser.add_argument("--x-end", default="", help="x axis interval end value")
    parser.add_argument("--y-start", default="", help="y axis interval start value")
    parser.add_argument("--y-end", default="", help="y axis interval end value")
    parser.add_argument("--max-lines", type=int, default=8, help="Max number of lines to detect")
    parser.add_argument("--hue-window", type=int, default=10, help="Hue tolerance per line")
    return parser



def main() -> None:
    args = build_parser().parse_args()

    image_path = Path(args.image)
    out_path = Path(args.out)

    image_bgr = cv2.imread(str(image_path), cv2.IMREAD_COLOR)
    if image_bgr is None:
        raise FileNotFoundError(f"Cannot read image: {image_path}")

    config = ExtractConfig(max_lines=args.max_lines, hue_window=args.hue_window)
    result = extract_line_coordinates(image_bgr, config=config)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    if args.debug_image:
        debug_path = Path(args.debug_image)
        debug_path.parent.mkdir(parents=True, exist_ok=True)
        overlay = render_debug_overlay(image_bgr, result)
        cv2.imwrite(str(debug_path), overlay)

    if args.out_real:
        real_out_path = Path(args.out_real)
        real_result = build_real_scale_output_with_ocr(
            image_bgr,
            extracted_result=result,
            min_confidence=args.ocr_min_confidence,
        )
        real_out_path.parent.mkdir(parents=True, exist_ok=True)
        real_out_path.write_text(json.dumps(real_result, ensure_ascii=False, indent=2), encoding="utf-8")

        if args.debug_ocr_image:
            ocr_debug_path = Path(args.debug_ocr_image)
            ocr_debug_path.parent.mkdir(parents=True, exist_ok=True)
            ocr_overlay = render_ocr_overlay(image_bgr, real_result)
            cv2.imwrite(str(ocr_debug_path), ocr_overlay)

    print(f"Done. Extracted {len(result['lines'])} line(s).")
    print(f"JSON: {out_path}")
    if args.debug_image:
        print(f"Debug image: {args.debug_image}")
    if args.out_real:
        print(f"Real-scale JSON: {args.out_real}")
        if args.debug_ocr_image:
            print(f"OCR debug image: {args.debug_ocr_image}")

    if args.out_interval:
        if not (args.x_start and args.x_end and args.y_start and args.y_end):
            raise ValueError("When --out-interval is set, --x-start --x-end --y-start --y-end are required")
        interval_out_path = Path(args.out_interval)
        interval_result = apply_intervals_to_result(
            extracted_result=result,
            x_start=args.x_start,
            x_end=args.x_end,
            y_start=args.y_start,
            y_end=args.y_end,
            x_kind=args.x_kind,
        )
        interval_out_path.parent.mkdir(parents=True, exist_ok=True)
        interval_out_path.write_text(json.dumps(interval_result, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Interval-scale JSON: {args.out_interval}")


if __name__ == "__main__":
    main()
