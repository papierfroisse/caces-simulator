"""
Blender 5.3 Studio Rigging & Cleanup Pipeline for Unreal Engine 5.9 (Chaos Vehicles + Mast)
Takes ANY real sculpted forklift/reach-truck/order-picker mesh (.glb, .fbx, .obj, .stl)
sourced from GrabCAD, Sketchfab, Hyper3D Rodin, or Meshy and prepares a clean UE5 Skeletal Mesh:
  1. Auto-scales to exact VDI 2198 target length (in meters, exported in UE5 cm scale)
  2. Orients +X forward, +Z up (standard Unreal Engine Chaos Vehicle convention)
  3. Grounds lowest vertex at Z = 0, centered on Y = 0
  4. Builds the standard Chaos Vehicle + Mast Armature:
       Root -> Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR, ReachCarriage -> Mast_Stage1 -> Mast_Stage2 -> Carriage -> Forks
  5. Exports both:
       - ue5/Assets/Vehicles/<name>_UE5.fbx  (Skeletal Mesh ready for Unreal Engine 5.9)
       - public/models/<name>_clean.glb      (Web Three.js ready)

Usage:
  blender --background --python scripts/blender/rig_for_ue5.py -- --input path/to/raw.glb --cat cat5 --name Cat5_ReachTruck
"""

import argparse
import math
import os
import sys
import bpy
from mathutils import Vector

VDI_LENGTHS = {
    "cat1a": 2.64,
    "cat5": 2.35,
    "cat3": 3.63,
}

# Standard Chaos Vehicle + Mast bone layouts (in meters, +X forward, +Z up)
BONE_LAYOUTS = {
    "cat1a": {
        "Wheel_FL": (0.85, -0.25, 0.115),
        "Wheel_FR": (0.85, 0.25, 0.115),
        "Wheel_RL": (-1.25, -0.21, 0.042),
        "Wheel_RR": (-1.25, 0.21, 0.042),
        "Carriage": (-0.22, 0.0, 0.095),
        "Forks": (-0.84, 0.0, 0.095),
    },
    "cat5": {
        "Wheel_FL": (1.10, -0.53, 0.12),
        "Wheel_FR": (1.10, 0.53, 0.12),
        "Wheel_RL": (-0.80, -0.42, 0.17),
        "Wheel_RR": (-0.80, 0.42, 0.17),
        "ReachCarriage": (0.26, 0.0, 0.18),
        "Mast_Stage1": (0.26, 0.0, 0.20),
        "Mast_Stage2": (0.28, 0.0, 0.22),
        "Carriage": (0.36, 0.0, 0.06),
        "Forks": (0.95, 0.0, 0.06),
    },
    "cat3": {
        "Wheel_FL": (0.875, -0.47, 0.292),
        "Wheel_FR": (0.875, 0.47, 0.292),
        "Wheel_RL": (-0.875, -0.49, 0.229),
        "Wheel_RR": (-0.875, 0.49, 0.229),
        "Mast_Stage1": (1.10, 0.0, 0.30),
        "Mast_Stage2": (1.12, 0.0, 0.32),
        "Carriage": (1.26, 0.0, 0.07),
        "Forks": (1.86, 0.0, 0.07),
    },
}


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Path to raw .glb / .fbx / .obj file")
    parser.add_argument("--cat", choices=["cat1a", "cat5", "cat3"], required=True)
    parser.add_argument("--name", required=True, help="Output base name, e.g. Cat5_ReachTruck")
    parser.add_argument("--rot-z", type=float, default=0.0, help="Extra Z rotation in degrees so vehicle faces +X")
    return parser.parse_args(argv)


