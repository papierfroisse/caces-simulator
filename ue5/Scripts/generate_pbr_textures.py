"""
Generates studio-grade seamless PBR texture sets (Albedo _D, Tangent Normal _N, Roughness _R)
for the UE 5.9 3PL Warehouse using pure NumPy + stdlib PNG writer (zero external packages).
Outputs 1024x1024 PNGs (ideal VRAM footprint for 6GB GPUs with world-aligned tiling) to ue5/RawTextures/.
"""

import os
import struct
import zlib
import numpy as np

OUT_DIR = r"e:\Dev\Projects\active\caces-simulator\ue5\RawTextures"
SIZE = 1024


def save_png(path: str, arr_u8: np.ndarray):
    """Write an HxWx3 RGB or HxW grayscale uint8 array as a valid PNG."""
    if arr_u8.ndim == 2:
        arr_u8 = np.stack([arr_u8, arr_u8, arr_u8], axis=-1)
    h, w, _ = arr_u8.shape
    raw = b"".join(b"\x00" + arr_u8[y].tobytes() for y in range(h))

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", crc)

    ihdr = struct.pack("!IIBBBBB", w, h, 8, 2, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, level=6))
        + chunk(b"IEND", b"")
    )
    with open(path, "wb") as f:
        f.write(png)


def tileable_fbm(size: int, octaves=(4, 8, 16, 32, 64, 128), weights=(0.35, 0.25, 0.18, 0.11, 0.07, 0.04), seed=42):
    """Fast seamless periodic value-noise fBm via bilinear upsampling."""
    rng = np.random.default_rng(seed)
    out = np.zeros((size, size), dtype=np.float32)
    coords = np.linspace(0, 1, size, endpoint=False, dtype=np.float32)
    for freq, w in zip(octaves, weights):
        grid = rng.random((freq, freq), dtype=np.float32)
        u = coords * freq
        i0 = np.floor(u).astype(np.int32) % freq
        i1 = (i0 + 1) % freq
        f = u - np.floor(u)
        f = f * f * (3.0 - 2.0 * f)  # smoothstep
        # 2D bilinear wrap
        g00 = grid[np.ix_(i0, i0)]
        g10 = grid[np.ix_(i1, i0)]
        g01 = grid[np.ix_(i0, i1)]
        g11 = grid[np.ix_(i1, i1)]
        fx = f[None, :]
        fy = f[:, None]
        interp = (g00 * (1 - fy) + g10 * fy) * (1 - fx) + (g01 * (1 - fy) + g11 * fy) * fx
        out += interp * w
    out = (out - out.min()) / (out.max() - out.min() + 1e-6)
    return out


def height_to_normal(height: np.ndarray, strength: float = 2.0) -> np.ndarray:
    """Convert seamless heightmap [0..1] to Unreal DirectX tangent-space normal map uint8 RGB."""
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    nx = -dx
    ny = dy  # DirectX green-down convention for UE5
    nz = np.ones_like(height)
    length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    r = np.clip((nx / length) * 0.5 + 0.5, 0, 1)
    g = np.clip((ny / length) * 0.5 + 0.5, 0, 1)
    b = np.clip((nz / length) * 0.5 + 0.5, 0, 1)
    return (np.stack([r, g, b], axis=-1) * 255.0).astype(np.uint8)


