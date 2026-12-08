#!/usr/bin/env python3
"""Redraw Anywhere City from its supplied plan as source-aligned vector paths.

Map-only labels and service pins are removed. The cleaned, full-color city art
is quantized to a compact palette and rebuilt as merged SVG vector rectangles;
the gameplay map contains no embedded bitmap. A separate collision atlas and
traffic data are derived from the same cleaned geometry.
"""
from __future__ import annotations

import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = ROOT / "assets" / "anywhere-city-map-reference.webp"
DEFAULT_OUTPUT = ROOT / "assets" / "anywhere-city-gameplay.svg"
DEFAULT_COLLISION_OUTPUT = ROOT / "assets" / "anywhere-city-collision.webp"
DEFAULT_DATA_OUTPUT = ROOT / "assets" / "anywhere-city-map-data.js"

# Rounded district-name plaques in the overview image: x, y, width, height.
# Only the plaque pixels are removed; the image geometry around them remains.
LABEL_PILLS = [
    (33, 108, 197, 30),       # Mobile RV Park
    (236, 183, 209, 31),      # Guntersville
    (449, 173, 118, 30),      # Zenoton
    (722, 107, 171, 31),      # The Village
    (700, 297, 111, 31),      # Cayman
    (869, 401, 139, 31),      # Army Base
    (570, 452, 120, 31),      # Wormley
    (759, 484, 84, 31),       # Arbo
    (141, 333, 156, 31),      # Redemption
    (47, 598, 119, 31),      # Belmont
    (231, 711, 108, 31),      # Morton
    (507, 714, 173, 31),      # Xanadu
    (812, 714, 191, 34),      # Dominatrix
    (492, 827, 123, 31),      # Largo
    (529, 892, 164, 31),      # Stromberg
    (37, 937, 145, 34),       # Prison
]

# POI circles visible in the plan. These are map UI, not in-world geometry.
POI_CIRCLES = [
    (18, 18, 20), (103, 248, 21), (345, 101, 22), (372, 119, 21),
    (173, 176, 23), (203, 160, 21), (653, 73, 21), (781, 81, 21),
    (838, 83, 21), (908, 131, 21), (988, 171, 21), (869, 285, 21),
    (488, 515, 21), (31, 428, 20), (936, 608, 22), (710, 856, 21),
    (889, 864, 21), (829, 908, 22), (950, 907, 22), (949, 765, 21),
    (752, 968, 21), (30, 729, 21),
]

# First-aid/task pins are square instead of circular.
POI_SQUARES = [
    (29, 426, 37, 37), (560, 359, 37, 37),
    (842, 589, 37, 37), (198, 838, 37, 37),
    (454, 516, 31, 52),  # small plus and dollar marker pair
]

# The source atlas is already pixel art. This quiet concrete/steel LUT removes
# the broad map-overlay washes without flattening the actual street/building
# contrast.  Water keeps a separate blue channel underneath this palette.
PALETTE = [
    (0,   (18, 23, 29)),
    (18,  (21, 27, 33)),
    (36,  (27, 34, 40)),
    (54,  (34, 42, 48)),
    (72,  (42, 51, 57)),
    (90,  (52, 62, 67)),
    (108, (64, 74, 77)),
    (126, (78, 87, 86)),
    (144, (94, 101, 96)),
    (162, (114, 117, 105)),
    (180, (137, 135, 118)),
    (198, (159, 153, 132)),
    (216, (180, 171, 147)),
    (234, (200, 189, 162)),
    (255, (216, 205, 178)),
]


