"""Draws build/icon.png, the application icon: a magnifying glass on the green of the app."""

import math
import struct
import zlib
from pathlib import Path

SIZE = 512
SAMPLES = 3
GREEN = (33, 58, 48)
PAPER = (247, 248, 244)
RED = (157, 51, 40)


def segment_distance(x: float, y: float, start: tuple, end: tuple) -> float:
    dx, dy = end[0] - start[0], end[1] - start[1]
    along = max(0.0, min(1.0, ((x - start[0]) * dx + (y - start[1]) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - start[0] - along * dx, y - start[1] - along * dy)


def color_at(x: float, y: float) -> tuple | None:
    lens = math.hypot(x - 222, y - 222)
    if 108 <= lens <= 148:
        return PAPER
    if lens > 148 and segment_distance(x, y, (330, 330), (408, 408)) <= 32:
        return PAPER
    if lens <= 34:
        return RED
    # Rounded square behind the glass.
    corner = 108
    dx = max(corner - x, 0, x - (SIZE - corner))
    dy = max(corner - y, 0, y - (SIZE - corner))
    return GREEN if math.hypot(dx, dy) <= corner else None


def pixel(column: int, row: int) -> bytes:
    colors = []
    for i in range(SAMPLES):
        for j in range(SAMPLES):
            color = color_at(column + (i + 0.5) / SAMPLES, row + (j + 0.5) / SAMPLES)
            if color:
                colors.append(color)
    if not colors:
        return bytes(4)
    channels = [round(sum(channel) / len(colors)) for channel in zip(*colors)]
    return bytes([*channels, round(255 * len(colors) / SAMPLES**2)])


def chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def main() -> None:
    rows = b"".join(b"\0" + b"".join(pixel(column, row) for column in range(SIZE)) for row in range(SIZE))
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(rows, 9))
        + chunk(b"IEND", b"")
    )
    target = Path(__file__).resolve().parents[1] / "build" / "icon.png"
    target.parent.mkdir(exist_ok=True)
    target.write_bytes(png)


if __name__ == "__main__":
    main()
