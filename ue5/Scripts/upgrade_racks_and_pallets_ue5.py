"""
UE 5.9 Editor Python Script — Real 3D EUR Pallets, 9.2m 6-Level Z-Braced Racks,
Aisle Number Signage (01..20) + Alternating One-Way Blue/Red Signs & Orange End Guards.
Matches real 3PL warehouse reference photos while keeping 6GB VRAM budget super fast.
"""

import os
import random
import unreal

PROPS_DIR = r"e:\Dev\Projects\active\caces-simulator\ue5\Assets\Props"
DEST_MESHES = "/Game/Meshes/Warehouse"

M = 100.0
AISLE_COUNT = 20
AISLE_PITCH = 6.6 * M
BAYS = 15
BAY_PITCH = 2.8 * M
BAY_WIDTH = 2.7 * M
RACK_OFFSET = 2.65 * M
LEVELS_CM = [0.0, 150.0, 300.0, 450.0, 600.0, 750.0]  # 6 levels up to 9.2m!
TUNNEL_BAY = 7
CENTRE_X = 7.0 * M
CENTRE_Y = 1.0 * M


def actor_subsys():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def load_cube():
    return unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")


def import_static_mesh(fbx_name, asset_name):
    src = os.path.join(PROPS_DIR, fbx_name)
    task = unreal.AssetImportTask()
    task.filename = src
    task.destination_path = DEST_MESHES
    task.destination_name = asset_name
    task.replace_existing = True
    task.automated = True
    task.save = True

    opts = unreal.FbxImportUI()
    opts.import_mesh = True
    opts.import_as_skeletal = False
    opts.import_materials = False
    opts.import_textures = False
    opts.mesh_type_to_import = unreal.FBXImportType.FBXIT_STATIC_MESH
    opts.static_mesh_import_data.combine_meshes = True
    task.options = opts

    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    sm = unreal.EditorAssetLibrary.load_asset(f"{DEST_MESHES}/{asset_name}")
    if not sm:
        raise RuntimeError(f"Failed to import {asset_name} from {src}")
    return sm


def make_mat(name, color, roughness=0.5, metallic=0.0):
    path = f"/Game/Materials/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.EditorAssetLibrary.load_asset(path)
    mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        name, "/Game/Materials", unreal.Material, unreal.MaterialFactoryNew()
    )
    mel = unreal.MaterialEditingLibrary
    c = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, -100)
    c.constant = unreal.LinearColor(color[0], color[1], color[2], 1.0)
    mel.connect_material_property(c, "", unreal.MaterialProperty.MP_BASE_COLOR)
    r = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 60)
    r.r = float(roughness)
    mel.connect_material_property(r, "", unreal.MaterialProperty.MP_ROUGHNESS)
    m = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 140)
    m.r = float(metallic)
    mel.connect_material_property(m, "", unreal.MaterialProperty.MP_METALLIC)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    return mat


def spawn_ism_mesh(label, folder, static_mesh, mat_list, transforms, affect_lumen=False, cast_shadow=True):
    sub = actor_subsys()
    for a in list(sub.get_all_level_actors()):
        if a.get_actor_label() == label:
            sub.destroy_actor(a)
    actor = sub.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
    actor.set_actor_label(label)
    actor.set_folder_path(folder)
    sds = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
    root_h = sds.k2_gather_subobject_data_for_instance(actor)[0]
    sub_h, _ = sds.add_new_subobject(
        unreal.AddNewSubobjectParams(
            parent_handle=root_h,
            new_class=unreal.InstancedStaticMeshComponent,
            blueprint_context=None,
        )
    )
    ism = unreal.SubobjectDataBlueprintFunctionLibrary.get_associated_object(
        unreal.SubobjectDataBlueprintFunctionLibrary.get_data(sub_h)
    )
    ism.set_static_mesh(static_mesh)
    for idx, mat in enumerate(mat_list):
        if mat:
            ism.set_material(idx, mat)
    ism.set_cast_shadow(cast_shadow)
    ism.set_editor_property("affect_distance_field_lighting", affect_lumen)
    tfs = [
        unreal.Transform(location=unreal.Vector(*loc), rotation=unreal.Rotator(0, 0, 0), scale=unreal.Vector(*sc))
        for loc, sc in transforms
    ]
    ism.add_instances(tfs, False, True)
    return actor