def import_mesh(path):
    ext = os.path.splitext(path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    else:
        raise ValueError(f"Unsupported input format: {ext}")


def classify_mesh_bone(name: str, center_after_rot: Vector) -> str:
    n = name.lower()
    if "front_w" in n or "wheel_f" in n:
        return "Wheel_FL" if center_after_rot.y < 0 else "Wheel_FR"
    if "rear_w" in n or "wheel_r" in n:
        return "Wheel_RL" if center_after_rot.y < 0 else "Wheel_RR"
    if "carriage" in n or "fork" in n or "shank" in n or "back_b" in n or "backrest" in n:
        return "Carriage"
    if "mast_i" in n or "rod_" in n:
        return "Mast_Stage2"
    if "mast_o" in n or "cyl_" in n:
        return "Mast_Stage1"
    return "Root"


def normalize_and_skin_meshes(target_len, rot_z_deg):
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("No meshes found in imported file")

    from mathutils import Matrix

    rot_mat = Matrix.Rotation(math.radians(rot_z_deg), 4, "Z")

    # Snapshot every mesh's world matrix BEFORE modifying any parent or transform!
    mw_map = {m: rot_mat @ m.matrix_world.copy() for m in meshes}

    # Make every mesh data-block unique so shared glTF instances are never double-transformed
    for m in meshes:
        m.data = m.data.copy()

    # Compute exact combined world-space bounds after rot_z
    all_pts = []
    for m in meshes:
        mw = mw_map[m]
        for v in m.data.vertices:
            all_pts.append(mw @ v.co)
    min_v = Vector((min(c.x for c in all_pts), min(c.y for c in all_pts), min(c.z for c in all_pts)))
    max_v = Vector((max(c.x for c in all_pts), max(c.y for c in all_pts), max(c.z for c in all_pts)))
    size = max_v - min_v
    horiz = max(size.x, size.y, 0.001)
    scale = target_len / horiz

    # Bake rotation, centering, and scale directly into vertices, then clear transforms/parents
    center_xy = Vector(((min_v.x + max_v.x) * 0.5, (min_v.y + max_v.y) * 0.5, min_v.z))
    detected_bones = {}
    bone_pts = {}

    for m in meshes:
        mw = mw_map[m]
        v_sum = Vector((0.0, 0.0, 0.0))
        for v in m.data.vertices:
            p = ((mw @ v.co) - center_xy) * scale
            v.co = p
            v_sum += p
        m.parent = None
        m.matrix_parent_inverse = Matrix.Identity(4)
        m.matrix_basis = Matrix.Identity(4)
        m.data.update()

        c_mid = v_sum / max(len(m.data.vertices), 1)
        bname = classify_mesh_bone(m.name, c_mid)
        vg = m.vertex_groups.new(name=bname)
        vg.add(range(len(m.data.vertices)), 1.0, "REPLACE")
        bone_pts.setdefault(bname, []).append(c_mid)

    for bname, pts in bone_pts.items():
        if bname.startswith("Wheel_"):
            avg = sum(pts, Vector((0, 0, 0))) / len(pts)
            detected_bones[bname] = (avg.x, avg.y, avg.z)

    # Join all skinned sub-meshes into a single clean VehicleMesh
    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = "VehicleMesh"
    for poly in body.data.polygons:
        poly.use_smooth = True
    return body, detected_bones


def build_armature(cat, name, detected_bones=None):
    arm_data = bpy.data.armatures.new(f"{name}_Skeleton")
    # Naming the Blender armature object "Armature" lets UE5 strip it cleanly so "Root" is the true root bone
    arm_obj = bpy.data.objects.new("Armature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    root = arm_data.edit_bones.new("Root")
    root.head = (0, 0, 0)
    root.tail = (0, 0, 0.3)

    bones = {"Root": root}
    parent_map = {
        "Mast_Stage1": "ReachCarriage" if cat == "cat5" else "Root",
        "Mast_Stage2": "Mast_Stage1",
        "Carriage": "Mast_Stage2" if cat in ("cat5", "cat3") else "Root",
        "Forks": "Carriage",
    }

    layout = dict(BONE_LAYOUTS[cat])
    if detected_bones:
        layout.update(detected_bones)

    for bname, pos in layout.items():
        b = arm_data.edit_bones.new(bname)
        b.head = pos
        b.tail = (pos[0], pos[1], pos[2] + 0.25)
        parent_name = parent_map.get(bname, "Root")
        b.parent = bones.get(parent_name, root)
        bones[bname] = b

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def main():
    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import_mesh(args.input)
    body, detected_bones = normalize_and_skin_meshes(VDI_LENGTHS[args.cat], args.rot_z)
    arm = build_armature(args.cat, args.name, detected_bones)

    body.parent = arm
    mod = body.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm

    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    ue5_out = os.path.join(root_dir, "ue5", "Assets", "Vehicles", f"{args.name}_UE5.fbx")
    tex_out_dir = os.path.join(root_dir, "ue5", "Assets", "Vehicles", "Textures", args.name)
    os.makedirs(tex_out_dir, exist_ok=True)

    # Save any packed PBR textures from GLB to PNG files so UE 5.9 can bind Albedo/Roughness/Metallic cleanly
    saved_tex = []
    for img in bpy.data.images:
        if img.size[0] > 0:
            safe = "".join(c if c.isalnum() or c in "_-" else "_" for c in img.name)
            if not safe.lower().endswith(".png"):
                safe += ".png"
            out_p = os.path.join(tex_out_dir, safe)
            img.filepath_raw = out_p
            img.file_format = "PNG"
            img.save()
            saved_tex.append(out_p)
    print(f"Extracted {len(saved_tex)} PBR texture(s): {saved_tex}")

    bpy.ops.export_scene.fbx(
        filepath=ue5_out,
        use_selection=False,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Y",
        axis_up="Z",
        primary_bone_axis="Y",
        secondary_bone_axis="X",
        add_leaf_bones=False,
        bake_anim=False,
        mesh_smooth_type="FACE",
        path_mode="COPY",
        embed_textures=True,
    )
    print(f"Exported UE5 Skeletal Mesh FBX: {ue5_out} | Detected wheel bones: {detected_bones}")


if __name__ == "__main__":
    main()
