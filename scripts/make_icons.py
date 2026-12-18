"""生成启途的桌面图标（PNG / ICO）。运行：python scripts/make_icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
BUILD.mkdir(exist_ok=True)

S = 2048
canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
draw = ImageDraw.Draw(canvas)

# 暖金色圆角底
margin = int(S * 0.045)
box = (margin, margin, S - margin, S - margin)
radius = int(S * 0.26)
draw.rounded_rectangle(box, radius=radius, fill=(200, 169, 106, 255))

# 柔和内高光
highlight = Image.new("RGBA", (S, S), (0, 0, 0, 0))
hd = ImageDraw.Draw(highlight)
hd.rounded_rectangle(
    (margin + 6, margin + 6, S - margin - 6, S - margin - 6),
    radius=radius - 6,
    outline=(255, 250, 237, 45),
    width=10,
)
canvas.alpha_composite(highlight)

# 山脊 / 向前路径
scale = S / 48
def p(x, y):
    return (x * scale, y * scale)

line_points = [
    p(10.5, 32.5),
    p(20.4, 15.2),
    p(26.1, 25.8),
    p(31.2, 18.2),
    p(38.5, 31.3),
]
dark = (18, 36, 28, 255)
draw.line(line_points, fill=dark, width=int(2.3 * scale), joint="curve")
for x, y in (line_points[0], line_points[-1], line_points[1]):
    r = 1.15 * scale
    draw.ellipse((x - r, y - r, x + r, y + r), fill=dark)

# 地平线
horizon_y = 35.7 * scale
draw.line(
    [(10 * scale, horizon_y), (38 * scale, horizon_y)],
    fill=(18, 36, 28, 120),
    width=int(1.5 * scale),
)

# 小太阳
sun_r = 2.4 * scale
sx, sy = 34.8 * scale, 11.8 * scale
draw.ellipse((sx - sun_r, sy - sun_r, sx + sun_r, sy + sun_r), fill=(248, 241, 226, 255))

# 输出抗锯齿后的尺寸
png = canvas.resize((512, 512), Image.LANCZOS)
png.save(BUILD / "icon.png")

# ICO 使用多尺寸，保证任务栏和资源管理器都清晰
ico_sizes = [16, 24, 32, 48, 64, 128, 256]
png.save(
    BUILD / "icon.ico",
    format="ICO",
    sizes=[(size, size) for size in ico_sizes],
)

print(f"created {BUILD / 'icon.png'} and {BUILD / 'icon.ico'}")
