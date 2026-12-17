"""
Studio Blender 5.3 generator for CACES / Warehouse Simulator vehicles.
Builds high-detail, beveled, smooth-shaded PBR GLB models (generic orange/anthracite livery,
zero real brand names) matching VDI 2198 dimensions:
  - public/models/cat1a.glb : Low-level horizontal order picker (Cat. 1A)
  - public/models/cat5.glb  : Electric reach truck with sideways cab & triplex mast (Cat. 5)
  - public/models/cat3.glb  : 2.5 t electric counterbalance forklift (Cat. 3)

Blender uses Z-up, Y-forward -> glTF exporter automatically converts to Three.js Y-up, +Z-forward
when we model with +Y = front, +Z = up, +X = right (or -X = left).
"""

import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "public", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.0, coat=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_materials():
    return {
        "orange": make_mat("IndustrialOrange", (0.86, 0.24, 0.03), roughness=0.28, metallic=0.08, coat=0.85),
        "anthracite": make_mat("AnthraciteBody", (0.09, 0.10, 0.115), roughness=0.45, metallic=0.18, coat=0.25),
        "rubber": make_mat("HeavyRubber", (0.035, 0.037, 0.04), roughness=0.88, metallic=0.0),
        "cushion": make_mat("SeatCushion", (0.06, 0.065, 0.072), roughness=0.78, metallic=0.0),
        "steel": make_mat("BrushedSteel", (0.48, 0.50, 0.53), roughness=0.32, metallic=0.92),
        "dark_steel": make_mat("DarkMastSteel", (0.12, 0.13, 0.145), roughness=0.38, metallic=0.82),
        "chrome": make_mat("ChromeRod", (0.88, 0.90, 0.92), roughness=0.08, metallic=1.0),
        "poly": make_mat("PolyRoller", (0.82, 0.36, 0.04), roughness=0.42, metallic=0.05, coat=0.3),
        "led_white": make_mat("LedWhite", (1.0, 0.98, 0.94), roughness=0.1, emission=(1.0, 0.97, 0.9), emission_strength=6.0),
        "beacon": make_mat("AmberBeacon", (1.0, 0.45, 0.0), roughness=0.15, coat=0.9, emission=(1.0, 0.42, 0.0), emission_strength=3.5),
        "screen": make_mat("WmsScreen", (0.12, 0.45, 0.78), roughness=0.12, coat=0.8, emission=(0.18, 0.55, 0.95), emission_strength=2.2),
        "red_led": make_mat("RedLed", (0.9, 0.04, 0.02), roughness=0.15, emission=(1.0, 0.06, 0.02), emission_strength=5.0),
    }


def smooth_bevel(obj, width=0.015, segments=3):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    mod.harden_normals = False
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.016, segments=3):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    obj.data.materials.append(mat)
    if bevel > 0:
        smooth_bevel(obj, bevel, segments)
    return obj


def add_cyl(name, radius, depth, loc, mat, rot=(0, 0, 0), verts=28, bevel=0.006):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    if bevel > 0:
        smooth_bevel(obj, bevel, 2)
    else:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return obj