def raise_hall_ceiling_for_9m_racks():
    """Raise roof deck, walls, trusses and high-bay lights from 10m to 11.6m to clear 9.2m 6-level racks."""
    sub = actor_subsys()
    for a in sub.get_all_level_actors():
        lbl = a.get_actor_label()
        if lbl == "SM_Roof_Deck":
            a.set_actor_location(unreal.Vector(0, 0, 1180.0), False, False)
        elif lbl in ("SM_Wall_North", "SM_Wall_East", "SM_Wall_West"):
            loc = a.get_actor_location()
            sc = a.get_actor_scale3d()
            a.set_actor_location(unreal.Vector(loc.x, loc.y, 580.0), False, False)
            a.set_actor_scale3d(unreal.Vector(sc.x, sc.y, 11.6))
        elif lbl == "SM_Wall_South_Header":
            a.set_actor_location(unreal.Vector(0, -4100.0, 730.0), False, False)
            a.set_actor_scale3d(unreal.Vector(152.0, 0.4, 8.6))
        elif lbl == "ISM_Roof_SteelTrusses":
            a.set_actor_location(unreal.Vector(0, 0, 160.0), False, False)
        elif lbl == "ISM_HighBay_LED_Strips":
            a.set_actor_location(unreal.Vector(0, 0, 160.0), False, False)
        elif lbl.startswith("HighBayFill_"):
            loc = a.get_actor_location()
            a.set_actor_location(unreal.Vector(loc.x, loc.y, 1025.0), False, False)
        elif lbl == "ISM_Struct_WallColumns_Blue":
            sc = a.get_actor_scale3d()
            a.set_actor_scale3d(unreal.Vector(sc.x, sc.y, 1.16))