def gen_concrete():
    """Polished industrial warehouse concrete with expansion joints, aggregate grain, and subtle forklift tire scuffs."""
    base = tileable_fbm(SIZE, seed=101)
    fine = tileable_fbm(SIZE, octaves=(32, 64, 128, 256), weights=(0.35, 0.30, 0.20, 0.15), seed=102)
    wear = tileable_fbm(SIZE, octaves=(2, 4, 8), weights=(0.5, 0.3, 0.2), seed=103)

    # Expansion joint grid (2x2 slabs per tile)
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    joint_x = np.minimum(xx % (SIZE // 2), (SIZE // 2) - (xx % (SIZE // 2)))
    joint_y = np.minimum(yy % (SIZE // 2), (SIZE // 2) - (yy % (SIZE // 2)))
    joint = np.clip(1.0 - np.minimum(joint_x, joint_y) / 4.0, 0.0, 1.0)

    # Subtle curved rubber tire marks
    tire = np.zeros((SIZE, SIZE), dtype=np.float32)
    for offset, amp, freq in ((210, 35, 1), (740, 28, 2)):
        curve = (offset + amp * np.sin(2.0 * np.pi * freq * yy / SIZE)) % SIZE
        dist = np.abs(xx - curve)
        dist = np.minimum(dist, SIZE - dist)
        tire += np.exp(-(dist ** 2) / (2.0 * 11.0 ** 2)) * (0.25 + 0.5 * base)
    tire = np.clip(tire * 0.22, 0.0, 0.30)

    # Albedo: neutral warm-cool concrete grey
    lum = 0.44 + 0.14 * (base - 0.5) + 0.06 * (fine - 0.5) - 0.18 * joint - 0.14 * tire
    r = np.clip(lum * 1.01, 0.05, 0.92)
    g = np.clip(lum * 1.00, 0.05, 0.92)
    b = np.clip(lum * 0.98, 0.05, 0.92)
    albedo = (np.stack([r, g, b], axis=-1) * 255.0).astype(np.uint8)

    # Roughness: polished concrete 0.34..0.62, rougher in joints & dust patches
    rough = np.clip(0.42 + 0.18 * (wear - 0.5) + 0.10 * (fine - 0.5) + 0.32 * joint + 0.12 * tire, 0.28, 0.88)
    rough_u8 = (rough * 255.0).astype(np.uint8)

    # Height -> Normal
    height = 0.5 + 0.12 * base + 0.08 * fine - 0.45 * joint
    normal = height_to_normal(height, strength=3.2)

    save_png(os.path.join(OUT_DIR, "T_Concrete_D.png"), albedo)
    save_png(os.path.join(OUT_DIR, "T_Concrete_R.png"), rough_u8)
    save_png(os.path.join(OUT_DIR, "T_Concrete_N.png"), normal)


def gen_cardboard():
    """Realistic 3PL shipping cardboard with kraft fibers, packing tape seam, and white SSCC barcode label."""
    fibers = tileable_fbm(SIZE, octaves=(8, 16, 64, 128), weights=(0.25, 0.25, 0.25, 0.25), seed=201)
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    # Subtle corrugated flutes
    flutes = 0.5 + 0.5 * np.sin(2.0 * np.pi * yy / 10.0)

    r = 0.52 + 0.10 * (fibers - 0.5) + 0.015 * flutes
    g = 0.38 + 0.08 * (fibers - 0.5) + 0.012 * flutes
    b = 0.22 + 0.06 * (fibers - 0.5) + 0.008 * flutes

    # Horizontal packing tape across middle
    tape_mask = (np.abs(yy - SIZE // 2) < 34).astype(np.float32)
    r = r * (1 - 0.18 * tape_mask) + 0.58 * 0.18 * tape_mask
    g = g * (1 - 0.18 * tape_mask) + 0.44 * 0.18 * tape_mask
    b = b * (1 - 0.18 * tape_mask) + 0.28 * 0.18 * tape_mask

    # White SSCC shipping label with barcode bars in top-right quadrant
    lbl_mask = ((xx > 640) & (xx < 920) & (yy > 140) & (yy < 360)).astype(np.float32)
    r = r * (1 - lbl_mask) + 0.90 * lbl_mask
    g = g * (1 - lbl_mask) + 0.90 * lbl_mask
    b = b * (1 - lbl_mask) + 0.88 * lbl_mask

    # Barcode stripes inside label
    rng = np.random.default_rng(202)
    bars = (rng.random(SIZE) > 0.48).astype(np.float32)
    bar_mask = ((xx > 665) & (xx < 895) & (yy > 235) & (yy < 335)) * bars[None, :]
    r = r * (1 - bar_mask) + 0.08 * bar_mask
    g = g * (1 - bar_mask) + 0.08 * bar_mask
    b = b * (1 - bar_mask) + 0.08 * bar_mask

    # Box seam lines at tile edges
    edge = ((xx < 6) | (xx > SIZE - 6) | (yy < 6) | (yy > SIZE - 6)).astype(np.float32)
    r *= (1 - 0.35 * edge)
    g *= (1 - 0.35 * edge)
    b *= (1 - 0.35 * edge)

    albedo = (np.stack([np.clip(r, 0, 1), np.clip(g, 0, 1), np.clip(b, 0, 1)], axis=-1) * 255.0).astype(np.uint8)
    rough = np.clip(0.86 + 0.08 * (fibers - 0.5) - 0.45 * tape_mask - 0.15 * lbl_mask, 0.28, 0.96)
    height = 0.5 + 0.12 * fibers + 0.05 * flutes + 0.08 * tape_mask - 0.30 * edge
    normal = height_to_normal(height, strength=2.6)

    save_png(os.path.join(OUT_DIR, "T_Cardboard_D.png"), albedo)
    save_png(os.path.join(OUT_DIR, "T_Cardboard_R.png"), (rough * 255.0).astype(np.uint8))
    save_png(os.path.join(OUT_DIR, "T_Cardboard_N.png"), normal)


def gen_wood_pallet():
    """Raw EUR/EPAL pallet timber planks with wood grain, knots, and plank gaps."""
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    grain_noise = tileable_fbm(SIZE, octaves=(4, 16, 64), weights=(0.5, 0.3, 0.2), seed=301)
    grain = 0.5 + 0.5 * np.sin(2.0 * np.pi * (yy * 18.0 / SIZE + 1.8 * grain_noise))

    # 5 horizontal planks per tile
    plank_h = SIZE // 5
    plank_id = (yy // plank_h).astype(np.int32)
    plank_var = np.array([0.94, 1.03, 0.90, 1.05, 0.97], dtype=np.float32)[plank_id % 5]
    gap = ((yy % plank_h) < 7).astype(np.float32)

    lum = (0.48 + 0.14 * grain + 0.08 * (grain_noise - 0.5)) * plank_var * (1.0 - 0.65 * gap)
    r = np.clip(lum * 1.15, 0.05, 0.95)
    g = np.clip(lum * 0.85, 0.04, 0.90)
    b = np.clip(lum * 0.50, 0.03, 0.80)
    albedo = (np.stack([r, g, b], axis=-1) * 255.0).astype(np.uint8)

    rough = np.clip(0.84 + 0.10 * (grain_noise - 0.5) + 0.10 * gap, 0.65, 0.98)
    height = 0.5 + 0.14 * grain + 0.08 * grain_noise - 0.55 * gap
    normal = height_to_normal(height, strength=3.4)

    save_png(os.path.join(OUT_DIR, "T_WoodPallet_D.png"), albedo)
    save_png(os.path.join(OUT_DIR, "T_WoodPallet_R.png"), (rough * 255.0).astype(np.uint8))
    save_png(os.path.join(OUT_DIR, "T_WoodPallet_N.png"), normal)


def gen_wall_cladding():
    """Corrugated industrial insulated sandwich wall panels."""
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    noise = tileable_fbm(SIZE, octaves=(8, 32, 64), weights=(0.4, 0.35, 0.25), seed=401)
    # Trapezoidal vertical ribs (16 ribs per tile)
    phase = (xx * 16.0 / SIZE) % 1.0
    rib = np.clip(np.minimum(phase * 4.0, (1.0 - phase) * 4.0), 0.0, 1.0)
    # Horizontal panel seam
    seam = (np.abs(yy - SIZE // 2) < 4).astype(np.float32)

    lum = 0.56 + 0.05 * (rib - 0.5) + 0.04 * (noise - 0.5) - 0.25 * seam
    albedo = (np.stack([lum * 0.98, lum * 1.00, lum * 1.03], axis=-1).clip(0, 1) * 255.0).astype(np.uint8)
    rough = np.clip(0.62 + 0.12 * (noise - 0.5) + 0.20 * seam, 0.40, 0.90)
    height = 0.5 + 0.32 * rib - 0.40 * seam + 0.04 * noise
    normal = height_to_normal(height, strength=3.5)

    save_png(os.path.join(OUT_DIR, "T_WallCladding_D.png"), albedo)
    save_png(os.path.join(OUT_DIR, "T_WallCladding_R.png"), (rough * 255.0).astype(np.uint8))
    save_png(os.path.join(OUT_DIR, "T_WallCladding_N.png"), normal)


def gen_rack_metal():
    """Powder-coated steel grain + subtle forklift scuff marks (neutral white albedo to be tinted in UE5)."""
    grain = tileable_fbm(SIZE, octaves=(16, 64, 128, 256), weights=(0.25, 0.25, 0.25, 0.25), seed=501)
    scuff = tileable_fbm(SIZE, octaves=(4, 8, 32), weights=(0.4, 0.35, 0.25), seed=502)
    scuff_mask = np.clip((scuff - 0.68) * 5.0, 0.0, 1.0)

    lum = np.clip(0.92 + 0.06 * (grain - 0.5) - 0.14 * scuff_mask, 0.5, 1.0)
    albedo = (np.stack([lum, lum, lum], axis=-1) * 255.0).astype(np.uint8)
    rough = np.clip(0.38 + 0.14 * (grain - 0.5) + 0.28 * scuff_mask, 0.22, 0.78)
    height = 0.5 + 0.10 * grain - 0.12 * scuff_mask
    normal = height_to_normal(height, strength=1.8)

    save_png(os.path.join(OUT_DIR, "T_RackMetal_D.png"), albedo)
    save_png(os.path.join(OUT_DIR, "T_RackMetal_R.png"), (rough * 255.0).astype(np.uint8))
    save_png(os.path.join(OUT_DIR, "T_RackMetal_N.png"), normal)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    gen_concrete()
    gen_cardboard()
    gen_wood_pallet()
    gen_wall_cladding()
    gen_rack_metal()
    print(f"Generated 15 seamless 1K PBR textures in {OUT_DIR}")


if __name__ == "__main__":
    main()