def add_tapered_hood(name, width, length, height, loc, mat, top_scale_x=0.86, top_scale_y=0.78, bevel=0.045):
    """Creates a sculpted, smoothly beveled industrial vehicle hood."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= width
        v.co.y *= length
        v.co.z *= height
        if v.co.z > 0:
            v.co.x *= top_scale_x
            v.co.y = v.co.y * top_scale_y - length * (1.0 - top_scale_y) * 0.35
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.data.materials.append(mat)
    smooth_bevel(obj, bevel, 4)
    return obj


def add_wheel(name, radius, width, loc, mats, with_tread=True):
    """Detailed industrial wheel with rim, hubcap, lug bolts, and chamfered rubber tyre."""
    rot = (0, math.pi / 2, 0)
    add_cyl(f"{name}_tyre", radius, width, loc, mats["rubber"], rot=rot, verts=32, bevel=radius * 0.08)
    add_cyl(f"{name}_rim", radius * 0.56, width * 1.03, loc, mats["anthracite"], rot=rot, verts=24, bevel=0.006)
    add_cyl(f"{name}_hub", radius * 0.22, width * 1.08, loc, mats["steel"], rot=rot, verts=16, bevel=0.004)
    if with_tread:
        for i in range(6):
            ang = i * (math.pi / 3)
            by = loc[1] + math.cos(ang) * radius * 0.36
            bz = loc[2] + math.sin(ang) * radius * 0.36
            add_cyl(f"{name}_lug_{i}", 0.014, width * 1.07, (loc[0], by, bz), mats["chrome"], rot=rot, verts=8, bevel=0)


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
    )
    size_kb = os.path.getsize(path) / 1024
    print(f"Exported {path} ({size_kb:.1f} KB)")


# ---------------------------------------------------------------------------
# 1. CAT. 1A — LOW-LEVEL HORIZONTAL ORDER PICKER (VDI 2198: OSE250 / ECE 225)
# Blender coords: +Y forward, +Z up, +X right
# ---------------------------------------------------------------------------
def build_cat1a():
    reset_scene()
    m = create_materials()

    # Sculpted lower anthracite skirt + wrap-around rubber bumper
    add_tapered_hood("skirt_front", 0.76, 0.72, 0.24, (0, 0.80, 0.16), m["anthracite"], 0.98, 0.96, bevel=0.03)
    add_tapered_hood("bumper_front", 0.80, 0.20, 0.13, (0, 1.12, 0.12), m["rubber"], 0.96, 0.92, bevel=0.035)

    # Sculpted orange front drive hood with recessed LED DRL strip
    add_tapered_hood("hood_orange", 0.76, 0.64, 0.56, (0, 0.78, 0.56), m["orange"], 0.88, 0.80, bevel=0.055)
    add_box("led_bezel", (0.58, 0.08, 0.08), (0, 1.05, 0.70), m["anthracite"], bevel=0.015)
    add_box("led_drl", (0.52, 0.04, 0.036), (0, 1.08, 0.71), m["led_white"], bevel=0.008)

    # Side cooling vent panels
    for s in (-1, 1):
        add_box(f"vent_{s}", (0.04, 0.26, 0.44), (s * 0.37, 0.58, 0.48), m["anthracite"], bevel=0.012)

    # Walk-through low-step standing platform (h7 = 135 mm)
    add_box("platform_base", (0.74, 0.68, 0.10), (0, 0.16, 0.09), m["anthracite"], bevel=0.014)
    add_box("platform_mat", (0.64, 0.56, 0.03), (0, 0.16, 0.145), m["rubber"], bevel=0.008)

    # Steering console + butterfly multifunction wheel
    add_box("console_base", (0.48, 0.26, 0.14), (0, 0.56, 0.86), m["anthracite"], bevel=0.025)
    add_cyl("steer_col", 0.055, 0.32, (0, 0.48, 1.00), m["anthracite"], rot=(math.radians(35), 0, 0), bevel=0.008)
    add_box("wheel_hub", (0.14, 0.12, 0.06), (0, 0.39, 1.12), m["anthracite"], rot=(math.radians(28), 0, 0), bevel=0.018)
    for s in (-1, 1):
        add_cyl(f"wheel_grip_{s}", 0.024, 0.18, (s * 0.15, 0.39, 1.13), m["rubber"], rot=(math.radians(25), math.radians(s * 18), 0), bevel=0.008)
        add_box(f"wheel_spoke_{s}", (0.11, 0.04, 0.032), (s * 0.09, 0.39, 1.12), m["anthracite"], rot=(math.radians(25), 0, 0), bevel=0.008)

    # Articulated RAM arm + backlit WMS Zebra terminal
    add_cyl("arm_1", 0.016, 0.20, (-0.22, 0.62, 0.98), m["anthracite"], rot=(0, math.radians(-22), 0), bevel=0.004)
    add_box("tablet_case", (0.18, 0.035, 0.23), (-0.25, 0.58, 1.14), m["anthracite"], rot=(math.radians(-18), 0, math.radians(15)), bevel=0.012)
    add_box("tablet_screen", (0.15, 0.015, 0.19), (-0.25, 0.565, 1.14), m["screen"], rot=(math.radians(-18), 0, math.radians(15)), bevel=0.003)

    # Contoured padded backrest + side hip bolsters + load guard grille
    add_box("back_wall", (0.76, 0.18, 0.88), (0, -0.20, 0.50), m["anthracite"], bevel=0.028)
    add_box("lumbar_pad", (0.48, 0.11, 0.54), (0, -0.08, 0.86), m["cushion"], rot=(math.radians(-6), 0, 0), bevel=0.04)
    for s in (-1, 1):
        add_box(f"bolster_{s}", (0.12, 0.22, 0.44), (s * 0.32, -0.02, 0.72), m["cushion"], bevel=0.035)
        add_cyl(f"guard_post_{s}", 0.018, 0.65, (s * 0.34, -0.22, 1.16), m["dark_steel"], bevel=0.004)
    add_cyl("guard_top", 0.018, 0.70, (0, -0.22, 1.48), m["dark_steel"], rot=(0, math.pi / 2, 0), bevel=0.004)
    for x in (-0.20, -0.07, 0.07, 0.20):
        add_cyl(f"guard_bar_{x}", 0.011, 0.58, (x, -0.22, 1.18), m["dark_steel"], bevel=0.002)

    # Front black tubular safety guard bar (matching real standing cab)
    add_cyl("front_guard_bar", 0.016, 0.70, (0, 0.78, 1.14), m["anthracite"], rot=(0, math.pi / 2, 0), bevel=0.004)
    for s in (-1, 1):
        add_cyl(f"front_guard_leg_{s}", 0.014, 0.32, (s * 0.34, 0.78, 0.98), m["anthracite"], bevel=0.003)

    # Rear tapered steel forks + tandem orange polyurethane load rollers tucked underneath
    for s in (-1, 1):
        fx = s * 0.21
        add_box(f"fork_{s}", (0.15, 1.24, 0.055), (fx, -0.86, 0.068), m["steel"], bevel=0.008)
        for ry in (-1.34, -1.20):
            add_cyl(f"roller_{s}_{ry}", 0.042, 0.085, (fx, ry, 0.042), m["poly"], rot=(0, math.pi / 2, 0), verts=20, bevel=0.006)

    # Recessed central front drive wheel
    add_wheel("drive_wheel", 0.115, 0.08, (0, 0.85, 0.115), m, with_tread=False)

    # Rear red vertical LED tail light + front-left beacon
    add_box("tail_led", (0.045, 0.025, 0.32), (0, -0.29, 0.66), m["red_led"], bevel=0.006)
    add_cyl("beacon_pole", 0.012, 0.38, (-0.31, 0.88, 1.06), m["dark_steel"], bevel=0.002)
    add_cyl("beacon_dome", 0.044, 0.09, (-0.31, 0.88, 1.29), m["beacon"], verts=20, bevel=0.014)

    export_glb("cat1a.glb")


# ---------------------------------------------------------------------------
# 2. CAT. 5 — ELECTRIC REACH TRUCK (VDI 2198: BT Reflex RRE160 / ETV 216i)
# ---------------------------------------------------------------------------
def build_cat5():
    reset_scene()
    m = create_materials()

    # Sculpted rear orange counterweight & battery chassis
    add_tapered_hood("chassis_rear", 1.24, 1.02, 0.86, (0, -0.50, 0.56), m["orange"], 0.94, 0.88, bevel=0.05)
    add_box("chassis_skirt", (1.26, 1.06, 0.18), (0, -0.50, 0.14), m["anthracite"], bevel=0.03)
    add_box("cab_floor", (0.76, 0.78, 0.06), (-0.16, -0.34, 0.30), m["rubber"], bevel=0.01)

    # Sideways operator suspension seat (facing -X / left) + armrest console
    add_box("seat_pedestal", (0.36, 0.42, 0.36), (0.16, -0.44, 0.54), m["anthracite"], bevel=0.025)
    add_box("seat_base", (0.44, 0.46, 0.11), (0.14, -0.44, 0.78), m["cushion"], bevel=0.04)
    add_box("seat_back", (0.11, 0.44, 0.58), (0.34, -0.44, 1.10), m["cushion"], rot=(0, math.radians(10), 0), bevel=0.04)
    add_box("armrest_pod", (0.32, 0.18, 0.09), (0.12, -0.14, 0.98), m["anthracite"], bevel=0.025)
    add_box("side_console", (0.34, 0.66, 0.58), (0.40, -0.22, 0.90), m["orange"], bevel=0.04)

    # Mini 360° steering wheel + height-preselector colour display
    add_cyl("mini_wheel", 0.095, 0.022, (-0.14, -0.66, 1.06), m["rubber"], rot=(math.radians(25), math.radians(-20), 0), bevel=0.008)
    add_box("display_housing", (0.20, 0.04, 0.14), (0.20, -0.02, 1.36), m["anthracite"], rot=(math.radians(-18), 0, math.radians(-20)), bevel=0.01)
    add_box("display_screen", (0.17, 0.015, 0.11), (0.20, -0.04, 1.36), m["screen"], rot=(math.radians(-18), 0, math.radians(-20)), bevel=0.002)

    # High-visibility 3-pillar overhead guard cage + slanted roof slats + LED worklights + beacon
    add_box("pillar_rl", (0.075, 0.09, 1.54), (-0.54, -0.92, 1.46), m["anthracite"], rot=(0, math.radians(3), 0), bevel=0.015)
    add_box("pillar_rr", (0.075, 0.09, 1.54), (0.54, -0.92, 1.46), m["anthracite"], rot=(0, math.radians(-3), 0), bevel=0.015)
    add_box("pillar_fr", (0.075, 0.09, 1.54), (0.54, 0.02, 1.46), m["anthracite"], rot=(math.radians(-5), math.radians(-3), 0), bevel=0.015)
    add_box("roof_rear", (1.14, 0.08, 0.065), (0, -0.92, 2.22), m["anthracite"], bevel=0.014)
    add_box("roof_front", (1.14, 0.08, 0.065), (0, 0.04, 2.22), m["anthracite"], bevel=0.014)
    for s in (-1, 1):
        add_box(f"roof_side_{s}", (0.07, 1.04, 0.065), (s * 0.53, -0.44, 2.22), m["anthracite"], bevel=0.014)
        add_box(f"worklight_{s}", (0.11, 0.05, 0.06), (s * 0.36, 0.08, 2.16), m["led_white"], bevel=0.008)
    for y in (-0.76, -0.60, -0.44, -0.28, -0.12):
        add_box(f"roof_slat_{y}", (1.02, 0.025, 0.05), (0, y, 2.22), m["anthracite"], rot=(math.radians(14), 0, 0), bevel=0.005)
    add_cyl("beacon_5", 0.048, 0.10, (0.44, -0.88, 2.31), m["beacon"], verts=20, bevel=0.015)

    # Forward straddle support arms (longerons) + tandem orange polyurethane load wheels
    for s in (-1, 1):
        ax = s * 0.53
        add_box(f"straddle_{s}", (0.16, 1.42, 0.22), (ax, 0.44, 0.17), m["anthracite"], bevel=0.024)
        add_box(f"straddle_cap_{s}", (0.17, 0.28, 0.24), (ax, 1.14, 0.18), m["anthracite"], bevel=0.03)
        for ry in (1.02, 1.18):
            add_cyl(f"load_wheel_{s}_{ry}", 0.12, 0.09, (ax, ry, 0.12), m["poly"], rot=(0, math.pi / 2, 0), verts=24, bevel=0.01)

    # Recessed rear drive wheel
    add_wheel("rear_drive", 0.17, 0.13, (0.24, -0.80, 0.17), m, with_tread=False)

    # 3-stage triplex mast + hydraulic cylinders + carriage + load backrest + tapered steel forks
    mz = 0.26
    for s in (-1, 1):
        add_box(f"mast_outer_{s}", (0.085, 0.14, 2.68), (s * 0.36, mz, 1.44), m["dark_steel"], bevel=0.01)
        add_box(f"mast_mid_{s}", (0.068, 0.11, 2.58), (s * 0.28, mz + 0.02, 1.46), m["steel"], bevel=0.008)
        add_cyl(f"lift_cyl_{s}", 0.035, 2.25, (s * 0.24, mz - 0.05, 1.28), m["dark_steel"], bevel=0.004)
        add_cyl(f"lift_rod_{s}", 0.022, 2.38, (s * 0.24, mz - 0.05, 1.38), m["chrome"], bevel=0.002)
    add_box("mast_top_tie", (0.76, 0.12, 0.09), (0, mz, 2.74), m["dark_steel"], bevel=0.01)
    add_box("carriage_top", (0.88, 0.06, 0.09), (0, mz + 0.12, 0.50), m["dark_steel"], bevel=0.008)
    add_box("carriage_bot", (0.88, 0.06, 0.09), (0, mz + 0.12, 0.16), m["dark_steel"], bevel=0.008)
    for s in (-1, 1):
        add_box(f"backrest_post_{s}", (0.04, 0.04, 0.88), (s * 0.42, mz + 0.12, 0.62), m["dark_steel"], bevel=0.006)
        add_box(f"fork_shank_{s}", (0.10, 0.045, 0.44), (s * 0.20, mz + 0.16, 0.28), m["steel"], bevel=0.006)
        add_box(f"fork_blade_{s}", (0.10, 1.15, 0.042), (s * 0.20, mz + 0.74, 0.055), m["steel"], bevel=0.006)
    for z in (0.70, 0.86, 1.02):
        add_box(f"backrest_bar_{z}", (0.86, 0.03, 0.035), (0, mz + 0.12, z), m["dark_steel"], bevel=0.004)

    export_glb("cat5.glb")


# ---------------------------------------------------------------------------
# 3. CAT. 3 — 2.5T ELECTRIC COUNTERBALANCE FORKLIFT (VDI 2198: Traigo 80)
# ---------------------------------------------------------------------------
def build_cat3():
    reset_scene()
    m = create_materials()

    # Sculpted curved counterweight + main chassis
    add_tapered_hood("counterweight", 1.16, 0.86, 0.86, (0, -0.96, 0.60), m["orange"], 0.90, 0.82, bevel=0.08)
    add_tapered_hood("chassis_mid", 1.14, 1.24, 0.56, (0, 0.04, 0.48), m["anthracite"], 0.96, 0.94, bevel=0.04)
    for s in (-1, 1):
        add_box(f"side_panel_{s}", (0.12, 0.96, 0.42), (s * 0.54, -0.18, 0.66), m["orange"], bevel=0.035)
        add_box(f"fender_{s}", (0.28, 0.56, 0.08), (s * 0.48, 0.86, 0.64), m["orange"], bevel=0.022)

    # Ergonomic suspension seat + steering column + hydraulic levers
    add_box("seat_c3_base", (0.48, 0.46, 0.12), (0, -0.22, 1.02), m["cushion"], bevel=0.045)
    add_box("seat_c3_back", (0.46, 0.12, 0.56), (0, -0.44, 1.32), m["cushion"], rot=(math.radians(-10), 0, 0), bevel=0.045)
    add_cyl("steer_col_3", 0.055, 0.52, (0, 0.54, 1.06), m["anthracite"], rot=(math.radians(-28), 0, 0), bevel=0.008)
    add_cyl("steer_wheel_3", 0.16, 0.03, (0, 0.40, 1.28), m["rubber"], rot=(math.radians(-28), 0, 0), bevel=0.01)
    for i, x in enumerate((0.26, 0.31, 0.36)):
        add_cyl(f"lever_{i}", 0.01, 0.20, (x, 0.24, 1.12), m["dark_steel"], rot=(math.radians(15), 0, 0), bevel=0.002)

    # Overhead guard cage (4 slanted pillars + roof slats + LED headlights + amber beacon)
    for s in (-1, 1):
        add_box(f"c3_pillar_f_{s}", (0.068, 0.075, 1.38), (s * 0.48, 0.52, 1.54), m["anthracite"], rot=(math.radians(-14), 0, 0), bevel=0.014)
        add_box(f"c3_pillar_r_{s}", (0.068, 0.075, 1.26), (s * 0.48, -0.82, 1.60), m["anthracite"], rot=(math.radians(6), 0, 0), bevel=0.014)
        add_box(f"c3_roof_side_{s}", (0.065, 1.34, 0.06), (s * 0.48, -0.18, 2.20), m["anthracite"], bevel=0.012)
        add_box(f"c3_headlight_{s}", (0.12, 0.06, 0.07), (s * 0.42, 0.44, 1.98), m["led_white"], bevel=0.01)
    for y in (-0.72, -0.52, -0.32, -0.12, 0.08, 0.28):
        add_box(f"c3_slat_{y}", (0.94, 0.03, 0.05), (0, y, 2.20), m["anthracite"], bevel=0.006)
    add_cyl("beacon_3", 0.05, 0.11, (0, -0.78, 2.29), m["beacon"], verts=20, bevel=0.016)

    # Solid rubber tyres on industrial steel rims (front Ø 584 mm, rear Ø 458 mm)
    for s in (-1, 1):
        add_wheel(f"front_w_{s}", 0.292, 0.24, (s * 0.48, 0.875, 0.292), m, with_tread=True)
        add_wheel(f"rear_w_{s}", 0.229, 0.18, (s * 0.48, -0.875, 0.229), m, with_tread=True)

    # Hydraulic duplex mast + tilt cylinders + carriage + load backrest + forks
    my = 1.12
    for s in (-1, 1):
        add_box(f"c3_mast_o_{s}", (0.095, 0.16, 2.18), (s * 0.36, my, 1.24), m["dark_steel"], bevel=0.012)
        add_box(f"c3_mast_i_{s}", (0.075, 0.12, 2.12), (s * 0.27, my + 0.02, 1.26), m["steel"], bevel=0.008)
        add_cyl(f"c3_cyl_{s}", 0.038, 1.85, (s * 0.22, my - 0.05, 1.14), m["dark_steel"], bevel=0.004)
        add_cyl(f"c3_rod_{s}", 0.024, 1.96, (s * 0.22, my - 0.05, 1.22), m["chrome"], bevel=0.002)
        add_cyl(f"c3_tilt_{s}", 0.032, 0.48, (s * 0.36, my - 0.28, 0.54), m["chrome"], rot=(math.pi / 2, 0, 0), bevel=0.003)
    add_box("c3_carriage_t", (1.04, 0.06, 0.10), (0, my + 0.14, 0.52), m["dark_steel"], bevel=0.008)
    add_box("c3_carriage_b", (1.04, 0.06, 0.10), (0, my + 0.14, 0.18), m["dark_steel"], bevel=0.008)
    for s in (-1, 1):
        add_box(f"c3_back_p_{s}", (0.045, 0.045, 0.94), (s * 0.48, my + 0.14, 0.66), m["dark_steel"], bevel=0.006)
        add_box(f"c3_shank_{s}", (0.10, 0.045, 0.46), (s * 0.20, my + 0.19, 0.30), m["steel"], bevel=0.006)
        add_box(f"c3_blade_{s}", (0.10, 1.20, 0.042), (s * 0.20, my + 0.78, 0.06), m["steel"], bevel=0.006)
    for z in (0.72, 0.88, 1.06):
        add_box(f"c3_back_b_{z}", (0.98, 0.03, 0.035), (0, my + 0.14, z), m["dark_steel"], bevel=0.004)

    export_glb("cat3.glb")


if __name__ == "__main__":
    build_cat1a()
    build_cat5()
    build_cat3()
    print("All 3 studio GLB vehicles exported successfully!")
