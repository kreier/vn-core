#!/usr/bin/env python3
"""Generate crisp anti-aliased PWA PNG icons for vn-core using pure Python stdlib."""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "icons"


def write_png(path: Path, width: int, height: int, rgba_bytes: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(rgba_bytes[y * stride : (y + 1) * stride])
    idat = zlib.compress(bytes(raw), level=9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.write_bytes(png)


def rounded_rect_sdf(x: float, y: float, cx: float, cy: float, hw: float, hh: float, r: float) -> float:
    dx = abs(x - cx) - hw + r
    dy = abs(y - cy) - hh + r
    return math.hypot(max(dx, 0.0), max(dy, 0.0)) + min(max(dx, dy), 0.0) - r


def seg_dist(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    abx, aby = bx - ax, by - ay
    apx, apy = px - ax, py - ay
    denom = abx * abx + aby * aby
    t = 0.0 if denom == 0 else max(0.0, min(1.0, (apx * abx + apy * aby) / denom))
    return math.hypot(px - (ax + t * abx), py - (ay + t * aby))


def star_sdf(px: float, py: float, cx: float, cy: float, outer_r: float, inner_r: float) -> float:
    # Point-in-polygon + min edge distance for 5-point star
    pts = []
    for k in range(10):
        ang = -math.pi / 2 + k * math.pi / 5
        r = outer_r if k % 2 == 0 else inner_r
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    inside = False
    min_d = 1e9
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        min_d = min(min_d, seg_dist(px, py, x1, y1, x2, y2))
        if ((y1 > py) != (y2 > py)) and (px < (x2 - x1) * (py - y1) / (y2 - y1 + 1e-12) + x1):
            inside = not inside
    return -min_d if inside else min_d


def letter_vn_sdf(x: float, y: float, scale: float) -> float:
    """Geometric bold lowercase 'vn' centered around (0.5, 0.57)."""
    # Normalize relative to scale
    sx = (x - 0.5) / scale + 0.5
    sy = (y - 0.56) / scale + 0.56

    stroke = 0.038
    # Letter 'v': two thick diagonals meeting at bottom
    d_v1 = seg_dist(sx, sy, 0.25, 0.45, 0.355, 0.69) - stroke
    d_v2 = seg_dist(sx, sy, 0.46, 0.45, 0.355, 0.69) - stroke
    d = min(d_v1, d_v2)

    # Letter 'n': left stem + arch + right stem
    d_n1 = seg_dist(sx, sy, 0.545, 0.45, 0.545, 0.69) - stroke
    d_n2 = seg_dist(sx, sy, 0.745, 0.545, 0.745, 0.69) - stroke
    # Top arch centered at (0.645, 0.545), radius 0.10, upper semicircle only
    arc_x = sx - 0.645
    arc_y = sy - 0.545
    if arc_y <= 0:
        d_arch = abs(math.hypot(arc_x, arc_y) - 0.10) - stroke
    else:
        d_arch = min(math.hypot(arc_x + 0.10, arc_y), math.hypot(arc_x - 0.10, arc_y)) - stroke
    d = min(d, d_n1, d_n2, d_arch)
    return d * scale


def render_icon(size: int, maskable: bool = False) -> bytes:
    buf = bytearray(size * size * 4)
    aa = 1.4 / size
    content_scale = 0.78 if maskable else 1.0

    for py in range(size):
        y = (py + 0.5) / size
        for px in range(size):
            x = (px + 0.5) / size
            idx = (py * size + px) * 4

            # Background gradient (#D94B38 -> #A82A1E)
            g = min(1.0, max(0.0, 0.55 * x + 0.55 * y - 0.05))
            br = 217 * (1 - g) + 168 * g
            bg = 75 * (1 - g) + 42 * g
            bb = 56 * (1 - g) + 30 * g

            # Subtle warm highlight radial glow at top-left
            glow = max(0.0, 1.0 - math.hypot(x - 0.25, y - 0.2) / 0.7)
            br = min(255.0, br + 20 * glow * glow)
            bg = min(255.0, bg + 14 * glow * glow)
            bb = min(255.0, bb + 8 * glow * glow)

            alpha = 1.0
            if not maskable:
                d_bg = rounded_rect_sdf(x, y, 0.5, 0.5, 0.5, 0.5, 0.22)
                alpha = max(0.0, min(1.0, 0.5 - d_bg / aa))
                if alpha <= 0.0:
                    continue

            r, g_c, b = br, bg, bb

            # Subtle inner ring
            d_ring = abs(math.hypot(x - 0.5, y - 0.5) - 0.37 * content_scale) - 0.006 * content_scale
            ring_a = max(0.0, min(1.0, 0.5 - d_ring / aa)) * 0.22
            r = r * (1 - ring_a) + 255 * ring_a
            g_c = g_c * (1 - ring_a) + 232 * ring_a
            b = b * (1 - ring_a) + 172 * ring_a

            # Golden 5-point star above 'vn'
            star_y = 0.5 - 0.23 * content_scale
            d_star = star_sdf(x, y, 0.5, star_y, 0.092 * content_scale, 0.038 * content_scale)
            star_a = max(0.0, min(1.0, 0.5 - d_star / aa))
            if star_a > 0:
                sg = max(0.0, min(1.0, (y - (star_y - 0.09)) / 0.18))
                sr = 255 * (1 - sg) + 245 * sg
                sgr = 228 * (1 - sg) + 176 * sg
                sb = 130 * (1 - sg) + 65 * sg
                r = r * (1 - star_a) + sr * star_a
                g_c = g_c * (1 - star_a) + sgr * star_a
                b = b * (1 - star_a) + sb * star_a

            # Bold geometric 'vn' glyph
            d_vn = letter_vn_sdf(x, y, content_scale)
            vn_a = max(0.0, min(1.0, 0.5 - d_vn / aa))
            if vn_a > 0:
                r = r * (1 - vn_a) + 255 * vn_a
                g_c = g_c * (1 - vn_a) + 251 * vn_a
                b = b * (1 - vn_a) + 245 * vn_a

            # Golden accent bar underneath
            bar_y = 0.5 + 0.265 * content_scale
            d_bar = rounded_rect_sdf(x, y, 0.5, bar_y, 0.15 * content_scale, 0.015 * content_scale, 0.015 * content_scale)
            bar_a = max(0.0, min(1.0, 0.5 - d_bar / aa)) * 0.95
            if bar_a > 0:
                r = r * (1 - bar_a) + 249 * bar_a
                g_c = g_c * (1 - bar_a) + 196 * bar_a
                b = b * (1 - bar_a) + 92 * bar_a

            buf[idx] = int(round(max(0, min(255, r))))
            buf[idx + 1] = int(round(max(0, min(255, g_c))))
            buf[idx + 2] = int(round(max(0, min(255, b))))
            buf[idx + 3] = int(round(max(0, min(255, alpha * 255))))
    return bytes(buf)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("maskable-512.png", 512, True),
        ("apple-touch-icon.png", 180, True),
    ]
    for name, size, maskable in specs:
        out = OUT_DIR / name
        write_png(out, size, size, render_icon(size, maskable))
        print(f"Generated {out} ({size}x{size}, {out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
