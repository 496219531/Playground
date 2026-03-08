from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2

from .extractor import ExtractConfig, extract_line_coordinates, render_debug_overlay



def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Extract line coordinates from a line-chart image")
    parser.add_argument("--image", required=True, help="Input chart image path")
    parser.add_argument("--out", required=True, help="Output JSON path")
    parser.add_argument("--debug-image", default="", help="Optional debug overlay image output path")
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

    print(f"Done. Extracted {len(result['lines'])} line(s).")
    print(f"JSON: {out_path}")
    if args.debug_image:
        print(f"Debug image: {args.debug_image}")


if __name__ == "__main__":
    main()
