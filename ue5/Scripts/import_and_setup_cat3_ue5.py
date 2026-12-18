"""
UE 5.9 Editor Python Script — Import Rigged Cat. 3 Forklift Skeletal Mesh & Setup Chaos Vehicle Blueprint
Creates:
  - /Game/Vehicles/Cat3/SK_Cat3_Counterbalance (SkeletalMesh + Skeleton + PhysicsAsset)
  - /Game/Vehicles/Cat3/BP_Wheel_Cat3_Front (ChaosVehicleWheel, drive axle, radius 29.2 cm)
  - /Game/Vehicles/Cat3/BP_Wheel_Cat3_Rear  (ChaosVehicleWheel, rear steering 72 deg, radius 22.9 cm)
  - /Game/Vehicles/Cat3/BP_Cat3_Forklift    (WheeledVehiclePawn with ChaosWheeledVehicleMovementComponent)
  - Places BP_Cat3_Forklift in L_Warehouse3PL at Aisle 10 entrance & saves the level.
"""

import os
import unreal

FBX_PATH = r"e:\Dev\Projects\active\caces-simulator\ue5\Assets\Vehicles\Cat3_Counterbalance_UE5.fbx"
TEX_DIR = r"e:\Dev\Projects\active\caces-simulator\ue5\Assets\Vehicles\Textures\Cat3_Counterbalance"
DEST_DIR = "/Game/Vehicles/Cat3"


def import_and_bind_pbr_material(sk):
    # Image_0.png is the 2K BaseColor (Albedo) and Image_1.png is MetallicRoughness
    albedo_path = os.path.join(TEX_DIR, "Image_0.png")
    orm_path = os.path.join(TEX_DIR, "Image_1.png")
    if not os.path.exists(albedo_path):
        return

    tasks = []
    for src, name in ((albedo_path, "T_Cat3_Albedo"), (orm_path, "T_Cat3_ORM")):
        if os.path.exists(src):
            t = unreal.AssetImportTask()
            t.filename = src
            t.destination_path = DEST_DIR
            t.destination_name = name
            t.replace_existing = True
            t.automated = True
            t.save = True
            tasks.append(t)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(tasks)

    t_alb = unreal.EditorAssetLibrary.load_asset(f"{DEST_DIR}/T_Cat3_Albedo")
    t_orm = unreal.EditorAssetLibrary.load_asset(f"{DEST_DIR}/T_Cat3_ORM")
    if t_alb:
        t_alb.set_editor_property("srgb", True)
        unreal.EditorAssetLibrary.save_asset(t_alb.get_path_name())
    if t_orm:
        t_orm.set_editor_property("srgb", False)
        unreal.EditorAssetLibrary.save_asset(t_orm.get_path_name())

    mat_path = f"{DEST_DIR}/M_Cat3_PBR"
    if unreal.EditorAssetLibrary.does_asset_exist(mat_path):
        mat = unreal.EditorAssetLibrary.load_asset(mat_path)
        unreal.MaterialEditingLibrary.delete_all_material_expressions(mat)
    else:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            "M_Cat3_PBR", DEST_DIR, unreal.Material, unreal.MaterialFactoryNew()
        )
    mel = unreal.MaterialEditingLibrary
    if t_alb:
        s_a = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -420, -180)
        s_a.texture = t_alb
        s_a.sampler_type = unreal.MaterialSamplerType.SAMPLERTYPE_COLOR
        mel.connect_material_property(s_a, "", unreal.MaterialProperty.MP_BASE_COLOR)
    if t_orm:
        s_o = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -420, 120)
        s_o.texture = t_orm
        s_o.sampler_type = unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR
        # glTF MetallicRoughness texture: Green = Roughness, Blue = Metallic
        mel.connect_material_property(s_o, "G", unreal.MaterialProperty.MP_ROUGHNESS)
        mel.connect_material_property(s_o, "B", unreal.MaterialProperty.MP_METALLIC)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(mat_path)

    # Bind material to every slot on the SkeletalMesh
    mats = list(sk.get_editor_property("materials"))
    new_mats = []
    for slot in mats:
        slot.set_editor_property("material_interface", mat)
        new_mats.append(slot)
    sk.set_editor_property("materials", new_mats)
    unreal.EditorAssetLibrary.save_asset(sk.get_path_name())
    unreal.log(f"Bound PBR material {mat_path} to {sk.get_path_name()}")
    return mat


