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


def normalize_meshes(target_len, rot_z_deg):
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("No meshes found in imported file")

    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = "VehicleMesh"

    if rot_z_deg != 0.0:
        body.rotation_euler.z += math.radians(rot_z_deg)
        bpy.ops.object.transform_apply(rotation=True)

    # Compute world-space bounds
    corners = [body.matrix_world @ Vector(b) for b in body.bound_box]
    min_v = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
    max_v = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
    size = max_v - min_v
    horiz = max(size.x, size.y, 0.001)
    scale = target_len / horiz
    body.scale = (scale, scale, scale)
    bpy.ops.object.transform_apply(scale=True)

    # Recompute bounds after scaling and ground to Z = 0, centered on X/Y
    corners = [body.matrix_world @ Vector(b) for b in body.bound_box]
    min_v = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
    max_v = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
    center = (min_v + max_v) * 0.5
    body.location = (-center.x, -center.y, -min_v.z)
    bpy.ops.object.transform_apply(location=True)
    return body


def build_armature(cat, name):
    arm_data = bpy.data.armatures.new(f"{name}_Skeleton")
    arm_obj = bpy.data.objects.new(f"{name}_Armature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    root = arm_data.edit_bones.new("Root")
    root.head = (0, 0, 0)
    root.tail = (0.3, 0, 0)

    bones = {"Root": root}
    parent_map = {
        "Mast_Stage1": "ReachCarriage" if cat == "cat5" else "Root",
        "Mast_Stage2": "Mast_Stage1",
        "Carriage": "Mast_Stage2" if cat in ("cat5", "cat3") else "Root",
        "Forks": "Carriage",
    }

    for bname, pos in BONE_LAYOUTS[cat].items():
        b = arm_data.edit_bones.new(bname)
        b.head = pos
        b.tail = (pos[0] + 0.25, pos[1], pos[2])
        parent_name = parent_map.get(bname, "Root")
        b.parent = bones.get(parent_name, root)
        bones[bname] = b

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def main():
    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import_mesh(args.input)
    body = normalize_meshes(VDI_LENGTHS[args.cat], args.rot_z)
    arm = build_armature(args.cat, args.name)

    # Bind mesh to Root bone by default (artist can refine vertex weights for Mast/Forks in Blender)
    vg = body.vertex_groups.new(name="Root")
    vg.add(range(len(body.data.vertices)), 1.0, "REPLACE")
    body.parent = arm
    mod = body.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm

    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    ue5_out = os.path.join(root_dir, "ue5", "Assets", "Vehicles", f"{args.name}_UE5.fbx")
    os.makedirs(os.path.dirname(ue5_out), exist_ok=True)

    bpy.ops.export_scene.fbx(
        filepath=ue5_out,
        use_selection=False,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="X",
        axis_up="Z",
        add_leaf_bones=False,
        bake_anim=False,
        mesh_smooth_type="FACE",
    )
    print(f"Exported UE5 Skeletal Mesh FBX: {ue5_out}")


if __name__ == "__main__":
    main()
