"""
Studio Blender 5.3 production script — Cat. 1A Low-Level Horizontal Order Picker.
Follows docs/DOSSIER-CHARIOTS-BLENDER.md and docs/reference/blueprints/cat1a-turnaround.jpg.

Exports:
  - public/models/cat1a_rigged.glb  (native +Z forward, Y-up, origin at floor y=0)
  - scripts/blender/cat1a.blend     (editable Blender 5.3 source file)

Named node hierarchy preserved for Three.js animation:
  - Cat1A_Chassis        (sculpted hood, LED DRLs, bumper, platform, backrest, wire-mesh guard, WMS tablet)
  - Cat1A_SteeringPivot  (rotated in Three.js by steerAngle)
  - Cat1A_Forks          (tapered steel forks + tandem orange polyurethane load rollers)
  - Cat1A_Beacon         (flashing amber LED strobe dome)
"""

import math
import os
import bpy
import bmesh

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "..", "public", "models", "cat1a_rigged.glb"))
OUT_BLEND = os.path.join(SCRIPT_DIR, "cat1a.blend")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.45, metallic=0.0, coat=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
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
        "orange": make_mat("IndustrialOrange", (0.86, 0.23, 0.025), roughness=0.25, metallic=0.06, coat=0.88),
        "anthracite": make_mat("AnthraciteBody", (0.085, 0.095, 0.11), roughness=0.42, metallic=0.18, coat=0.25),
        "rubber": make_mat("HeavyRubber", (0.032, 0.034, 0.038), roughness=0.88, metallic=0.0),
        "cushion": make_mat("SeatCushion", (0.055, 0.06, 0.068), roughness=0.78, metallic=0.0),
        "steel": make_mat("BrushedSteel", (0.50, 0.52, 0.55), roughness=0.30, metallic=0.92),
        "dark_steel": make_mat("DarkMastSteel", (0.11, 0.12, 0.135), roughness=0.36, metallic=0.82),
        "poly": make_mat("PolyRoller", (0.86, 0.36, 0.03), roughness=0.38, metallic=0.05, coat=0.35),
        "led_white": make_mat("LedWhite", (1.0, 0.99, 0.96), roughness=0.08, emission=(1.0, 0.98, 0.94), emission_strength=7.0),
        "beacon": make_mat("AmberBeacon", (1.0, 0.45, 0.0), roughness=0.12, coat=0.9, emission=(1.0, 0.42, 0.0), emission_strength=3.5),
        "screen": make_mat("WmsScreen", (0.12, 0.48, 0.84), roughness=0.10, coat=0.85, emission=(0.16, 0.56, 0.96), emission_strength=2.2),
        "red_led": make_mat("RedLed", (0.95, 0.04, 0.02), roughness=0.12, emission=(1.0, 0.06, 0.02), emission_strength=5.5),
        "estop": make_mat("EStopRed", (0.85, 0.05, 0.04), roughness=0.32, coat=0.5),
    }


def apply_bevel_smooth(obj, width=0.015, segments=3):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.014, segments=3, group=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    obj.data.materials.append(mat)
    if bevel > 0:
        apply_bevel_smooth(obj, bevel, segments)
    if group is not None:
        group.append(obj)
    return obj


