"""
Blender 5.3 Studio Hard-Surface Modeler & Rigger — Cat. 3 Counterbalance Forklift (2.5t)
Inspired by industrial 8-series 2.5t counterbalance geometry (VDI 2198):
  - Every mechanical assembly is a distinct, clean, bevelled/curved hard-surface object:
      Chassis_Body, Counterweight, SidePanels_Orange, EngineHood, OverheadGuard,
      Seat_Assembly, SteeringColumn, SteeringWheel, Pedal_Accel, Pedal_Brake, Pedal_Inching,
      Lever_Lift, Lever_Tilt, Lever_SideShift, Mirrors, Headlights, RearLightBar, Beacon,
      Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR (with 3D tread lugs, deep rims & 6 lug nuts),
      Mast_Outer (C-channels + tilt cylinders), Mast_Inner (telescopic rails + pulleys + chains),
      Carriage (FEM plate + tubular backrest + tapered ISO 2328 forks).
  - Clean PBR materials (powder-coat orange, industrial charcoal, cast iron, chrome, tire rubber, glass).
  - Rigged on UE 5.9 Chaos Vehicle Armature (+X forward, +Z up, Z=0 ground).
  - Saves both:
      - scripts/blender/cat3_studio.blend (editable multi-part studio file)
      - ue5/Assets/Vehicles/Cat3_Counterbalance_UE5.fbx (UE 5.9 Skeletal Mesh)
"""

import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector


# ---------------------------------------------------------------------------
# Material library (clean PBR principled shaders -> UE5 FBX)
# ---------------------------------------------------------------------------
def make_pbr_mat(name, color, roughness=0.45, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_materials():
    return {
        "orange": make_pbr_mat("M_Cat3_OrangePaint", (0.76, 0.21, 0.05), roughness=0.30, metallic=0.18),
        "charcoal": make_pbr_mat("M_Cat3_Charcoal", (0.14, 0.16, 0.18), roughness=0.42, metallic=0.30),
        "dark_metal": make_pbr_mat("M_Cat3_DarkSteel", (0.055, 0.06, 0.068), roughness=0.38, metallic=0.55),
        "cast_iron": make_pbr_mat("M_Cat3_CastIron", (0.18, 0.20, 0.22), roughness=0.58, metallic=0.45),
        "chrome": make_pbr_mat("M_Cat3_Chrome", (0.86, 0.88, 0.90), roughness=0.08, metallic=1.0),
        "rubber": make_pbr_mat("M_Cat3_TireRubber", (0.032, 0.034, 0.038), roughness=0.78, metallic=0.02),
        "rim": make_pbr_mat("M_Cat3_WheelRim", (0.08, 0.088, 0.098), roughness=0.36, metallic=0.65),
        "seat": make_pbr_mat("M_Cat3_SeatVinyl", (0.05, 0.052, 0.058), roughness=0.62, metallic=0.02),
        "glass": make_pbr_mat("M_Cat3_Glass", (0.75, 0.85, 0.92), roughness=0.06, metallic=0.15),
        "led_white": make_pbr_mat("M_Cat3_HeadlightLED", (0.95, 0.98, 1.0), roughness=0.12, emission=(1.0, 0.98, 0.95), emission_strength=4.0),
        "tail_red": make_pbr_mat("M_Cat3_TailRed", (0.80, 0.04, 0.02), roughness=0.18, emission=(0.9, 0.05, 0.02), emission_strength=2.0),
        "tail_amber": make_pbr_mat("M_Cat3_TailAmber", (0.92, 0.45, 0.02), roughness=0.18, emission=(1.0, 0.5, 0.02), emission_strength=2.2),
        "mirror": make_pbr_mat("M_Cat3_MirrorGlass", (0.88, 0.91, 0.94), roughness=0.04, metallic=0.95),
    }


# ---------------------------------------------------------------------------
# Geometry helpers (clean hard-surface primitives, bevels, profiles, tubes)
# ---------------------------------------------------------------------------
def new_mesh_obj(name, bm, mat, smooth=True, bevel_width=0.0, bevel_segs=2):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if bevel_width > 0.0:
        bev = obj.modifiers.new(name="Bevel", type="BEVEL")
        bev.width = bevel_width
        bev.segments = bevel_segs
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(32.0)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=bev.name)
    return obj


