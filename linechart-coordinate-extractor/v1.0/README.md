# linechart-coordinate-extractor

用 Python 从折线图图片中提取：
- 坐标轴（x 轴、y 轴）
- 每条折线的像素级坐标（以坐标轴交点为 `(0,0)`）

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

## 说明

不同图表样式差异较大。如果你给我一两张真实样图，我可以继续帮你调参数（例如轴线粗细、颜色容忍、插值间距）提高准确率。