def add_cyl(name, radius, depth, loc, mat, rot=(0, 0, 0), verts=28, bevel=0.005, group=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    if bevel > 0:
        apply_bevel_smooth(obj, bevel, 2)
    else:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    if group is not None:
        group.append(obj)
    return obj


def add_sculpted_hood(name, width, length, height, loc, mat, front_curve=0.08, top_taper_x=0.88, top_taper_y=0.78, bevel=0.045, group=None):
    """Creates a smoothly curved, tapered European order-picker front hood (Blender +Y = rear, -Y = front)."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    # Subdivide front face vertically/horizontally to curve the nose naturally
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    for v in bm.verts:
        nx, ny, nz = v.co.x * 2.0, v.co.y * 2.0, v.co.z * 2.0  # -1..+1
        # Taper top narrower and rake nose backward toward top
        top_t = (nz + 1.0) * 0.5
        sx = 1.0 - (1.0 - top_taper_x) * (top_t ** 1.4)
        sy = 1.0 - (1.0 - top_taper_y) * (top_t ** 1.3)
        x = v.co.x * width * sx
        y = v.co.y * length * sy
        # Gently bow the front nose (-Y face) outward in the center
        if ny < -0.2:
            y -= front_curve * (1.0 - nx * nx) * (1.0 - 0.3 * top_t)
        # Push upper front slightly back for an aerodynamic profile
        if ny < 0:
            y += top_t * length * 0.14
        z = v.co.z * height
        v.co = (x, y, z)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.data.materials.append(mat)
    apply_bevel_smooth(obj, bevel, 4)
    if group is not None:
        group.append(obj)
    return obj


def join_objects(objs, name, pivot=(0.0, 0.0, 0.0)):
    """Joins a list of mesh objects into a single clean mesh with origin at `pivot`."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    # Shift mesh vertices so object origin sits cleanly at `pivot`
    bpy.context.scene.cursor.location = pivot
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return joined


def build_cat1a():
    """
    We model in Blender coordinates such that -Y is FORWARD and +Z is UP:
    When Blender exports glTF with `export_yup=True`, Blender (-Y) maps directly to Three.js (+Z forward)!
    Zero rotation needed in Three.js!
    """
    reset_scene()
    m = create_materials()

    chassis_parts = []
    steering_parts = []
    fork_parts = []

    # --- 1. LOWER ANTHRACITE SKIRT & HEAVY RUBBER BUMPER (-Y = front) ---
    add_sculpted_hood("skirt_front", 0.76, 0.68, 0.25, (0, -0.82, 0.175), m["anthracite"], front_curve=0.055, top_taper_x=0.98, top_taper_y=0.96, bevel=0.025, group=chassis_parts)
    add_sculpted_hood("bumper_rubber", 0.79, 0.16, 0.12, (0, -1.14, 0.115), m["rubber"], front_curve=0.045, top_taper_x=0.98, top_taper_y=0.95, bevel=0.025, group=chassis_parts)

    # Recessed central front drive wheel (Ø 230 mm) + 2 small front corner stability rollers
    add_cyl("drive_wheel", 0.115, 0.082, (0, -0.84, 0.115), m["rubber"], rot=(0, math.pi / 2, 0), verts=28, bevel=0.008, group=chassis_parts)
    add_cyl("drive_hub", 0.062, 0.088, (0, -0.84, 0.115), m["steel"], rot=(0, math.pi / 2, 0), verts=18, bevel=0.004, group=chassis_parts)
    for s in (-1, 1):
        add_cyl(f"castor_{s}", 0.06, 0.05, (s * 0.28, -0.96, 0.06), m["poly"], rot=(0, math.pi / 2, 0), verts=20, bevel=0.005, group=chassis_parts)

    # --- 2. SCULPTED ORANGE FRONT DRIVE HOOD + RECESSED TWIN LED DRLs ---
    add_sculpted_hood("hood_orange", 0.76, 0.62, 0.56, (0, -0.78, 0.57), m["orange"], front_curve=0.075, top_taper_x=0.90, top_taper_y=0.80, bevel=0.048, group=chassis_parts)
    # Recessed dark front visor housing + twin angled white LED DRL bars (matching cat1a-turnaround.jpg)
    add_box("visor_center", (0.62, 0.08, 0.085), (0, -1.04, 0.72), m["anthracite"], bevel=0.016, group=chassis_parts)
    for s in (-1, 1):
        add_box(f"led_drl_{s}", (0.21, 0.045, 0.036), (s * 0.21, -1.07, 0.73), m["led_white"], rot=(0, 0, math.radians(-s * 12)), bevel=0.008, group=chassis_parts)
        # Side battery access door + recessed cooling louvers
        add_box(f"side_door_{s}", (0.045, 0.28, 0.56), (s * 0.37, -0.54, 0.44), m["anthracite"], bevel=0.014, group=chassis_parts)
        add_box(f"vent_slot_{s}", (0.025, 0.12, 0.07), (s * 0.375, -0.78, 0.50), m["rubber"], bevel=0.004, group=chassis_parts)

    # Upper recessed storage tray on top of hood + red E-stop button
    add_box("hood_tray", (0.50, 0.28, 0.05), (0, -0.76, 0.855), m["anthracite"], bevel=0.012, group=chassis_parts)
    add_cyl("estop_btn", 0.024, 0.032, (-0.18, -0.54, 0.89), m["estop"], verts=18, bevel=0.006, group=chassis_parts)

    # --- 3. WALK-THROUGH LOW-STEP STANDING PLATFORM (h7 = 135 mm) ---
    add_box("platform_frame", (0.76, 0.66, 0.095), (0, -0.14, 0.085), m["anthracite"], bevel=0.016, group=chassis_parts)
    add_box("platform_mat", (0.66, 0.56, 0.028), (0, -0.14, 0.142), m["rubber"], bevel=0.008, group=chassis_parts)

    # --- 4. CONTOURED PADDED BACKREST + SIDE BOLSTERS + WIRE-MESH LOAD GUARD ---
    add_box("rear_bulkhead", (0.76, 0.20, 0.90), (0, 0.22, 0.50), m["anthracite"], bevel=0.028, group=chassis_parts)
    add_box("lumbar_cushion", (0.46, 0.13, 0.52), (0, 0.11, 0.92), m["cushion"], rot=(math.radians(7), 0, 0), bevel=0.042, segments=4, group=chassis_parts)
    for s in (-1, 1):
        add_box(f"hip_bolster_{s}", (0.13, 0.22, 0.44), (s * 0.31, 0.05, 0.72), m["cushion"], bevel=0.035, group=chassis_parts)
        add_cyl(f"mesh_post_{s}", 0.018, 0.64, (s * 0.34, 0.23, 1.18), m["dark_steel"], bevel=0.003, group=chassis_parts)
    add_cyl("mesh_top_rail", 0.018, 0.70, (0, 0.23, 1.50), m["dark_steel"], rot=(0, math.pi / 2, 0), bevel=0.003, group=chassis_parts)
    # Fine welded wire-mesh grille (vertical & horizontal bars matching cat1a-turnaround.jpg)
    for x in (-0.25, -0.17, -0.085, 0.0, 0.085, 0.17, 0.25):
        add_cyl(f"mesh_v_{x}", 0.006, 0.58, (x, 0.23, 1.20), m["dark_steel"], verts=10, bevel=0, group=chassis_parts)
    for z in (1.00, 1.10, 1.20, 1.30, 1.40):
        add_cyl(f"mesh_h_{z}", 0.006, 0.66, (0, 0.23, z), m["dark_steel"], rot=(0, math.pi / 2, 0), verts=10, bevel=0, group=chassis_parts)

    # Front black tubular safety guard bar (matching standing cab FPS view)
    add_cyl("front_guard_top", 0.015, 0.70, (0, -0.78, 1.15), m["anthracite"], rot=(0, math.pi / 2, 0), bevel=0.003, group=chassis_parts)
    for s in (-1, 1):
        add_cyl(f"front_guard_side_{s}", 0.014, 0.30, (s * 0.34, -0.78, 1.00), m["anthracite"], bevel=0.002, group=chassis_parts)

    # Articulated RAM-mount arm + backlit WMS Zebra terminal (left side = +X in -Y-forward Blender -> wait: right is -X when facing -Y)
    # In Blender with -Y forward, driver's LEFT is +X! Put tablet on driver's left (+X = 0.24)
    add_cyl("ram_arm_1", 0.015, 0.18, (0.24, -0.68, 0.96), m["anthracite"], rot=(math.radians(-16), math.radians(-14), 0), bevel=0.003, group=chassis_parts)
    add_cyl("ram_arm_2", 0.014, 0.16, (0.27, -0.62, 1.09), m["anthracite"], rot=(math.radians(22), math.radians(10), 0), bevel=0.003, group=chassis_parts)
    add_box("wms_bezel", (0.18, 0.032, 0.23), (0.28, -0.58, 1.18), m["anthracite"], rot=(math.radians(20), 0, math.radians(-18)), bevel=0.012, group=chassis_parts)
    add_box("wms_display", (0.145, 0.012, 0.19), (0.276, -0.566, 1.18), m["screen"], rot=(math.radians(20), 0, math.radians(-18)), bevel=0.002, group=chassis_parts)

    # Rear vertical red LED tail light + front-left beacon pole
    add_box("rear_tail_led", (0.04, 0.025, 0.32), (0, 0.32, 0.68), m["red_led"], bevel=0.006, group=chassis_parts)
    add_cyl("beacon_mast", 0.012, 0.38, (0.31, -0.88, 1.05), m["dark_steel"], bevel=0.002, group=chassis_parts)

    # --- 5. ANIMATED STEERING PIVOT (jetPILOT butterfly multifunction steering wheel) ---
    pivot_loc = (0.0, -0.44, 1.08)
    add_cyl("steer_column", 0.056, 0.30, (0, -0.53, 0.96), m["anthracite"], rot=(math.radians(-38), 0, 0), bevel=0.01, group=chassis_parts)
    add_box("steer_hub", (0.15, 0.12, 0.065), pivot_loc, m["anthracite"], rot=(math.radians(-30), 0, 0), bevel=0.02, group=steering_parts)
    add_box("horn_pad", (0.08, 0.06, 0.02), (0, -0.42, 1.115), m["rubber"], rot=(math.radians(-30), 0, 0), bevel=0.006, group=steering_parts)
    for s in (-1, 1):
        add_box(f"steer_spoke_{s}", (0.11, 0.042, 0.032), (s * 0.10, -0.44, 1.08), m["anthracite"], rot=(math.radians(-30), 0, 0), bevel=0.008, group=steering_parts)
        add_cyl(f"steer_grip_{s}", 0.023, 0.18, (s * 0.16, -0.44, 1.09), m["rubber"], rot=(math.radians(-26), math.radians(s * 16), 0), bevel=0.008, group=steering_parts)
        # Thumb speed butterfly trigger
        add_box(f"thumb_trig_{s}", (0.032, 0.04, 0.028), (s * 0.11, -0.40, 1.11), m["orange"], rot=(math.radians(-26), 0, 0), bevel=0.006, group=steering_parts)

    # --- 6. REAR TAPERED STEEL FORKS + TANDEM ORANGE POLYURETHANE LOAD ROLLERS ---
    for s in (-1, 1):
        fx = s * 0.21
        add_box(f"fork_blade_{s}", (0.15, 1.24, 0.052), (fx, 0.86, 0.072), m["steel"], bevel=0.009, group=fork_parts)
        # Beveled entry tip
        add_box(f"fork_tip_{s}", (0.142, 0.10, 0.032), (fx, 1.50, 0.062), m["steel"], rot=(math.radians(10), 0, 0), bevel=0.006, group=fork_parts)
        # Tandem Ø 85 mm polyurethane load rollers tucked cleanly underneath the forks
        for ry in (1.20, 1.34):
            add_cyl(f"tandem_roller_{s}_{ry}", 0.042, 0.088, (fx, ry, 0.042), m["poly"], rot=(0, math.pi / 2, 0), verts=22, bevel=0.006, group=fork_parts)
            add_cyl(f"tandem_axle_{s}_{ry}", 0.014, 0.105, (fx, ry, 0.042), m["dark_steel"], rot=(0, math.pi / 2, 0), verts=12, bevel=0.002, group=fork_parts)

    # --- 7. JOIN INTO CLEAN NAMED RIGGED NODES ---
    join_objects(chassis_parts, "Cat1A_Chassis", pivot=(0.0, 0.0, 0.0))
    join_objects(steering_parts, "Cat1A_SteeringPivot", pivot=pivot_loc)
    join_objects(fork_parts, "Cat1A_Forks", pivot=(0.0, 0.0, 0.0))

    beacon = add_cyl("Cat1A_Beacon", 0.044, 0.095, (0.31, -0.88, 1.28), m["beacon"], verts=22, bevel=0.015)
    beacon.name = "Cat1A_Beacon"

    # Save editable .blend source file + export glTF 2.0 GLB
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
    )
    print(f"Saved {OUT_BLEND} and exported {OUT_GLB} ({os.path.getsize(OUT_GLB)/1024:.1f} KB)")


if __name__ == "__main__":
    build_cat1a()