def make_box(name, center, size, mat, rot_euler=(0, 0, 0), bevel=0.012, segs=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    mat_t = (
        Matrix.Translation(center)
        @ Matrix.Rotation(rot_euler[2], 4, "Z")
        @ Matrix.Rotation(rot_euler[1], 4, "Y")
        @ Matrix.Rotation(rot_euler[0], 4, "X")
        @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    )
    bmesh.ops.transform(bm, matrix=mat_t, verts=bm.verts)
    return new_mesh_obj(name, bm, mat, smooth=True, bevel_width=bevel, bevel_segs=segs)


def make_cylinder(name, center, radius, depth, mat, axis="Z", segs=24, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth
    )
    rot = Matrix.Identity(4)
    if axis == "X":
        rot = Matrix.Rotation(math.pi / 2.0, 4, "Y")
    elif axis == "Y":
        rot = Matrix.Rotation(math.pi / 2.0, 4, "X")
    bmesh.ops.transform(bm, matrix=Matrix.Translation(center) @ rot, verts=bm.verts)
    return new_mesh_obj(name, bm, mat, smooth=True, bevel_width=bevel, bevel_segs=2)


def make_extruded_xz_profile(name, profile_xz, y_min, y_max, mat, bevel=0.018, segs=3):
    """Extrude a 2D (x, z) polygon along Y from y_min to y_max — ideal for sleek side-profile chassis/counterweight."""
    bm = bmesh.new()
    v_front = [bm.verts.new((x, y_min, z)) for (x, z) in profile_xz]
    bm.faces.new(v_front)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    res = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    extruded_verts = [e for e in res["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=extruded_verts, vec=(0.0, y_max - y_min, 0.0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_mesh_obj(name, bm, mat, smooth=True, bevel_width=bevel, bevel_segs=segs)


def make_tube_along_points(name, points, radius, mat, segs=12):
    """Create a smooth curved 3D structural tube (for ergonomic overhead guard pillars & grab handles)."""
    curve_data = bpy.data.curves.new(name + "_curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 4
    curve_data.resolution_u = segs
    spline = curve_data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for i, p in enumerate(points):
        spline.points[i].co = (p[0], p[1], p[2], 1.0)
    curve_obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(curve_obj)
    bpy.context.view_layer.objects.active = curve_obj
    curve_obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    mesh_obj = bpy.context.active_object
    mesh_obj.select_set(False)
    mesh_obj.data.materials.append(mat)
    for p in mesh_obj.data.polygons:
        p.use_smooth = True
    return mesh_obj


def join_parts(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    res = bpy.context.active_object
    res.name = name
    res.select_set(False)
    return res


# ---------------------------------------------------------------------------
# Detailed Industrial Wheel (3D sculpted tread lugs + deep-dish rim + 6 nuts)
# ---------------------------------------------------------------------------
def build_industrial_wheel(name, center, outer_r, width, mats, is_left=True):
    parts = []
    # Main sculpted tire carcass (rounded shoulder profile via 3 rings)
    bm = bmesh.new()
    segs = 32
    half_w = width * 0.5
    rim_r = outer_r * 0.55
    profile = [
        (-half_w, rim_r),
        (-half_w, outer_r * 0.88),
        (-half_w * 0.84, outer_r * 0.985),
        (half_w * 0.84, outer_r * 0.985),
        (half_w, outer_r * 0.88),
        (half_w, rim_r),
    ]
    rings = []
    for y_off, r in profile:
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            ring.append(bm.verts.new((center[0] + r * math.cos(a), center[1] + y_off, center[2] + r * math.sin(a))))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts.append(new_mesh_obj(name + "_Tire", bm, mats["rubber"], smooth=True))

    # 24 sculpted 3D chevron tread lugs around the tire circumference
    lug_count = 24
    for i in range(lug_count):
        a = 2.0 * math.pi * i / lug_count
        r_lug = outer_r * 0.992
        lx = center[0] + r_lug * math.cos(a)
        lz = center[2] + r_lug * math.sin(a)
        # Left & right staggered chevron blocks
        for side in (-1, 1):
            ang = a + (0.04 if side > 0 else -0.04)
            lx2 = center[0] + r_lug * math.cos(ang)
            lz2 = center[2] + r_lug * math.sin(ang)
            parts.append(
                make_box(
                    f"{name}_Lug_{i}_{side}",
                    (lx2, center[1] + side * width * 0.21, lz2),
                    (0.022, width * 0.36, 0.036),
                    mats["rubber"],
                    rot_euler=(0.0, -ang, 0.18 * side),
                    bevel=0.004,
                    segs=1,
                )
            )

    # Deep-dish steel rim + hub cap + 6 lug nuts facing outward
    parts.append(make_cylinder(name + "_Rim", center, rim_r * 1.02, width * 0.78, mats["rim"], axis="Y", segs=24, bevel=0.008))
    out_sign = -1.0 if is_left else 1.0
    hub_y = center[1] + out_sign * (width * 0.34)
    parts.append(make_cylinder(name + "_Hub", (center[0], hub_y, center[2]), rim_r * 0.36, 0.06, mats["dark_metal"], axis="Y", segs=16, bevel=0.006))
    for k in range(6):
        ak = 2.0 * math.pi * k / 6.0
        nr = rim_r * 0.62
        parts.append(
            make_cylinder(
                f"{name}_Nut_{k}",
                (center[0] + nr * math.cos(ak), center[1] + out_sign * (width * 0.38), center[2] + nr * math.sin(ak)),
                0.015,
                0.032,
                mats["chrome"],
                axis="Y",
                segs=6,
            )
        )

    return join_parts(parts, name)


# ---------------------------------------------------------------------------
# Main Cat. 3 Counterbalance Assembly (+X forward, +Z up, Z = 0 ground)
# ---------------------------------------------------------------------------
def build_cat3_studio():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = create_materials()
    bone_groups = {}  # bone_name -> list of mesh objects

    def reg(bone, obj):
        bone_groups.setdefault(bone, []).append(obj)

    # ---- 1. CHASSIS, CURVED ORANGE BODY & SCULPTED COUNTERWEIGHT (Root) ----
    # Lower heavy charcoal frame rail
    reg("Root", make_box("Chassis_LowerFrame", (-0.15, 0.0, 0.30), (1.92, 1.06, 0.24), mats["charcoal"], bevel=0.018))
    # Textured floorboard + recessed side steps
    reg("Root", make_box("Chassis_Floorboard", (0.20, 0.0, 0.45), (0.72, 1.02, 0.06), mats["dark_metal"], bevel=0.008))

    # Iconic sloped Toyota-style orange side body panels (left & right)
    side_profile = [
        (-1.05, 0.26),
        (0.56, 0.26),
        (0.56, 0.48),
        (0.28, 0.50),
        (-0.34, 0.96),
        (-1.05, 0.96),
    ]
    for s_lbl, y0, y1 in (("L", -0.57, -0.44), ("R", 0.44, 0.57)):
        reg("Root", make_extruded_xz_profile(f"Body_SideOrange_{s_lbl}", side_profile, y0, y1, mats["orange"], bevel=0.022, segs=3))

    # Front curved wheel fenders (charcoal)
    for s_lbl, sy in (("L", -0.49), ("R", 0.49)):
        reg("Root", make_box(f"Fender_Front_{s_lbl}", (0.72, sy, 0.65), (0.56, 0.28, 0.06), mats["charcoal"], rot_euler=(0, 0.14, 0), bevel=0.014))

    # Sculpted rounded counterweight (upper orange + lower cast iron skirt + radiator recess)
    cw_profile = [
        (-1.38, 0.46),
        (-1.46, 0.62),
        (-1.44, 0.92),
        (-1.30, 1.04),
        (-0.82, 1.04),
        (-0.82, 0.46),
    ]
    reg("Root", make_extruded_xz_profile("Counterweight_UpperOrange", cw_profile, -0.56, 0.56, mats["orange"], bevel=0.045, segs=4))
    reg("Root", make_box("Counterweight_LowerIron", (-1.20, 0.0, 0.34), (0.54, 1.08, 0.28), mats["cast_iron"], bevel=0.032, segs=3))
    reg("Root", make_box("Counterweight_TopDeck", (-1.10, 0.0, 1.05), (0.48, 0.96, 0.06), mats["charcoal"], bevel=0.02, segs=2))
    reg("Root", make_box("Counterweight_VentRecess", (-1.45, 0.0, 0.88), (0.06, 0.66, 0.16), mats["dark_metal"], bevel=0.01))
    reg("Root", make_box("Counterweight_TowPin", (-1.47, 0.0, 0.42), (0.08, 0.14, 0.16), mats["dark_metal"], bevel=0.01))

    # Engine hood under seat (charcoal) + recessed fuel cap on left flank
    reg("Root", make_box("EngineHood", (-0.34, 0.0, 0.72), (0.86, 0.88, 0.48), mats["charcoal"], bevel=0.028, segs=3))
    reg("Root", make_cylinder("FuelCap_Recess", (-0.72, -0.575, 0.72), 0.085, 0.03, mats["dark_metal"], axis="Y", segs=20))

    # Front dashboard cowl
    reg("Root", make_box("Dashboard_Cowl", (0.54, 0.0, 0.86), (0.34, 0.88, 0.32), mats["charcoal"], rot_euler=(0, -0.22, 0), bevel=0.022, segs=2))

    # ---- 2. ERGONOMIC CURVED OVERHEAD GUARD (Smooth 3D Bézier Pillars) ----
    for s_lbl, sy in (("L", -0.47), ("R", 0.47)):
        pts = [
            (0.68, sy, 0.62),
            (0.56, sy, 1.15),
            (0.40, sy, 1.72),
            (0.24, sy, 2.02),
            (0.02, sy, 2.13),
            (-0.45, sy, 2.15),
            (-0.88, sy, 2.13),
            (-0.96, sy, 1.60),
            (-1.02, sy, 1.02),
        ]
        reg("Root", make_tube_along_points(f"OverheadGuard_Arch_{s_lbl}", pts, 0.042, mats["charcoal"], segs=16))

    # Overhead guard roof protective slats (7 angled steel bars)
    for k in range(7):
        sx = 0.05 - k * 0.145
        reg("Root", make_box(f"RoofSlat_{k}", (sx, 0.0, 2.14), (0.04, 0.94, 0.035), mats["charcoal"], bevel=0.005))
    # Rear roof cross-bar with embedded tri-color tail light bar (amber / red / white)
    reg("Root", make_box("RearLightBar_Housing", (-0.90, 0.0, 2.14), (0.07, 0.92, 0.075), mats["dark_metal"], bevel=0.01))
    for side in (-1, 1):
        reg("Root", make_box(f"TailLight_Amber_{side}", (-0.935, side * 0.36, 2.14), (0.025, 0.14, 0.055), mats["tail_amber"], bevel=0.004))
        reg("Root", make_box(f"TailLight_Red_{side}", (-0.935, side * 0.21, 2.14), (0.025, 0.13, 0.055), mats["tail_red"], bevel=0.004))
    reg("Root", make_box("TailLight_Reverse", (-0.935, 0.0, 2.14), (0.025, 0.14, 0.055), mats["led_white"], bevel=0.004))

    # Entry grab handle on front-left pillar
    reg("Root", make_tube_along_points("GrabHandle_FL", [(0.54, -0.52, 1.05), (0.49, -0.56, 1.24), (0.42, -0.52, 1.44)], 0.015, mats["dark_metal"]))

    # Amber safety beacon on rear roof
    reg("Root", make_cylinder("Beacon_Base", (-0.82, 0.32, 2.20), 0.045, 0.04, mats["dark_metal"], axis="Z", segs=16))
    reg("Root", make_cylinder("Beacon_Dome", (-0.82, 0.32, 2.27), 0.042, 0.10, mats["tail_amber"], axis="Z", segs=16, bevel=0.012))

    # Dual LED work headlights + curved exterior mirrors on front pillars
    for s_lbl, sy in (("L", -0.52), ("R", 0.52)):
        reg("Root", make_box(f"Headlight_Body_{s_lbl}", (0.50, sy, 1.72), (0.09, 0.12, 0.09), mats["dark_metal"], bevel=0.012))
        reg("Root", make_box(f"Headlight_Lens_{s_lbl}", (0.545, sy, 1.72), (0.02, 0.10, 0.07), mats["led_white"], bevel=0.004))
        reg("Root", make_box(f"Mirror_Case_{s_lbl}", (0.34, sy * 1.06, 1.70), (0.04, 0.11, 0.16), mats["dark_metal"], rot_euler=(0, 0, -0.25 if sy < 0 else 0.25), bevel=0.008))
        reg("Root", make_box(f"Mirror_Glass_{s_lbl}", (0.32, sy * 1.06, 1.70), (0.015, 0.095, 0.145), mats["mirror"], rot_euler=(0, 0, -0.25 if sy < 0 else 0.25), bevel=0.003))

    # ---- 3. OPERATOR CAB: SUSPENSION SEAT, STEERING WHEEL, 3 PEDALS & 3 LEVERS ----
    # Suspension bellows + contoured bucket seat + side bolsters
    reg("Root", make_box("Seat_Suspension", (-0.36, 0.0, 1.02), (0.36, 0.36, 0.14), mats["rubber"], bevel=0.015))
    reg("Root", make_box("Seat_Cushion", (-0.32, 0.0, 1.13), (0.44, 0.46, 0.10), mats["seat"], bevel=0.032, segs=3))
    reg("Root", make_box("Seat_Backrest", (-0.54, 0.0, 1.40), (0.11, 0.44, 0.48), mats["seat"], rot_euler=(0, -0.14, 0), bevel=0.035, segs=3))
    for side in (-1, 1):
        reg("Root", make_box(f"Seat_Bolster_{side}", (-0.49, side * 0.22, 1.38), (0.16, 0.07, 0.36), mats["seat"], rot_euler=(0, -0.14, 0), bevel=0.024, segs=2))

    # Steering column + 3-spoke steering wheel + spinner knob
    reg("Root", make_cylinder("SteeringColumn", (0.36, 0.0, 0.92), 0.055, 0.62, mats["dark_metal"], axis="Z", segs=16))
    bpy.context.scene.objects["SteeringColumn"].rotation_euler.y = -0.45
    bpy.context.view_layer.objects.active = bpy.context.scene.objects["SteeringColumn"]
    bpy.ops.object.transform_apply(rotation=True)

    # Steering wheel torus + hub + 3 spokes + spinner knob
    sw_center = Vector((0.20, 0.0, 1.24))
    sw_tilt = Matrix.Rotation(-0.55, 4, "Y")
    bpy.ops.mesh.primitive_torus_add(major_radius=0.165, minor_radius=0.018, major_segments=28, minor_segments=12, location=sw_center)
    sw = bpy.context.active_object
    sw.name = "SteeringWheel"
    sw.rotation_euler = (0.0, -0.55, 0.0)
    bpy.ops.object.transform_apply(rotation=True)
    sw.data.materials.append(mats["seat"])
    for p in sw.data.polygons:
        p.use_smooth = True
    sw_parts = [sw]
    sw_parts.append(make_cylinder("SW_Hub", sw_center, 0.045, 0.045, mats["dark_metal"], axis="Z", segs=16))
    sw_parts.append(make_cylinder("SW_Spinner", sw_center + sw_tilt @ Vector((0.12, -0.11, 0.045)), 0.022, 0.055, mats["dark_metal"], axis="Z", segs=12, bevel=0.008))
    reg("Root", join_parts(sw_parts, "SteeringWheel_Assembly"))

    # 3 Distinct Pedals (Inching, Brake, Accelerator)
    for pname, py in (("Pedal_Inching", -0.22), ("Pedal_Brake", -0.05), ("Pedal_Accel", 0.14)):
        reg("Root", make_box(pname, (0.46, py, 0.56), (0.14, 0.08, 0.022), mats["rubber"], rot_euler=(0, 0.55, 0), bevel=0.005))

    # 3 Distinct Hydraulic Control Levers (Lift, Tilt, Side-Shift) with chrome rods & black knobs
    for idx, (lname, ly) in enumerate((("Lever_Lift", 0.24), ("Lever_Tilt", 0.30), ("Lever_SideShift", 0.36))):
        reg("Root", make_cylinder(lname + "_Rod", (0.42, ly, 1.12), 0.008, 0.26, mats["chrome"], axis="Z", segs=10))
        reg("Root", make_cylinder(lname + "_Knob", (0.42, ly, 1.26), 0.020, 0.045, mats["seat"], axis="Z", segs=12, bevel=0.008))

    # ---- 4. FOUR SEPARATE DETAILED INDUSTRIAL WHEELS ----
    wheel_specs = [
        ("Wheel_FL", (0.76, -0.49, 0.30), 0.30, 0.23, True),
        ("Wheel_FR", (0.76, 0.49, 0.30), 0.30, 0.23, False),
        ("Wheel_RL", (-0.98, -0.45, 0.235), 0.235, 0.175, True),
        ("Wheel_RR", (-0.98, 0.45, 0.235), 0.235, 0.175, False),
    ]
    for wname, wpos, wrad, ww, is_l in wheel_specs:
        reg(wname, build_industrial_wheel(wname, wpos, wrad, ww, mats, is_left=is_l))

    # ---- 5. MAST OUTER (Mast_Stage1) + TILT CYLINDERS ----
    # Proper C-channel vertical rails (web + front/rear flanges)
    for s_lbl, sy in (("L", -0.34), ("R", 0.34)):
        reg("Mast_Stage1", make_box(f"MastOuter_Web_{s_lbl}", (1.06, sy, 1.22), (0.14, 0.035, 2.08), mats["dark_metal"], bevel=0.005))
        reg("Mast_Stage1", make_box(f"MastOuter_FlangeF_{s_lbl}", (1.12, sy - (0.03 if sy > 0 else -0.03), 1.22), (0.025, 0.09, 2.08), mats["dark_metal"], bevel=0.004))
        reg("Mast_Stage1", make_box(f"MastOuter_FlangeR_{s_lbl}", (1.00, sy - (0.03 if sy > 0 else -0.03), 1.22), (0.025, 0.09, 2.08), mats["dark_metal"], bevel=0.004))
        # Tilt cylinder connecting chassis to outer mast
        reg("Mast_Stage1", make_cylinder(f"TiltCyl_Body_{s_lbl}", (0.76, sy * 1.05, 0.56), 0.036, 0.34, mats["dark_metal"], axis="X", segs=14))
        reg("Mast_Stage1", make_cylinder(f"TiltCyl_Rod_{s_lbl}", (0.96, sy * 1.05, 0.56), 0.018, 0.22, mats["chrome"], axis="X", segs=14))
    # Outer mast cross-braces
    for cz in (0.34, 1.28, 2.22):
        reg("Mast_Stage1", make_box(f"MastOuter_Cross_{cz:.2f}", (1.03, 0.0, cz), (0.08, 0.66, 0.09), mats["dark_metal"], bevel=0.006))

    # ---- 6. MAST INNER (Mast_Stage2) + HYDRAULIC LIFT CYLINDERS + CHAIN PULLEYS ----
    for s_lbl, sy in (("L", -0.24), ("R", 0.24)):
        reg("Mast_Stage2", make_box(f"MastInner_Rail_{s_lbl}", (1.10, sy, 1.26), (0.10, 0.055, 2.04), mats["dark_metal"], bevel=0.005))
        reg("Mast_Stage2", make_cylinder(f"LiftCyl_Body_{s_lbl}", (1.06, sy * 0.72, 1.08), 0.032, 1.65, mats["dark_metal"], axis="Z", segs=14))
        reg("Mast_Stage2", make_cylinder(f"LiftCyl_Chrome_{s_lbl}", (1.06, sy * 0.72, 1.98), 0.019, 0.42, mats["chrome"], axis="Z", segs=14))
        # Chain sheaves / pulleys at top of inner mast + vertical leaf chain
        reg("Mast_Stage2", make_cylinder(f"ChainPulley_{s_lbl}", (1.14, sy * 0.72, 2.16), 0.068, 0.04, mats["cast_iron"], axis="Y", segs=18, bevel=0.005))
        reg("Mast_Stage2", make_box(f"LiftChain_{s_lbl}", (1.18, sy * 0.72, 1.32), (0.018, 0.032, 1.68), mats["cast_iron"], bevel=0.003))
    reg("Mast_Stage2", make_box("MastInner_TopBar", (1.10, 0.0, 2.25), (0.09, 0.54, 0.07), mats["dark_metal"], bevel=0.006))

    # ---- 7. CARRIAGE, TUBULAR LOAD BACKREST & TAPERED ISO 2328 FORKS ----
    # Upper & lower FEM class 2 carriage bars
    for cz in (0.14, 0.50):
        reg("Carriage", make_box(f"Carriage_Bar_{cz:.2f}", (1.22, 0.0, cz), (0.05, 1.02, 0.09), mats["dark_metal"], bevel=0.006))
    # Load backrest (arched outer frame + 6 vertical guard bars)
    reg("Carriage", make_tube_along_points("Backrest_Frame", [(1.23, -0.49, 0.48), (1.23, -0.49, 1.06), (1.23, -0.43, 1.12), (1.23, 0.43, 1.12), (1.23, 0.49, 1.06), (1.23, 0.49, 0.48)], 0.020, mats["dark_metal"]))
    for k in range(6):
        by = -0.35 + k * 0.14
        reg("Carriage", make_box(f"Backrest_Bar_{k}", (1.23, by, 0.80), (0.018, 0.022, 0.62), mats["dark_metal"], bevel=0.003))

    # Tapered forged ISO 2328 forks (vertical shank + tapered blade down to thin chisel tip)
    fork_profile = [
        (1.25, 0.52),
        (1.30, 0.52),
        (1.30, 0.10),
        (2.40, 0.058),
        (2.44, 0.044),
        (2.44, 0.034),
        (1.25, 0.034),
    ]
    for s_lbl, fy in (("L", -0.22), ("R", 0.22)):
        reg("Forks", make_extruded_xz_profile(f"Fork_{s_lbl}", fork_profile, fy - 0.052, fy + 0.052, mats["dark_metal"], bevel=0.005, segs=2))

    # ---- 8. SAVE EDITABLE MULTI-PART .BLEND BEFORE MERGING FOR SKELETAL EXPORT ----
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    blend_out = os.path.join(root_dir, "scripts", "blender", "cat3_studio.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_out)
    print(f"Saved editable multi-part studio file: {blend_out}")

    # ---- 9. BUILD UE 5.9 CHAOS VEHICLE ARMATURE & SKIN EACH ASSEMBLY CLEANLY ----
    arm_data = bpy.data.armatures.new("Cat3_Studio_Skeleton")
    arm_obj = bpy.data.objects.new("Armature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    bone_positions = {
        "Root": (0.0, 0.0, 0.0),
        "Wheel_FL": (0.76, -0.49, 0.30),
        "Wheel_FR": (0.76, 0.49, 0.30),
        "Wheel_RL": (-0.98, -0.45, 0.235),
        "Wheel_RR": (-0.98, 0.45, 0.235),
        "Mast_Stage1": (1.06, 0.0, 0.30),
        "Mast_Stage2": (1.10, 0.0, 0.34),
        "Carriage": (1.22, 0.0, 0.14),
        "Forks": (1.28, 0.0, 0.06),
    }
    parent_map = {
        "Mast_Stage1": "Root",
        "Mast_Stage2": "Mast_Stage1",
        "Carriage": "Mast_Stage2",
        "Forks": "Carriage",
    }
    ebones = {}
    for bname, pos in bone_positions.items():
        b = arm_data.edit_bones.new(bname)
        b.head = pos
        b.tail = (pos[0], pos[1], pos[2] + 0.25)
        if bname != "Root":
            b.parent = ebones[parent_map.get(bname, "Root")]
        ebones[bname] = b
    bpy.ops.object.mode_set(mode="OBJECT")

    # Assign exact 1.0 vertex weights per mechanical assembly, then join into one clean skinned SkeletalMesh
    all_objs = []
    for bname, objs in bone_groups.items():
        for o in objs:
            vg = o.vertex_groups.new(name=bname)
            vg.add(range(len(o.data.vertices)), 1.0, "REPLACE")
            all_objs.append(o)

    vehicle_mesh = join_parts(all_objs, "SK_Cat3_Studio")
    vehicle_mesh.parent = arm_obj
    mod = vehicle_mesh.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj

    fbx_out = os.path.join(root_dir, "ue5", "Assets", "Vehicles", "Cat3_Counterbalance_UE5.fbx")
    os.makedirs(os.path.dirname(fbx_out), exist_ok=True)
    bpy.ops.export_scene.fbx(
        filepath=fbx_out,
        use_selection=False,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Y",
        axis_up="Z",
        primary_bone_axis="Y",
        secondary_bone_axis="X",
        add_leaf_bones=False,
        bake_anim=False,
        mesh_smooth_type="FACE",
    )
    print(f"Exported studio multi-part rigged FBX: {fbx_out} ({len(vehicle_mesh.data.polygons)} faces, {len(vehicle_mesh.data.materials)} PBR materials)")


if __name__ == "__main__":
    build_cat3_studio()
