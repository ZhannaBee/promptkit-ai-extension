"""Generate crisp anti-aliased PromptKit PNG icons (16, 32, 48, 128) using Python stdlib only."""

from __future__ import annotations

import math
from pathlib import Path
import struct
import zlib

OUT_DIR = Path(__file__).resolve().parent.parent / "extension" / "icons"


def png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)


def encode_png_rgba(width: int, height: int, rgba_rows: list[bytes]) -> bytes:
    raw = b"".join(b"\x00" + row for row in rgba_rows)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", zlib.compress(raw, level=9))
        + png_chunk(b"IEND", b"")
    )


def dist_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    c1 = vx * wx + vy * wy
    if c1 <= 0.0:
        return math.hypot(px - ax, py - ay)
    c2 = vx * vx + vy * vy
    if c2 <= c1:
        return math.hypot(px - bx, py - by)
    t = c1 / c2
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy))


def sample_icon(u: float, v: float) -> tuple[float, float, float, float]:
    """Sample RGBA in normalized [0, 1] x [0, 1]: indigo-violet rounded square + crisp white '/p' glyph."""
    margin = 0.055
    radius = 0.22
    cx, cy = abs(u - 0.5), abs(v - 0.5)
    hx, hy = 0.5 - margin - radius, 0.5 - margin - radius
    dx = max(cx - hx, 0.0)
    dy = max(cy - hy, 0.0)
    sdf = math.hypot(dx, dy) - radius
    if sdf > 0.0:
        return (0.0, 0.0, 0.0, 0.0)

    # Smooth indigo (#4f46e5) -> violet (#7c3aed) diagonal gradient
    t = min(1.0, max(0.0, 0.45 * u + 0.55 * v))
    bg_r = 79.0 * (1.0 - t) + 124.0 * t
    bg_g = 70.0 * (1.0 - t) + 58.0 * t
    bg_b = 229.0 * (1.0 - t) + 237.0 * t

    # Subtle inner top highlight for depth
    if v < 0.26 and sdf > -0.14:
        hi = max(0.0, (0.26 - v) / 0.26) * 0.12
        bg_r = min(255.0, bg_r + 255.0 * hi)
        bg_g = min(255.0, bg_g + 255.0 * hi)
        bg_b = min(255.0, bg_b + 255.0 * hi)

    # "/" slash stroke on left half (amber-gold tint for prompt command pop)
    slash_d = dist_segment(u, v, 0.24, 0.72, 0.41, 0.27)
    if slash_d <= 0.048:
        return (253.0, 224.0, 71.0, 255.0)  # crisp warm yellow (#fde047)

    # "p" letter on right half:
    # Vertical stem
    stem_d = dist_segment(u, v, 0.53, 0.34, 0.53, 0.77)
    # Circular bowl centered at (0.64, 0.47) with outer radius 0.145, inner radius 0.068
    bowl_r = math.hypot((u - 0.635) * 0.96, v - 0.475)
    in_bowl = 0.064 <= bowl_r <= 0.148 and u >= 0.525
    # Connect stem cleanly to bowl
    if stem_d <= 0.044 or in_bowl:
        return (255.0, 255.0, 255.0, 255.0)

    return (bg_r, bg_g, bg_b, 255.0)


def render_icon(size: int) -> bytes:
    ss = 4
    rows: list[bytes] = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            r_acc = g_acc = b_acc = a_acc = 0.0
            for sy in range(ss):
                for sx in range(ss):
                    u = (x + (sx + 0.5) / ss) / size
                    v = (y + (sy + 0.5) / ss) / size
                    r, g, b, a = sample_icon(u, v)
                    af = a / 255.0
                    r_acc += r * af
                    g_acc += g * af
                    b_acc += b * af
                    a_acc += a
            samples = ss * ss
            a_out = a_acc / samples
            if a_out > 0.0:
                af = a_out / 255.0
                r_out = min(255, max(0, round((r_acc / samples) / af)))
                g_out = min(255, max(0, round((g_acc / samples) / af)))
                b_out = min(255, max(0, round((b_acc / samples) / af)))
            else:
                r_out = g_out = b_out = 0
            row.extend((r_out, g_out, b_out, min(255, max(0, round(a_out)))))
        rows.append(bytes(row))
    return encode_png_rgba(size, size, rows)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for size in (16, 32, 48, 128):
        out_path = OUT_DIR / f"icon{size}.png"
        out_path.write_bytes(render_icon(size))
        print(f"Generated {out_path.name} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
