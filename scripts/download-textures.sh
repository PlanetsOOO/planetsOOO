#!/usr/bin/env bash
# Planetary approach maps → public/textures/
# Source: Solar System Scope (CC-BY 4.0) — visualization-grade equirectangular maps.
# NASA mission lineage cited per-planet in src/data/planets.ts.
#
# Reality of the SSS pack (2026): 8k for Sun–Saturn + Moon; Uranus/Neptune are
# 2k-only; SSS no longer hosts 4k majors. We derive 4k by downscaling 8k so the
# approach ladder (2k → 4k → 8k) still has a mid tier.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/public/textures"
BASE="https://www.solarsystemscope.com/textures/download"
mkdir -p "$OUT"

# Always keep / refresh these (2k + extras that stay 2k-only).
BASE_FILES=(
  2k_sun.jpg
  2k_mercury.jpg
  2k_venus_surface.jpg
  2k_earth_daymap.jpg
  2k_earth_nightmap.jpg
  2k_earth_clouds.jpg
  2k_moon.jpg
  2k_mars.jpg
  2k_jupiter.jpg
  2k_saturn.jpg
  2k_saturn_ring_alpha.png
  2k_uranus.jpg
  2k_neptune.jpg
  2k_stars.jpg
)

# 8k available from SSS — approach governor + PlanetMesh look for these.
EIGHT_K_FILES=(
  8k_sun.jpg
  8k_mercury.jpg
  8k_venus_surface.jpg
  8k_earth_daymap.jpg
  8k_earth_nightmap.jpg
  8k_earth_clouds.jpg
  8k_moon.jpg
  8k_mars.jpg
  8k_jupiter.jpg
  8k_saturn.jpg
)

# 4k majors are derived from matching 8k (SSS dropped 4k planet daymaps).
DERIVE_4K_FROM_8K=(
  sun
  mercury
  venus_surface
  earth_daymap
  earth_nightmap
  earth_clouds
  moon
  mars
  jupiter
  saturn
)

download() {
  local f="$1"
  if [[ -f "$OUT/$f" ]]; then
    echo "✓ $f"
    return 0
  fi
  echo "→ $f"
  if ! curl -fsSL "$BASE/$f" -o "$OUT/$f"; then
    echo "✗ $f (skipped — not on SSS)"
    rm -f "$OUT/$f"
    return 1
  fi
}

echo "Downloading base + 8k maps…"
for f in "${BASE_FILES[@]}"; do
  download "$f" || true
done
for f in "${EIGHT_K_FILES[@]}"; do
  download "$f" || true
done

echo "Deriving 4k mid-tiers from 8k (sips)…"
if ! command -v sips >/dev/null 2>&1; then
  echo "warn: sips not found — install Xcode CLT or generate 4k another way"
else
  for stem in "${DERIVE_4K_FROM_8K[@]}"; do
    src="$OUT/8k_${stem}.jpg"
    dst="$OUT/4k_${stem}.jpg"
    if [[ ! -f "$src" ]]; then
      echo "skip 4k_${stem}.jpg (no 8k source)"
      continue
    fi
    if [[ -f "$dst" ]]; then
      echo "✓ 4k_${stem}.jpg"
      continue
    fi
    width="$(sips -g pixelWidth "$src" 2>/dev/null | awk '/pixelWidth/{print $2}')"
    # SSS labels some maps 8k that are actually 4k (e.g. Jupiter/Saturn).
    if [[ "${width:-0}" -ge 7000 ]]; then
      echo "→ 4k_${stem}.jpg (downscale from ${width}px)"
      sips -z 2048 4096 "$src" --out "$dst" >/dev/null
    else
      echo "→ 4k_${stem}.jpg (copy — source is ${width:-?}px, not true 8k)"
      cp "$src" "$dst"
    fi
  done
fi

echo
echo "Done. Textures in $OUT"
echo "Note: Uranus/Neptune stay 2k (SSS has no higher pack) — approach loader falls back."
ls -lah "$OUT" | sed -n '1,5p'
echo "…"
du -sh "$OUT"