def rebuild_racks_pallets_and_signage(sm_pallet, sm_frame):
    sub = actor_subsys()
    # Clean old cube-based racks/pallets and old aisle signs
    old_prefixes = (
        "ISM_Rack_Uprights_Blue",
        "ISM_Rack_Beams_Orange",
        "ISM_Rack_Guards_Yellow",
        "ISM_Stock_Pallets",
        "ISM_Stock_Cartons",
        "AisleSign_",
        "ISM_Sign_",
        "ISM_RackEnd_OrangeRail",
    )
    for a in list(sub.get_all_level_actors()):
        if a.get_actor_label().startswith(old_prefixes):
            sub.destroy_actor(a)

    m_blue = unreal.EditorAssetLibrary.load_asset("/Game/Materials/M_Rack_Blue")
    m_orange = unreal.EditorAssetLibrary.load_asset("/Game/Materials/M_Rack_Orange")
    m_galv = unreal.EditorAssetLibrary.load_asset("/Game/Materials/M_Tunnel_GalvGrating") or make_mat("M_Rack_Galvanized", (0.58, 0.62, 0.66), 0.38, 0.80)
    m_wood = unreal.EditorAssetLibrary.load_asset("/Game/Materials/M_Wood_Pallet")
    m_card = unreal.EditorAssetLibrary.load_asset("/Game/Materials/M_Cardboard")
    m_white = make_mat("M_Sign_WhitePlate", (0.94, 0.95, 0.96), 0.45, 0.05)
    m_sign_blue = make_mat("M_Sign_OneWayBlue", (0.04, 0.25, 0.72), 0.35, 0.1)
    m_sign_red = make_mat("M_Sign_NoEntryRed", (0.78, 0.05, 0.04), 0.35, 0.1)

    rng = random.Random(2026)
    half_row = (BAYS * BAY_PITCH) / 2.0

    frames, beams, end_rails, pallets, cartons = [], [], [], [], []
    sign_plates, sign_blues, sign_reds, sign_bars = [], [], [], []
    fill_rates = [0.92, 0.90, 0.84, 0.78, 0.70, 0.62]

    for aisle in range(AISLE_COUNT):
        ax = CENTRE_X + ((AISLE_COUNT - 1) / 2.0 - aisle) * AISLE_PITCH
        aisle_num = aisle + 1

        # Aisle number sign + alternating one-way sign at South & North ends (matching reference photo!)
        for end_dir, end_y, yaw in ((-1, CENTRE_Y - half_row - 12.0, -90.0), (1, CENTRE_Y + half_row + 12.0, 90.0)):
            sx = ax + RACK_OFFSET  # mounted on right rack end upright
            # White square number plate (42x42 cm) at Z = 310 cm
            sign_plates.append(((sx, end_y, 310.0), (0.42, 0.03, 0.42)))
            # Crisp 3D text number ("01".."20")
            txt = sub.spawn_actor_from_class(
                unreal.TextRenderActor,
                unreal.Vector(sx, end_y + end_dir * 3.0, 310.0),
                unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw),
            )
            txt.set_actor_label(f"AisleSign_{aisle_num:02d}_{'S' if end_dir < 0 else 'N'}")
            txt.set_folder_path("Warehouse/Signage")
            tc = txt.text_render
            tc.set_text(f"{aisle_num:02d}")
            tc.set_world_size(28.0)
            tc.set_horizontal_alignment(unreal.HorizTextAligment.EHTA_CENTER)
            tc.set_vertical_alignment(unreal.VerticalTextAligment.EVRTA_TEXT_CENTER)
            tc.set_text_render_color(unreal.Color(15, 18, 22, 255))

            # Alternating one-way traffic sign right underneath at Z = 255 cm
            is_entry = (aisle % 2 == 0) if end_dir < 0 else (aisle % 2 == 1)
            sign_plates.append(((sx, end_y, 255.0), (0.36, 0.03, 0.36)))
            if is_entry:
                sign_blues.append(((sx, end_y + end_dir * 2.2, 255.0), (0.28, 0.02, 0.28)))
            else:
                sign_reds.append(((sx, end_y + end_dir * 2.2, 255.0), (0.28, 0.02, 0.28)))
                sign_bars.append(((sx, end_y + end_dir * 3.6, 255.0), (0.20, 0.015, 0.06)))

        for side in (-1, 1):
            rx = ax + side * RACK_OFFSET
            # Double orange steel rack-end guard rails (matching reference photo!)
            for end in (-1, 1):
                ey = CENTRE_Y + end * (half_row + 18.0)
                end_rails.append(((rx, ey, 18.0), (1.16, 0.12, 0.12)))
                end_rails.append(((rx, ey, 42.0), (1.16, 0.12, 0.12)))
                for gx in (-54.0, 54.0):
                    end_rails.append(((rx + gx, ey, 28.0), (0.14, 0.14, 0.56)))

            # Real 9.2m Z-braced rack frames!
            for idx in range(BAYS + 1):
                uy = CENTRE_Y + (idx - BAYS / 2.0) * BAY_PITCH
                frames.append(((rx, uy, 0.0), (1.0, 1.0, 1.0)))

            # 6 levels of orange beams, real 3D EUR pallets & varied carton stacks
            for bay in range(BAYS):
                by = CENTRE_Y + (bay - (BAYS - 1) / 2.0) * BAY_PITCH
                for lvl_i, lvl_z in enumerate(LEVELS_CM):
                    if bay == TUNNEL_BAY and lvl_i <= 1:
                        continue
                    if lvl_i > 0:
                        for bx_off in (-47.0, 47.0):
                            beams.append(((rx + bx_off, by, lvl_z - 5.5), (0.06, BAY_WIDTH / 100.0, 0.11)))
                    for place in range(3):
                        if rng.random() > fill_rates[lvl_i]:
                            continue
                        py = by + (place - 1) * 90.0
                        # Real 3D EUR/EPAL pallet (grounded at lvl_z, 120x80x14.4cm!)
                        pallets.append(((rx, py, lvl_z), (1.0, 1.0, 1.0)))
                        layers = rng.choice((2, 3, 4))
                        ch = layers * 26.0
                        cartons.append(((rx, py, lvl_z + 14.4 + ch / 2.0), (1.14, 0.76, ch / 100.0)))

    cube = load_cube()
    spawn_ism_mesh("ISM_RackFrames_9m_ZBraced", "Warehouse/Racks", sm_frame, [m_blue, m_galv], frames, affect_lumen=False, cast_shadow=True)
    spawn_ism_mesh("ISM_Rack_Beams_Orange", "Warehouse/Racks", cube, [m_orange], beams, affect_lumen=False, cast_shadow=False)
    spawn_ism_mesh("ISM_RackEnd_OrangeRail", "Warehouse/Racks", cube, [m_orange], end_rails, affect_lumen=False, cast_shadow=True)
    spawn_ism_mesh("ISM_Stock_EuroPallets_3D", "Warehouse/Stock", sm_pallet, [m_wood], pallets, affect_lumen=False, cast_shadow=False)
    spawn_ism_mesh("ISM_Stock_Cartons", "Warehouse/Stock", cube, [m_card], cartons, affect_lumen=True, cast_shadow=True)

    spawn_ism_mesh("ISM_Sign_Plates", "Warehouse/Signage", cube, [m_white], sign_plates, affect_lumen=False, cast_shadow=False)
    spawn_ism_mesh("ISM_Sign_BlueEntry", "Warehouse/Signage", cube, [m_sign_blue], sign_blues, affect_lumen=False, cast_shadow=False)
    spawn_ism_mesh("ISM_Sign_RedNoEntry", "Warehouse/Signage", cube, [m_sign_red], sign_reds, affect_lumen=False, cast_shadow=False)
    spawn_ism_mesh("ISM_Sign_WhiteBar", "Warehouse/Signage", cube, [m_white], sign_bars, affect_lumen=False, cast_shadow=False)

    unreal.log(f"Upgraded to {len(frames)} 9.2m Z-braced rack frames, {len(pallets)} real 3D EUR pallets, and 40 aisle signs!")


def main():
    sm_pallet = import_static_mesh("SM_EuroPallet_3D.fbx", "SM_EuroPallet_3D")
    sm_frame = import_static_mesh("SM_RackFrame_9m.fbx", "SM_RackFrame_9m")
    raise_hall_ceiling_for_9m_racks()
    rebuild_racks_pallets_and_signage(sm_pallet, sm_frame)
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
    unreal.log("Warehouse upgraded with 9.2m Z-braced racks, real 3D EUR pallets & aisle signage!")


if __name__ == "__main__":
    main()