def import_skeletal_mesh():
    task = unreal.AssetImportTask()
    task.filename = FBX_PATH
    task.destination_path = DEST_DIR
    task.destination_name = "SK_Cat3_Counterbalance"
    task.replace_existing = True
    task.automated = True
    task.save = True

    opts = unreal.FbxImportUI()
    opts.import_mesh = True
    opts.import_as_skeletal = True
    opts.import_materials = True
    opts.import_textures = True
    opts.import_animations = False
    opts.create_physics_asset = True
    opts.mesh_type_to_import = unreal.FBXImportType.FBXIT_SKELETAL_MESH
    task.options = opts

    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])

    sk_path = f"{DEST_DIR}/SK_Cat3_Counterbalance"
    sk = unreal.EditorAssetLibrary.load_asset(sk_path)
    if not sk:
        # Interchange in UE 5.9 may name it after the mesh or file
        assets = unreal.EditorAssetLibrary.list_assets(DEST_DIR, recursive=False)
        for a in assets:
            loaded = unreal.EditorAssetLibrary.load_asset(a)
            if isinstance(loaded, unreal.SkeletalMesh):
                sk = loaded
                break
    if not sk:
        raise RuntimeError(f"Failed to load imported SkeletalMesh in {DEST_DIR}")

    skel = sk.skeleton
    unreal.log(f"Imported SkeletalMesh: {sk.get_path_name()} | Skeleton: {skel.get_path_name() if skel else 'None'}")
    return sk


def create_blueprint(name, parent_class):
    asset_path = f"{DEST_DIR}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(asset_path):
        return unreal.EditorAssetLibrary.load_asset(asset_path)
    factory = unreal.BlueprintFactory()
    factory.set_editor_property("parent_class", parent_class)
    bp = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        name, DEST_DIR, unreal.Blueprint, factory
    )
    unreal.EditorAssetLibrary.save_asset(asset_path)
    return bp


def configure_wheel_bp(name, radius_cm, width_cm, affected_by_engine, affected_by_steering, max_steer_deg):
    bp = create_blueprint(name, unreal.ChaosVehicleWheel)
    gen_cls = bp.generated_class()
    cdo = unreal.get_default_object(gen_cls)
    cdo.set_editor_property("wheel_radius", float(radius_cm))
    cdo.set_editor_property("wheel_width", float(width_cm))
    cdo.set_editor_property("affected_by_engine", bool(affected_by_engine))
    cdo.set_editor_property("affected_by_brake", True)
    cdo.set_editor_property("affected_by_handbrake", not affected_by_steering)
    cdo.set_editor_property("affected_by_steering", bool(affected_by_steering))
    cdo.set_editor_property("max_steer_angle", float(max_steer_deg))
    cdo.set_editor_property("suspension_max_raise", 4.0)
    cdo.set_editor_property("suspension_max_drop", 4.0)
    cdo.set_editor_property("friction_force_multiplier", 3.5)
    unreal.BlueprintEditorLibrary.compile_blueprint(bp)
    unreal.EditorAssetLibrary.save_asset(bp.get_path_name())
    return bp


def configure_forklift_bp(sk_mesh, pbr_mat, wheel_front_bp, wheel_rear_bp):
    bp = create_blueprint("BP_Cat3_Forklift", unreal.WheeledVehiclePawn)
    gen_cls = bp.generated_class()
    cdo = unreal.get_default_object(gen_cls)

    # Assign SkeletalMesh to the VehicleMesh component (use its 12 native multi-part PBR materials)
    mesh_comp = cdo.get_editor_property("mesh")
    mesh_comp.set_skeletal_mesh_asset(sk_mesh)
    mesh_comp.set_editor_property("override_materials", [])
    mesh_comp.set_simulate_physics(True)

    # Configure ChaosWheeledVehicleMovementComponent (electric 3PL counterbalance: 4000 kg, rear-wheel steer)
    move_comp = cdo.get_editor_property("vehicle_movement_component")
    if move_comp:
        move_comp.set_editor_property("mass", 4100.0)
        move_comp.set_editor_property("chassis_width", 115.0)
        move_comp.set_editor_property("chassis_height", 215.0)

        w_setups = []
        for bone_name, w_bp in (
            ("Wheel_FL", wheel_front_bp),
            ("Wheel_FR", wheel_front_bp),
            ("Wheel_RL", wheel_rear_bp),
            ("Wheel_RR", wheel_rear_bp),
        ):
            ws = unreal.ChaosWheelSetup()
            ws.set_editor_property("wheel_class", w_bp.generated_class())
            ws.set_editor_property("bone_name", unreal.Name(bone_name))
            w_setups.append(ws)
        move_comp.set_editor_property("wheel_setups", w_setups)

    unreal.BlueprintEditorLibrary.compile_blueprint(bp)
    unreal.EditorAssetLibrary.save_asset(bp.get_path_name())
    unreal.log(f"Compiled & saved Chaos Vehicle Blueprint: {bp.get_path_name()}")
    return bp


