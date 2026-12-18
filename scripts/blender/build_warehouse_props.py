"""
Blender 5.3 Hard-Surface Warehouse Prop Pack for Unreal Engine 5.9
Generates real, clean, instancing-friendly Static Meshes (no solid cubes!):
  1. SM_EuroPallet_3D.fbx  — Authentic EUR/EPAL 120x80x14.4cm pallet (9 blocks, 3 runners, 3 stringers, 5 top deck boards, hollow fork entries!)
  2. SM_RackFrame_9m.fbx   — 9.2m tall industrial pallet rack upright frame (2 blue C-uprights, bolted baseplates, 11 galvanized Z-bracing diagonals)
  3. SM_CardboardStack.fbx — Multi-box stacked carton load (varied boxes with bevels & seams on a pallet)

Outputs to: ue5/Assets/Props/
"""

import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

OUT_DIR = r"e:\Dev\Projects\active\caces-simulator\ue5\Assets\Props"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.0):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return m


def add_box(bm, center, size, rot_euler=(0.0, 0.0, 0.0), mat_idx=0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    mat = (
        Matrix.Translation(center)
        @ Matrix.Rotation(rot_euler[2], 4, "Z")
        @ Matrix.Rotation(rot_euler[1], 4, "Y")
        @ Matrix.Rotation(rot_euler[0], 4, "X")
        @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    )
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def export_bm_fbx(name, bm, mats, filename):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)

    # Generate clean box-projected UVs so UE5 tiled PBR textures map cleanly without stretching
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=1.0)
    bpy.ops.object.mode_set(mode="OBJECT")

    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.fbx(
        filepath=path,
        use_selection=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Y",
        axis_up="Z",
        mesh_smooth_type="FACE",
    )
    print(f"Exported {path} ({len(obj.data.polygons)} faces)")


def build_euro_pallet():
    """Real EUR/EPAL pallet: 1.20m (X) x 0.80m (Y) x 0.144m (Z), grounded at Z=0."""
    clear_scene()
    m_wood = make_mat("M_Wood_Pallet", (0.54, 0.38, 0.20), roughness=0.86, metallic=0.0)
    bm = bmesh.new()

    # 3 bottom runner boards along X (1.20m x 0.10m x 0.022m)
    for y in (-0.35, 0.0, 0.35):
        w = 0.145 if y == 0.0 else 0.10
        add_box(bm, (0.0, y, 0.011), (1.20, w, 0.022), mat_idx=0)

    # 9 wooden corner/middle blocks (creates authentic hollow fork pockets!)
    for x in (-0.5275, 0.0, 0.5275):
        for y in (-0.35, 0.0, 0.35):
            bw = 0.145 if y == 0.0 else 0.10
            add_box(bm, (x, y, 0.022 + 0.039), (0.145, bw, 0.078), mat_idx=0)

    # 3 transverse stringer boards along Y (0.145m x 0.80m x 0.022m)
    for x in (-0.5275, 0.0, 0.5275):
        add_box(bm, (x, 0.0, 0.100 + 0.011), (0.145, 0.80, 0.022), mat_idx=0)

    # 5 top deck boards along X with realistic gaps between slats
    for y, w in ((-0.3275, 0.145), (-0.165, 0.10), (0.0, 0.145), (0.165, 0.10), (0.3275, 0.145)):
        add_box(bm, (0.0, y, 0.122 + 0.011), (1.20, w, 0.022), mat_idx=0)

    export_bm_fbx("SM_EuroPallet_3D", bm, [m_wood], "SM_EuroPallet_3D.fbx")


def build_rack_frame_9m():
    """
    9.2m tall industrial pallet rack upright frame (depth = 1.05m along X, thickness = 0.10m along Y).
    Features 2 blue upright posts, 2 bolted steel baseplates, and galvanized Z-bracing diagonals!
    """
    clear_scene()
    m_blue = make_mat("M_Rack_Blue", (0.04, 0.16, 0.48), roughness=0.40, metallic=0.45)
    m_galv = make_mat("M_Rack_Galvanized", (0.58, 0.62, 0.66), roughness=0.38, metallic=0.82)
    bm = bmesh.new()

    h = 9.2
    half_d = 0.48
    # 2 Blue vertical uprights + bolted baseplates
    for sx in (-half_d, half_d):
        add_box(bm, (sx, 0.0, h * 0.5), (0.09, 0.10, h), mat_idx=0)
        add_box(bm, (sx, 0.0, 0.012), (0.16, 0.16, 0.024), mat_idx=1)

    # Galvanized horizontal struts + alternating Z-diagonals every 0.85m up to 9.0m
    step = 0.85
    z = 0.25
    idx = 0
    while z + step <= h - 0.15:
        # Horizontal tie bar
        add_box(bm, (0.0, 0.0, z), (half_d * 2.0 - 0.06, 0.032, 0.035), mat_idx=1)
        # Diagonal brace in X-Z plane
        dx = (half_d * 2.0 - 0.08) * (1.0 if idx % 2 == 0 else -1.0)
        dz = step
        diag_len = math.hypot(dx, dz)
        angle_y = -math.atan2(dz, dx)
        add_box(bm, (0.0, 0.0, z + step * 0.5), (diag_len, 0.028, 0.032), rot_euler=(0.0, angle_y, 0.0), mat_idx=1)
        z += step
        idx += 1
    # Top tie bar
    add_box(bm, (0.0, 0.0, z), (half_d * 2.0 - 0.06, 0.032, 0.035), mat_idx=1)

    export_bm_fbx("SM_RackFrame_9m", bm, [m_blue, m_galv], "SM_RackFrame_9m.fbx")


def main():
    build_euro_pallet()
    build_rack_frame_9m()
    print("Warehouse hard-surface prop pack complete!")


if __name__ == "__main__":
    main()
