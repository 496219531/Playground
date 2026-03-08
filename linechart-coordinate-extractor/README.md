# linechart-coordinate-extractor

用 Python 从折线图图片中提取：
- 坐标轴（x 轴、y 轴）
- 每条折线的像素级坐标（以坐标轴交点为 `(0,0)`）
- OCR 自动识别真实刻度（日期/数值）并映射真实坐标

## 功能对应你的需求

1. 识别坐标轴：
   - 自动检测图里“横平竖直”的两条轴线
   - 不解析单位，仅定位像素位置

2. 多颜色折线 + 抗锯齿粗线：
   - 通过 HSV 色调峰值自动分离不同线条
   - 每个 x 位置输出线条 y 像素的中位数（厚线取中心）
   - 允许颜色有范围波动（平滑边缘）

3. 连续线 + 交叉：
   - 每条线独立提取，支持交叉场景
   - 交叉处可能丢失少量像素时，用短间距插值补齐

4. 坐标系定义：
   - 原点是 x 轴与 y 轴交点
   - 输出坐标为 `(x_rel, y_rel)`：
     - `x_rel = x_pixel - y_axis_x`
     - `y_rel = x_axis_y - y_pixel`（向上为正）

5. OCR 自动真实刻度：
   - 使用 `rapidocr-onnxruntime` 识别 x/y 轴刻度文字
   - 自动拟合 `x_rel -> 日期`、`y_rel -> 数值` 的线性映射
   - 输出每条线的真实坐标点（日期 + 数值）

## 安装

```bash
cd /Users/hkk/Documents/Playground/linechart-coordinate-extractor
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install -e .
```

## 使用

```bash
linechart-extract \
  --image ./input/chart.png \
  --out ./output/coords.json \
  --debug-image ./output/debug.png
```

可选参数：
- `--max-lines`：最多识别几条线（默认 8）
- `--hue-window`：颜色容忍度（默认 10）
- `--out-real`：输出 OCR 真实刻度映射结果 JSON
- `--debug-ocr-image`：输出 OCR 锚点调试图
- `--ocr-min-confidence`：OCR 最低置信度（默认 0.55）
- `--out-interval`：输出“手动区间映射”结果 JSON
- `--x-kind`：`number` 或 `date`
- `--x-start/--x-end`：x 轴真实区间起止
- `--y-start/--y-end`：y 轴真实区间起止

开启 OCR 示例：

```bash
linechart-extract \
  --image ./input/chart.png \
  --out ./output/coords.json \
  --out-real ./output/coords_real.json \
  --debug-ocr-image ./output/ocr_debug.png
```

手动区间映射（推荐你当前这个需求）：

```bash
linechart-extract \
  --image ./input/chart.png \
  --out ./output/coords.json \
  --out-interval ./output/coords_interval.json \
  --x-kind date \
  --x-start 2021-12-31 \
  --x-end 2022-11-30 \
  --y-start 0.5 \
  --y-end 2.5
```

说明：
- 当 `--x-kind date` 时，程序会把日期转成 `datetime64[D]` 的整数底层值做线性映射，再输出：
  - `x_value_int`（整数底层值）
  - `x_value_date`（可读日期）

## 输出 JSON 示例

```json
{
  "origin": {"x": 0, "y": 0},
  "axis_intersection_pixel": {"x": 66, "y": 412},
  "lines": [
    {
      "id": 1,
      "color_hue": 4,
      "coordinates": [[0, 25], [1, 25], [2, 26]]
    }
  ]
}
```

## 代码结构

- `src/linechart_extractor/extractor.py`：核心识别算法
- `src/linechart_extractor/cli.py`：命令行入口
- `src/linechart_extractor/ocr_scale.py`：OCR 刻度识别与真实坐标映射

## 说明

不同图表样式差异较大。如果你给我一两张真实样图，我可以继续帮你调参数（例如轴线粗细、颜色容忍、插值间距）提高准确率。
