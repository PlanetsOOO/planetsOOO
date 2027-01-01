#!/usr/bin/env python3
"""Render the 1280x720 X player-card still from the site's NASA-derived maps.

Usage:
  python3 scripts/render-x-card-wide.py
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
TEXTURES = ROOT / "public" / "textures"
OUT = ROOT / "public" / "x-card-wide.jpg"

WIDTH = 1280
HEIGHT = 720
JPEG_QUALITY = 90


def load_rgb(path: Path) -> np.ndarray:
    image = Image.open(path).convert("RGB")
    return np.asarray(image, dtype=np.float32) / 255.0


def sample_equirect(tex: np.ndarray, lon: np.ndarray, lat: np.ndarray) -> np.ndarray:
    h, w = tex.shape[:2]
    u = (lon / (2.0 * np.pi) + 0.5) * (w - 1)
    v = (0.5 - lat / np.pi) * (h - 1)
    u0 = np.floor(u).astype(np.int32)
    v0 = np.floor(v).astype(np.int32)
    u1 = np.clip(u0 + 1, 0, w - 1)
    v1 = np.clip(v0 + 1, 0, h - 1)
    u0 = np.clip(u0, 0, w - 1)
    v0 = np.clip(v0, 0, h - 1)
    fu = (u - u0)[..., None]
    fv = (v - v0)[..., None]
    top = tex[v0, u0] * (1.0 - fu) + tex[v0, u1] * fu
    bot = tex[v1, u0] * (1.0 - fu) + tex[v1, u1] * fu
    return top * (1.0 - fv) + bot * fv


def rotate_y(normals: np.ndarray, angle: float) -> np.ndarray:
    c, s = np.cos(angle), np.sin(angle)
    x, y, z = normals[..., 0], normals[..., 1], normals[..., 2]
    out = np.empty_like(normals)
    out[..., 0] = c * x + s * z
    out[..., 1] = y
    out[..., 2] = -s * x + c * z
    return out


def rotate_x(normals: np.ndarray, angle: float) -> np.ndarray:
    c, s = np.cos(angle), np.sin(angle)
    x, y, z = normals[..., 0], normals[..., 1], normals[..., 2]
    out = np.empty_like(normals)
    out[..., 0] = x
    out[..., 1] = c * y - s * z
    out[..., 2] = s * y + c * z
    return out


def sphere_normals(
    xs: np.ndarray,
    ys: np.ndarray,
    cx: float,
    cy: float,
    radius: float,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    nx = (xs - cx) / radius
    ny = (cy - ys) / radius
    r2 = nx * nx + ny * ny
    mask = r2 <= 1.0
    nz = np.zeros_like(nx)
    nz[mask] = np.sqrt(np.clip(1.0 - r2[mask], 0.0, 1.0))
    normals = np.stack([nx, ny, nz], axis=-1)
    return normals, mask, r2


def shade_earth(
    normals: np.ndarray,
    mask: np.ndarray,
    day: np.ndarray,
    night: np.ndarray,
    clouds: np.ndarray,
    light: np.ndarray,
) -> np.ndarray:
    view = rotate_x(rotate_y(normals, np.deg2rad(-18.0)), np.deg2rad(12.0))
    lat = np.arcsin(np.clip(view[..., 1], -1.0, 1.0))
    lon = np.arctan2(view[..., 0], view[..., 2])
    day_c = sample_equirect(day, lon, lat)
    night_c = sample_equirect(night, lon, lat)
    cloud_c = sample_equirect(clouds, lon, lat)
    cloud_a = np.clip(cloud_c.mean(axis=-1, keepdims=True) * 1.15, 0.0, 0.82)

    ndotl = np.clip((normals * light).sum(axis=-1), 0.0, 1.0)
    day_lit = day_c * (0.16 + 0.84 * ndotl[..., None])
    night_lit = night_c * np.array([1.15, 0.92, 0.55], dtype=np.float32) * 1.35
    night_mix = np.clip(1.0 - ndotl * 1.35, 0.0, 1.0)[..., None]
    color = day_lit * (1.0 - night_mix) + night_lit * night_mix
    color = color * (1.0 - cloud_a) + np.clip(cloud_c * 1.05, 0.0, 1.0) * cloud_a * (
        0.22 + 0.78 * ndotl[..., None]
    )

    # Soft limb darkening so the disc reads as a sphere.
    limb = np.clip(normals[..., 2], 0.0, 1.0)[..., None]
    color *= 0.55 + 0.45 * limb
    color = np.where(mask[..., None], color, 0.0)
    return color


def shade_moon(
    normals: np.ndarray,
    mask: np.ndarray,
    moon: np.ndarray,
    light: np.ndarray,
) -> np.ndarray:
    view = rotate_y(normals, np.deg2rad(40.0))
    lat = np.arcsin(np.clip(view[..., 1], -1.0, 1.0))
    lon = np.arctan2(view[..., 0], view[..., 2])
    albedo = sample_equirect(moon, lon, lat)
    ndotl = np.clip((normals * light).sum(axis=-1), 0.0, 1.0)
    color = albedo * (0.08 + 0.92 * ndotl[..., None])
    limb = np.clip(normals[..., 2], 0.0, 1.0)[..., None]
    color *= 0.62 + 0.38 * limb
    return np.where(mask[..., None], color, 0.0)


def atmosphere_glow(
    r2: np.ndarray,
    mask: np.ndarray,
    light: np.ndarray,
    normals: np.ndarray,
) -> np.ndarray:
    # Thin blue rim just outside the disc, stronger on the day limb.
    dist = np.sqrt(np.clip(r2, 0.0, None))
    rim = np.clip(1.0 - np.abs(dist - 1.015) / 0.085, 0.0, 1.0)
    rim = rim * rim
    day = np.clip((normals * light).sum(axis=-1) * 0.65 + 0.35, 0.15, 1.0)
    glow = np.zeros(r2.shape + (3,), dtype=np.float32)
    glow[..., 0] = 0.28 * rim * day
    glow[..., 1] = 0.55 * rim * day
    glow[..., 2] = 1.00 * rim * day
    glow[mask] *= 0.35
    return glow


def starfield(stars: np.ndarray) -> np.ndarray:
    # Stretch the star map across the wide frame and keep it dark.
    img = Image.fromarray((stars * 255).astype(np.uint8), mode="RGB")
    wide = img.resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC)
    field = np.asarray(wide, dtype=np.float32) / 255.0
    field = np.clip(field * 1.35 - 0.04, 0.0, 1.0)
    # Extra faint procedural stars so the crop stays lively.
    rng = np.random.default_rng(7)
    canvas = field.copy()
    count = 420
    xs = rng.integers(0, WIDTH, size=count)
    ys = rng.integers(0, HEIGHT, size=count)
    bright = rng.random(count) ** 2.4
    for x, y, b in zip(xs, ys, bright):
        canvas[y, x] = np.clip(canvas[y, x] + b, 0.0, 1.0)
        if b > 0.72 and 0 < x < WIDTH - 1 and 0 < y < HEIGHT - 1:
            canvas[y, x - 1] += b * 0.25
            canvas[y, x + 1] += b * 0.25
            canvas[y - 1, x] += b * 0.25
            canvas[y + 1, x] += b * 0.25
    return np.clip(canvas, 0.0, 1.0)


def main() -> None:
    day = load_rgb(TEXTURES / "8k_earth_daymap.jpg")
    night = load_rgb(TEXTURES / "8k_earth_nightmap.jpg")
    clouds = load_rgb(TEXTURES / "8k_earth_clouds.jpg")
    moon = load_rgb(TEXTURES / "8k_moon.jpg")
    stars = load_rgb(TEXTURES / "2k_stars.jpg")

    ys, xs = np.mgrid[0:HEIGHT, 0:WIDTH]
    xs = xs.astype(np.float32)
    ys = ys.astype(np.float32)

    # Earth fills ~62% of frame height and sits slightly left of center.
    earth_r = HEIGHT * 0.31
    earth_cx = WIDTH * 0.46
    earth_cy = HEIGHT * 0.52
    light = np.array([-0.42, 0.28, 0.86], dtype=np.float32)
    light /= np.linalg.norm(light)

    earth_n, earth_mask, earth_r2 = sphere_normals(xs, ys, earth_cx, earth_cy, earth_r)
    earth = shade_earth(earth_n, earth_mask, day, night, clouds, light)
    glow = atmosphere_glow(earth_r2, earth_mask, light, earth_n)

    moon_r = HEIGHT * 0.055
    moon_cx = WIDTH * 0.78
    moon_cy = HEIGHT * 0.30
    moon_n, moon_mask, _ = sphere_normals(xs, ys, moon_cx, moon_cy, moon_r)
    moon_rgb = shade_moon(moon_n, moon_mask, moon, light)

    frame = starfield(stars)
    frame = frame + glow
    frame = np.where(moon_mask[..., None], moon_rgb, frame)
    frame = np.where(earth_mask[..., None], earth, frame)

    # Gentle vignette so the corners stay cinematic without hiding stars.
    nx = (xs / (WIDTH - 1) - 0.5) * 1.15
    ny = (ys / (HEIGHT - 1) - 0.5) * 1.35
    vignette = np.clip(1.0 - (nx * nx + ny * ny) * 0.28, 0.72, 1.0)[..., None]
    frame = np.clip(frame * vignette, 0.0, 1.0)

    image = Image.fromarray((frame * 255.0 + 0.5).astype(np.uint8), mode="RGB")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    image.save(OUT, format="JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
    size_kb = OUT.stat().st_size / 1024
    print(f"wrote {OUT} ({size_kb:.1f} KB, {WIDTH}x{HEIGHT})")
    if size_kb > 500:
        raise SystemExit("card image is over 500 KB")


if __name__ == "__main__":
    main()