def _rounded_rect(mask: np.ndarray, x: int, y: int, width: int, height: int, radius: int) -> None:
    h, w = mask.shape
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(w, x + width), min(h, y + height)
    if x0 >= x1 or y0 >= y1:
        return
    radius = min(radius, (x1 - x0) // 2, (y1 - y0) // 2)
    cv2.rectangle(mask, (x0 + radius, y0), (x1 - 1 - radius, y1 - 1), 255, -1)
    cv2.rectangle(mask, (x0, y0 + radius), (x1 - 1, y1 - 1 - radius), 255, -1)
    for cx, cy in ((x0 + radius, y0 + radius), (x1 - 1 - radius, y0 + radius),
                   (x0 + radius, y1 - 1 - radius), (x1 - 1 - radius, y1 - 1 - radius)):
        cv2.circle(mask, (cx, cy), radius, 255, -1)


def _annotation_masks(source: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    h, w = source.shape[:2]
    labels = np.zeros((h, w), dtype=np.uint8)
    icons = np.zeros((h, w), dtype=np.uint8)
    for x, y, width, height in LABEL_PILLS:
        _rounded_rect(labels, x - 1, y - 1, width + 2, height + 2, 15)
    for x, y, radius in POI_CIRCLES:
        cv2.circle(icons, (x, y), radius + 3, 255, -1)
    for x, y, width, height in POI_SQUARES:
        cv2.rectangle(icons, (x - 3, y - 3), (x + width + 3, y + height + 3), 255, -1)

    # A final tight colour pass catches square red-cross pins whose antialiased
    # edge lies just outside the manually defined boxes.
    hsv = cv2.cvtColor(source, cv2.COLOR_BGR2HSV)
    red = (((hsv[:, :, 0] < 9) | (hsv[:, :, 0] > 170)) &
           (hsv[:, :, 1] > 145) & (hsv[:, :, 2] > 115)).astype(np.uint8) * 255
    red = cv2.morphologyEx(red, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    components, _, stats, _ = cv2.connectedComponentsWithStats(red, 8)
    for i in range(1, components):
        x, y, width, height, area = [int(v) for v in stats[i]]
        if 8 <= width <= 48 and 8 <= height <= 48 and area > 70:
            cv2.rectangle(icons, (x - 2, y - 2), (x + width + 2, y + height + 2), 255, -1)
    labels = cv2.dilate(labels, np.ones((3, 3), np.uint8), iterations=1)
    icons = cv2.dilate(icons, np.ones((3, 3), np.uint8), iterations=1)
    return labels, icons


def _patch_annotation_region(source: np.ndarray, fill_mask: np.ndarray,
                             all_annotations: np.ndarray, x: int, y: int,
                             width: int, height: int, pad: int = 7) -> np.ndarray:
    """Replace map UI with a texture-matched patch from the same city atlas."""
    image_h, image_w = source.shape[:2]
    x0, y0 = max(0, x - pad), max(0, y - pad)
    x1, y1 = min(image_w, x + width + pad), min(image_h, y + height + pad)
    target = source[y0:y1, x0:x1]
    ph, pw = target.shape[:2]
    inner_x, inner_y = x - x0, y - y0
    ring = np.ones((ph, pw), dtype=np.uint8) * 255
    cv2.rectangle(ring, (inner_x, inner_y),
                  (min(pw - 1, inner_x + width - 1), min(ph - 1, inner_y + height - 1)), 0, -1)
    gray = cv2.cvtColor(source, cv2.COLOR_BGR2GRAY)
    search = cv2.matchTemplate(gray, cv2.cvtColor(target, cv2.COLOR_BGR2GRAY),
                               cv2.TM_SQDIFF_NORMED, mask=ring)
    sums = cv2.integral((all_annotations > 0).astype(np.uint8))
    candidate_h, candidate_w = ph, pw
    covered = (sums[candidate_h:, candidate_w:] - sums[:-candidate_h, candidate_w:]
               - sums[candidate_h:, :-candidate_w] + sums[:-candidate_h, :-candidate_w])
    search[covered > 0] = np.inf
    # Avoid copying a neighbouring fragment of the same label or its nearest
    # edge; the map contains repeated PSX tiles that make better donors.
    search[max(0, y0 - 2):min(search.shape[0], y1 + 2),
           max(0, x0 - 2):min(search.shape[1], x1 + 2)] = np.inf
    _, _, min_loc, _ = cv2.minMaxLoc(search)
    donor_x, donor_y = min_loc
    donor = source[donor_y + inner_y:donor_y + inner_y + height,
                   donor_x + inner_x:donor_x + inner_x + width]
    if donor.shape[:2] != (height, width):
        return source

    # Shift the donor's average to the target's surrounding pavement tone.
    target_ring = cv2.bitwise_and(target, target, mask=ring)
    donor_ring = source[donor_y:donor_y + ph, donor_x:donor_x + pw]
    target_mean = cv2.mean(target_ring, mask=ring)[:3]
    donor_mean = cv2.mean(donor_ring, mask=ring)[:3]
    adjusted = donor.astype(np.float32)
    for channel in range(3):
        adjusted[:, :, channel] += target_mean[channel] - donor_mean[channel]
    adjusted = np.clip(adjusted, 0, 255).astype(np.uint8)

    patch_mask = fill_mask[y:y + height, x:x + width]
    alpha = cv2.GaussianBlur(patch_mask, (7, 7), 1.4).astype(np.float32) / 255.0
    alpha = alpha[:, :, None]
    result = source.copy()
    original_patch = result[y:y + height, x:x + width].astype(np.float32)
    replacement = adjusted.astype(np.float32)
    result[y:y + height, x:x + width] = np.clip(
        original_patch * (1.0 - alpha) + replacement * alpha, 0, 255).astype(np.uint8)
    return result


def _palette_lut() -> np.ndarray:
    lut = np.zeros((256, 3), dtype=np.uint8)
    for idx, (v, color) in enumerate(PALETTE[:-1]):
        next_v, next_color = PALETTE[idx + 1]
        for value in range(v, next_v + 1):
            t = (value - v) / max(1, next_v - v)
            lut[value] = [round(color[c] + (next_color[c] - color[c]) * t) for c in range(3)]
    lut[PALETTE[-1][0]:] = PALETTE[-1][1]
    return lut


def _water_mask(source: np.ndarray, gray: np.ndarray) -> np.ndarray:
    hsv = cv2.cvtColor(source, cv2.COLOR_BGR2HSV)
    blue, green, red = [source[:, :, channel].astype(np.int16) for channel in range(3)]
    height, width = gray.shape
    yy, xx = np.ogrid[:height, :width]
    # The source uses blue as a district wash across the entire northwest.
    # Constrain the colour test to the actual canal/coast regions visible in
    # the blueprint so those neighbourhood tints never become fake water.
    canal = (xx >= width * 0.405) & (xx <= width * 0.92) & (yy <= height * 0.255)
    east_channel = (xx >= width * 0.965) & (yy >= height * 0.20) & (yy <= height * 0.35)
    south_coast = ((xx <= width * 0.035) & (yy >= height * 0.73)) | (yy >= height * 0.985)
    region = canal | east_channel | south_coast
    mask = (region & (blue > 145) & (blue - red > 42) & (blue - green > 28) &
            (green > 88) & (gray > 108) & (hsv[:, :, 2] > 125))
    water = mask.astype(np.uint8) * 255
    water = cv2.morphologyEx(water, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(water, 8)
    cleaned = np.zeros_like(water)
    for i in range(1, count):
        area = int(stats[i, cv2.CC_STAT_AREA])
        if area >= 30:
            cleaned[labels == i] = 255
    return cleaned


def _vectorize_gameplay_map(reference_rgb: np.ndarray) -> tuple[str, int]:
    """Trace the cleaned map into color-layered vector contours, never an image tag."""
    height, width = reference_rgb.shape[:2]
    # Suppress single-pixel source speckle before palette reduction. At the
    # native 1024px map this keeps roads and block outlines crisp while cutting
    # hundreds of thousands of redundant path commands from the downloadable
    # game asset.
    filtered_rgb = cv2.medianBlur(reference_rgb, 3)
    quantized = Image.fromarray(filtered_rgb, mode="RGB").quantize(
        colors=20,
        method=Image.Quantize.MEDIANCUT,
        dither=Image.Dither.NONE,
    )
    pixel_colors = np.asarray(quantized, dtype=np.uint8)
    palette = np.asarray(quantized.getpalette(), dtype=np.uint8).reshape(-1, 3)
    rectangles: list[list[tuple[int, int, int, int]]] = [[] for _ in range(len(palette))]
    active: dict[tuple[int, int, int], int] = {}

    # Join identical horizontal color runs from one row to the next. This
    # retains the supplied map's street/building geometry while reducing vector
    # output to the boundaries of contiguous color regions.
    for y, row in enumerate(pixel_colors):
        edges = np.r_[0, np.flatnonzero(row[1:] != row[:-1]) + 1, width]
        current: set[tuple[int, int, int]] = set()
        for x0, x1 in zip(edges[:-1], edges[1:]):
            current.add((int(row[x0]), int(x0), int(x1)))
        for key in set(active).difference(current):
            start_y = active.pop(key)
            color_index, x0, x1 = key
            rectangles[color_index].append((x0, start_y, x1 - x0, y - start_y))
        for key in current.difference(active):
            active[key] = y

    for (color_index, x0, x1), start_y in active.items():
        rectangles[color_index].append((x0, start_y, x1 - x0, height - start_y))

    parts = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        f'<svg version="1.1" xmlns="http://www.w3.org/2000/svg" '
        f'width="{width * 4}" height="{height * 4}" viewBox="0 0 {width} {height}">',
        '<title>Anywhere City · vector redraw of the supplied map</title>',
    ]
    for color_index, color_rectangles in enumerate(rectangles):
        if not color_rectangles:
            continue
        color = "#%02x%02x%02x" % tuple(int(value) for value in palette[color_index])
        # Relative move commands keep coordinates short in the large 1024px
        # contour stream. Each closed rectangle returns the current point to
        # its start, so the next move is the delta between rectangle origins.
        color_rectangles.sort(key=lambda rect: (rect[1], rect[0]))
        path_chunks = []
        previous = None
        for x, y, rect_width, rect_height in color_rectangles:
            move = f"M{x},{y}" if previous is None else f"m{x - previous[0]},{y - previous[1]}"
            path_chunks.append(f"{move}h{rect_width}v{rect_height}h-{rect_width}z")
            previous = (x, y)
        parts.append(f'<path fill="{color}" d="{"".join(path_chunks)}"/>')
    parts.append('</svg>')
    svg = "\n".join(parts)
    if "<image" in svg:
        raise RuntimeError("Gameplay SVG must contain traced paths, not an embedded bitmap")
    return svg, svg.count("<path")


def _collision_atlas(artwork: np.ndarray) -> np.ndarray:
    """Store only the three collision classes, losslessly and compactly."""
    red, green, blue = [artwork[:, :, channel].astype(np.int16) for channel in range(3)]
    luminance = red * 0.299 + green * 0.587 + blue * 0.114
    water = ((red < 55) & (green > 75) & (blue > 130) &
             (blue - red > 50) & (blue - green > 30) & (luminance > 70))
    blocked = (luminance < 55) & ~water

    # The renderer decodes these same three states: black blocks buildings,
    # neutral gray is walkable ground, and blue marks water. This replaces an
    # unnecessary full-color copy of the map with a lossless collision atlas.
    atlas = np.empty_like(artwork, dtype=np.uint8)
    atlas[:] = (128, 128, 128)
    atlas[blocked] = (0, 0, 0)
    atlas[water] = (20, 110, 190)
    return atlas


def _map_data_script(artwork: np.ndarray) -> str:
    height, width = artwork.shape[:2]
    gray = cv2.cvtColor(artwork, cv2.COLOR_RGB2GRAY)
    red, green, blue = [artwork[:, :, channel].astype(np.int16) for channel in range(3)]
    water = ((red < 55) & (green > 75) & (blue > 130) &
             (blue - red > 50) & (blue - green > 30) & (gray > 70))
    walkable = (gray >= 55) & ~water
    # Padding with blocked pixels makes the map edge a real collision edge for
    # the distance transform rather than an infinitely open image border.
    padded = np.pad(walkable.astype(np.uint8), 1, constant_values=0)
    clearance = cv2.distanceTransform(padded, cv2.DIST_L2, 5)[1:-1, 1:-1]
    safe = clearance >= 1.35

    # A walkable start location closest to the supplied map's northwest urban
    # spawn. Distance transform also keeps the player's collision radius off
    # the roof edges from the first frame.
    sy, sx = np.where(safe)
    interior = (sx >= 10) & (sx < width - 10) & (sy >= 10) & (sy < height - 10)
    sx, sy = sx[interior], sy[interior]
    spawn_rank = (sx - 210.5) ** 2 + (sy - 210.5) ** 2
    spawn_index = int(np.argmin(spawn_rank))
    spawn = [int(sx[spawn_index]), int(sy[spawn_index])]

    # One safe anchor per local tile, then Poisson spacing. These anchors host
    # the existing game activities without placing them inside traced roofs.
    candidates: list[tuple[float, int, int]] = []
    tile = 32
    for y0 in range(10, height - 10, tile):
        for x0 in range(10, width - 10, tile):
            y1, x1 = min(height - 10, y0 + tile), min(width - 10, x0 + tile)
            region = clearance[y0:y1, x0:x1]
            if region.size == 0:
                continue
            local_y, local_x = np.unravel_index(int(np.argmax(region)), region.shape)
            value = float(region[local_y, local_x])
            if value >= 1.35:
                candidates.append((value, x0 + int(local_x), y0 + int(local_y)))
    candidates.sort(reverse=True)
    anchors: list[tuple[int, int]] = []
    min_spacing = 22
    for _, x, y in candidates:
        if all((x - ax) ** 2 + (y - ay) ** 2 >= min_spacing ** 2 for ax, ay in anchors):
            anchors.append((x, y))
        if len(anchors) >= 600:
            break
    # Put one usable activity close to the starting block, but not directly
    # under the player sprite.
    near_y, near_x = np.where(safe &
        (((np.indices(safe.shape)[1] - spawn[0]) ** 2 +
          (np.indices(safe.shape)[0] - spawn[1]) ** 2) <= 9 ** 2))
    if len(near_x):
        near_order = np.argsort((near_x - (spawn[0] + 5)) ** 2 + (near_y - spawn[1]) ** 2)
        start_anchor = (int(near_x[near_order[0]]), int(near_y[near_order[0]]))
        anchors = [point for point in anchors
                   if (point[0] - start_anchor[0]) ** 2 + (point[1] - start_anchor[1]) ** 2 >= min_spacing ** 2]
        anchors.insert(0, start_anchor)

    # Vehicle paths follow continuous walkable corridors traced from the plan.
    # The renderer uses two cars per route, so open courtyards don't become a
    # sea of traffic while the recognizable avenues stay alive.
    routes: list[list[int]] = []
    for axis in ("h", "v"):
        for position in range(40, min(width, height) - 28, 48):
            line = safe[position, :] if axis == "h" else safe[:, position]
            transitions = np.diff(np.r_[0, line.astype(np.uint8), 0].astype(np.int16))
            starts = np.where(transitions == 1)[0]
            ends = np.where(transitions == -1)[0]
            runs = [(int(end - start), int(start), int(end))
                    for start, end in zip(starts, ends) if end - start >= 42]
            if not runs:
                continue
            _, start, end = max(runs)
            if axis == "h":
                routes.append([start, position, end, position, 2])
            else:
                routes.append([position, start, position, end, 2])

    payload = {
        "width": width,
        "height": height,
        "spawn": spawn,
        "poiAnchors": anchors,
        "trafficRoutes": routes,
    }
    import json
    body = json.dumps(payload, separators=(",", ":"))
    return "\n".join([
        "(function (root) {",
        "  'use strict';",
        "  var data = " + body + ";",
        "  if (typeof module === 'object' && module.exports) module.exports = data;",
        "  if (root) root.RatCityMapData = data;",
        "})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));",
        "",
    ])


def build(source_path: Path, output_path: Path, data_output: Path | None = None,
          debug_dir: Path | None = None,
          collision_output: Path = DEFAULT_COLLISION_OUTPUT) -> None:
    source = cv2.imread(str(source_path), cv2.IMREAD_COLOR)
    if source is None:
        raise SystemExit(f"Cannot read source map: {source_path}")

    label_mask, icon_mask = _annotation_masks(source)
    annotations = cv2.bitwise_or(label_mask, icon_mask)
    # Replace each label plate and complete POI marker with nearby, texture-
    # matched pieces of the same city atlas instead of soft blur patches.
    clean = source.copy()
    for x, y, width, height in LABEL_PILLS:
        clean = _patch_annotation_region(clean, label_mask, annotations, x, y, width, height)

    remaining_icons = icon_mask.copy()
    image_height, image_width = icon_mask.shape
    for x, y, radius in POI_CIRCLES:
        left, top = x - radius - 3, y - radius - 3
        width, height = radius * 2 + 7, radius * 2 + 7
        if left < 0 or top < 0 or left + width >= image_width or top + height >= image_height:
            continue
        clean = _patch_annotation_region(clean, icon_mask, annotations, left, top, width, height, pad=6)
        remaining_icons[top:top + height, left:left + width] = 0
    for x, y, width, height in POI_SQUARES:
        left, top = x - 3, y - 3
        patch_width, patch_height = width + 7, height + 7
        if left < 0 or top < 0 or left + patch_width >= image_width or top + patch_height >= image_height:
            continue
        clean = _patch_annotation_region(clean, icon_mask, annotations, left, top,
                                         patch_width, patch_height, pad=6)
        remaining_icons[top:top + patch_height, left:left + patch_width] = 0
    if np.any(remaining_icons):
        clean = cv2.inpaint(clean, remaining_icons, 5, cv2.INPAINT_TELEA)
    gray = cv2.cvtColor(clean, cv2.COLOR_BGR2GRAY)

    lut = _palette_lut()
    neutral = lut[gray].astype(np.float32)
    # Keep just a hint of the neighbourhood washes from the blueprint.
    muted_hsv = cv2.cvtColor(clean, cv2.COLOR_BGR2HSV)
    muted_hsv[:, :, 1] = (muted_hsv[:, :, 1].astype(np.float32) * 0.16).astype(np.uint8)
    muted_bgr = cv2.cvtColor(muted_hsv, cv2.COLOR_HSV2BGR)
    muted_rgb = cv2.cvtColor(muted_bgr, cv2.COLOR_BGR2RGB).astype(np.float32)
    # A mostly neutral game palette with barely-there colour so the map reads
    # like a GTA2 playfield, not like an annotated strategy atlas.
    artwork = np.clip(neutral * 0.84 + muted_rgb * 0.16, 0, 255).astype(np.uint8)

    water = _water_mask(clean, gray) > 0
    if np.any(water):
        luminance = gray.astype(np.float32) / 255.0
        water_color = np.zeros_like(artwork, dtype=np.float32)
        water_color[:, :, 0] = 18 + luminance * 24
        water_color[:, :, 1] = 92 + luminance * 40
        water_color[:, :, 2] = 160 + luminance * 55
        artwork[water] = np.clip(water_color[water], 0, 255).astype(np.uint8)

    # The reference is a 1024px raster enlarged several times in the play
    # view. Source-sized dither turns into chunky speckle there, so remove it
    # and apply restrained edge-preserving contrast instead of inventing detail.
    artwork_bgr = cv2.cvtColor(artwork, cv2.COLOR_RGB2BGR)
    detailed_bgr = cv2.detailEnhance(artwork_bgr, sigma_s=8, sigma_r=0.14)
    detailed_rgb = cv2.cvtColor(detailed_bgr, cv2.COLOR_BGR2RGB)
    artwork = cv2.addWeighted(detailed_rgb, 0.40, artwork, 0.60, 0)
    soft = cv2.GaussianBlur(artwork, (0, 0), 0.65)
    artwork = cv2.addWeighted(artwork, 1.14, soft, -0.14, 0)
    artwork = np.clip(artwork, 0, 255).astype(np.uint8)

    reference_rgb = cv2.cvtColor(clean, cv2.COLOR_BGR2RGB)
    vector_svg, vector_path_count = _vectorize_gameplay_map(reference_rgb)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(vector_svg, encoding="utf-8")
    collision_output.parent.mkdir(parents=True, exist_ok=True)
    collision_atlas = _collision_atlas(artwork)
    Image.fromarray(collision_atlas, mode="RGB").save(
        collision_output, "WEBP", lossless=True, method=6)
    if data_output:
        data_output.parent.mkdir(parents=True, exist_ok=True)
        data_output.write_text(_map_data_script(artwork), encoding="utf-8")
    print(f"Wrote {output_path} ({output_path.stat().st_size:,} bytes; {vector_path_count:,} source-color vector layers; {int(np.count_nonzero(annotations))} map annotations removed)")
    print(f"Wrote {collision_output} ({collision_output.stat().st_size:,} bytes of gameplay collision surfaces)")
    if data_output:
        data_size = data_output.stat().st_size
        print(f"Wrote {data_output} ({data_size:,} bytes of traced spawn, POI anchors and road routes)")

    if debug_dir:
        debug_dir.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(debug_dir / ".trace-annotation-mask.png"), annotations)
        cv2.imwrite(str(debug_dir / ".trace-water-mask.png"), water.astype(np.uint8) * 255)
        cv2.imwrite(str(debug_dir / ".trace-clean-gray.png"), gray)
        Image.fromarray(reference_rgb, mode="RGB").save(debug_dir / ".trace-clean-reference.png", "PNG")
        Image.fromarray(artwork, mode="RGB").save(debug_dir / ".trace-collision.png", "PNG")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--collision-output", type=Path, default=DEFAULT_COLLISION_OUTPUT)
    parser.add_argument("--data-output", type=Path, default=DEFAULT_DATA_OUTPUT)
    parser.add_argument("--debug-dir", type=Path)
    args = parser.parse_args()
    build(args.source, args.output, args.data_output, args.debug_dir, args.collision_output)


if __name__ == "__main__":
    main()