def spawn_in_warehouse(forklift_bp):
    sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for a in list(sub.get_all_level_actors()):
        if a.get_actor_label() == "Forklift_Cat3_Aisle10":
            sub.destroy_actor(a)

    aisle10_x = 700.0 + ((20 - 1) / 2.0 - 9) * 660.0  # 1030 cm
    actor = sub.spawn_actor_from_object(
        forklift_bp,
        unreal.Vector(aisle10_x, -2750.0, 2.0),
        unreal.Rotator(roll=0.0, pitch=0.0, yaw=90.0),
    )
    actor.set_actor_label("Forklift_Cat3_Aisle10")
    actor.set_folder_path("Warehouse/Vehicles")

    # Aim editor viewport nicely at the forklift in 3/4 view
    unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(
        unreal.Vector(aisle10_x - 320.0, -3120.0, 210.0),
        unreal.Rotator(roll=0.0, pitch=-16.0, yaw=46.0),
    )
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
    unreal.log("Spawned Forklift_Cat3_Aisle10 in L_Warehouse3PL and saved level!")


STUDIO_PBR_PALETTE = {
    "M_Cat3_OrangePaint": ((0.76, 0.21, 0.05), 0.28, 0.18, None),
    "M_Cat3_Charcoal": ((0.14, 0.16, 0.18), 0.42, 0.30, None),
    "M_Cat3_DarkSteel": ((0.045, 0.050, 0.056), 0.36, 0.58, None),
    "M_Cat3_CastIron": ((0.18, 0.20, 0.22), 0.58, 0.45, None),
    "M_Cat3_Chrome": ((0.88, 0.90, 0.92), 0.08, 1.0, None),
    "M_Cat3_TireRubber": ((0.025, 0.027, 0.030), 0.80, 0.02, None),
    "M_Cat3_WheelRim": ((0.075, 0.082, 0.092), 0.34, 0.65, None),
    "M_Cat3_SeatVinyl": ((0.042, 0.045, 0.050), 0.62, 0.02, None),
    "M_Cat3_Glass": ((0.75, 0.85, 0.92), 0.06, 0.15, None),
    "M_Cat3_HeadlightLED": ((0.96, 0.98, 1.0), 0.12, 0.0, (4.5, 4.4, 4.2)),
    "M_Cat3_TailRed": ((0.80, 0.04, 0.02), 0.18, 0.0, (2.2, 0.08, 0.04)),
    "M_Cat3_TailAmber": ((0.94, 0.48, 0.02), 0.18, 0.0, (2.6, 1.1, 0.05)),
    "M_Cat3_MirrorGlass": ((0.88, 0.91, 0.94), 0.04, 0.98, None),
}


def make_ue5_pbr_mat(name, base_color, roughness, metallic, emissive=None):
    mat_path = f"{DEST_DIR}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(mat_path):
        mat = unreal.EditorAssetLibrary.load_asset(mat_path)
        unreal.MaterialEditingLibrary.delete_all_material_expressions(mat)
    else:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            name, DEST_DIR, unreal.Material, unreal.MaterialFactoryNew()
        )
    mel = unreal.MaterialEditingLibrary
    col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -380, -140)
    col.constant = unreal.LinearColor(base_color[0], base_color[1], base_color[2], 1.0)
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)
    r = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -380, 40)
    r.r = float(roughness)
    mel.connect_material_property(r, "", unreal.MaterialProperty.MP_ROUGHNESS)
    m = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -380, 120)
    m.r = float(metallic)
    mel.connect_material_property(m, "", unreal.MaterialProperty.MP_METALLIC)
    if emissive is not None:
        e = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -380, 220)
        e.constant = unreal.LinearColor(emissive[0], emissive[1], emissive[2], 1.0)
        mel.connect_material_property(e, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(mat_path)
    return mat


def bind_studio_pbr_materials(sk):
    built = {k: make_ue5_pbr_mat(k, *v) for k, v in STUDIO_PBR_PALETTE.items()}
    mats = list(sk.get_editor_property("materials"))
    new_mats = []
    bound = 0
    for slot in mats:
        sname = str(slot.get_editor_property("material_slot_name"))
        if sname in built:
            slot.set_editor_property("material_interface", built[sname])
            bound += 1
        new_mats.append(slot)
    sk.set_editor_property("materials", new_mats)
    unreal.EditorAssetLibrary.save_asset(sk.get_path_name())
    unreal.log(f"Bound {bound}/{len(mats)} native UE5 studio PBR materials to {sk.get_path_name()}")


def main():
    sk = import_skeletal_mesh()
    bind_studio_pbr_materials(sk)
    w_front = configure_wheel_bp("BP_Wheel_Cat3_Front", 30.0, 23.0, True, False, 0.0)
    w_rear = configure_wheel_bp("BP_Wheel_Cat3_Rear", 23.5, 17.5, False, True, 72.0)
    bp = configure_forklift_bp(sk, None, w_front, w_rear)
    spawn_in_warehouse(bp)


if __name__ == "__main__":
    main()
