"""
UE 5.9 Editor Python Script — Import PBR Texture Sets, Upgrade Warehouse Materials
to Real Albedo+Normal+Roughness PBR, and Add 3PL Floor Safety Markings & Dock Doors.
Run remotely via:
  python ue5/Scripts/ue5_remote.py file ue5/Scripts/apply_pbr_and_markings.py
"""

import glob
import os
import unreal

RAW_TEX_DIR = r"e:\Dev\Projects\active\caces-simulator\ue5\RawTextures"
M = 100.0
HALL_W = 152.0 * M
HALL_L = 82.0 * M
AISLE_COUNT = 20
AISLE_PITCH = 6.6 * M


def import_all_textures():
    """Import all PNGs from ue5/RawTextures/ into /Game/Textures/ with proper SRGB & NormalMap settings."""
    tasks = []
    pngs = sorted(glob.glob(os.path.join(RAW_TEX_DIR, "*.png")))
    for path in pngs:
        task = unreal.AssetImportTask()
        task.filename = path
        task.destination_path = "/Game/Textures"
        task.destination_name = os.path.splitext(os.path.basename(path))[0]
        task.replace_existing = True
        task.automated = True
        task.save = True
        tasks.append(task)

    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(tasks)

    loaded = {}
    for path in pngs:
        name = os.path.splitext(os.path.basename(path))[0]
        asset_path = f"/Game/Textures/{name}"
        tex = unreal.EditorAssetLibrary.load_asset(asset_path)
        if not tex:
            unreal.log_warning(f"Failed to load imported texture {asset_path}")
            continue
        if name.endswith("_N"):
            tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
            tex.set_editor_property("srgb", False)
        elif name.endswith("_R"):
            tex.set_editor_property("srgb", False)
        else:
            tex.set_editor_property("srgb", True)
        unreal.EditorAssetLibrary.save_asset(asset_path)
        loaded[name] = tex
    unreal.log(f"Imported & configured {len(loaded)} PBR textures in /Game/Textures.")
    return loaded


def build_textured_pbr_material(
    mat_name,
    tex_d,
    tex_n,
    tex_r,
    tile_u=1.0,
    tile_v=1.0,
    tint=None,
    metallic=0.0,
    rough_mult=1.0,
):
    pkg = "/Game/Materials"
    asset_path = f"{pkg}/{mat_name}"
    if unreal.EditorAssetLibrary.does_asset_exist(asset_path):
        mat = unreal.EditorAssetLibrary.load_asset(asset_path)
        unreal.MaterialEditingLibrary.delete_all_material_expressions(mat)
    else:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            mat_name, pkg, unreal.Material, unreal.MaterialFactoryNew()
        )

    mel = unreal.MaterialEditingLibrary

    # Shared TexCoord node
    uv = mel.create_material_expression(mat, unreal.MaterialExpressionTextureCoordinate, -760, 0)
    uv.set_editor_property("u_tiling", float(tile_u))
    uv.set_editor_property("v_tiling", float(tile_v))

    # Albedo / BaseColor
    s_d = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -480, -220)
    s_d.texture = tex_d
    s_d.sampler_type = unreal.MaterialSamplerType.SAMPLERTYPE_COLOR
    mel.connect_material_expressions(uv, "", s_d, "UVs")

    if tint is not None:
        c_tint = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -480, -400)
        c_tint.constant = unreal.LinearColor(tint[0], tint[1], tint[2], 1.0)
        mul = mel.create_material_expression(mat, unreal.MaterialExpressionMultiply, -200, -240)
        mel.connect_material_expressions(s_d, "", mul, "A")
        mel.connect_material_expressions(c_tint, "", mul, "B")
        mel.connect_material_property(mul, "", unreal.MaterialProperty.MP_BASE_COLOR)
    else:
        mel.connect_material_property(s_d, "", unreal.MaterialProperty.MP_BASE_COLOR)

    # Roughness
    s_r = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -480, 40)
    s_r.texture = tex_r
    s_r.sampler_type = unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR
    mel.connect_material_expressions(uv, "", s_r, "UVs")
    if abs(rough_mult - 1.0) > 0.01:
        r_const = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -480, 220)
        r_const.r = float(rough_mult)
        r_mul = mel.create_material_expression(mat, unreal.MaterialExpressionMultiply, -200, 60)
        mel.connect_material_expressions(s_r, "R", r_mul, "A")
        mel.connect_material_expressions(r_const, "", r_mul, "B")
        mel.connect_material_property(r_mul, "", unreal.MaterialProperty.MP_ROUGHNESS)
    else:
        mel.connect_material_property(s_r, "R", unreal.MaterialProperty.MP_ROUGHNESS)

    # Metallic
    m_node = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -220, 200)
    m_node.r = float(metallic)
    mel.connect_material_property(m_node, "", unreal.MaterialProperty.MP_METALLIC)

    # Normal
    s_n = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -480, 320)
    s_n.texture = tex_n
    s_n.sampler_type = unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL
    mel.connect_material_expressions(uv, "", s_n, "UVs")
    mel.connect_material_property(s_n, "", unreal.MaterialProperty.MP_NORMAL)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(asset_path)
    return mat


def make_flat_paint_material(name, color, roughness=0.55):
    pkg = "/Game/Materials"
    asset_path = f"{pkg}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(asset_path):
        return unreal.EditorAssetLibrary.load_asset(asset_path)
    mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        name, pkg, unreal.Material, unreal.MaterialFactoryNew()
    )
    mel = unreal.MaterialEditingLibrary
    col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, -100)
    col.constant = unreal.LinearColor(color[0], color[1], color[2], 1.0)
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)
    r_node = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 80)
    r_node.r = float(roughness)
    mel.connect_material_property(r_node, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(asset_path)
    return mat


def add_3pl_markings_and_docks():
    """Spawn crisp 3PL floor safety lines, pedestrian walkways, and dock rubber bumpers (zero duplicates)."""
    sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    # Remove any previous markings so re-runs stay clean
    for a in list(sub.get_all_level_actors()):
        if a.get_actor_label().startswith(("Mark_", "DockBumper_", "DockDoor_")):
            sub.destroy_actor(a)

    cube = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")
    m_yellow = make_flat_paint_material("M_Safety_YellowLine", (0.92, 0.68, 0.04), roughness=0.45)
    m_white = make_flat_paint_material("M_Safety_WhiteLine", (0.88, 0.90, 0.92), roughness=0.48)
    m_ped_green = make_flat_paint_material("M_Pedestrian_Green", (0.04, 0.32, 0.14), roughness=0.58)
    m_rubber = make_flat_paint_material("M_Dock_RubberBlack", (0.03, 0.035, 0.04), roughness=0.78)
    m_door = make_flat_paint_material("M_Dock_SectionalDoor", (0.28, 0.31, 0.35), roughness=0.42)

    def spawn_strip(label, loc, size, mat):
        a = sub.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(*loc), unreal.Rotator(0, 0, 0))
        a.set_actor_label(label)
        a.set_folder_path("Warehouse/Markings")
        smc = a.static_mesh_component
        smc.set_static_mesh(cube)
        smc.set_material(0, mat)
        smc.set_cast_shadow(False)
        smc.set_editor_property("affect_distance_field_lighting", False)
        a.set_actor_scale3d(unreal.Vector(size[0] / 100.0, size[1] / 100.0, size[2] / 100.0))
        return a

    # North & South pedestrian green walkways + crisp white borders
    spawn_strip("Mark_Pedestrian_South", (0.0, -25.5 * M, 0.5), (144.0 * M, 1.8 * M, 0.6), m_ped_green)
    spawn_strip("Mark_Pedestrian_South_EdgeN", (0.0, -24.55 * M, 0.6), (144.0 * M, 0.12 * M, 0.6), m_white)
    spawn_strip("Mark_Pedestrian_South_EdgeS", (0.0, -26.45 * M, 0.6), (144.0 * M, 0.12 * M, 0.6), m_white)

    spawn_strip("Mark_Pedestrian_North", (0.0, 26.2 * M, 0.5), (144.0 * M, 1.8 * M, 0.6), m_ped_green)
    spawn_strip("Mark_Pedestrian_North_EdgeN", (0.0, 27.15 * M, 0.6), (144.0 * M, 0.12 * M, 0.6), m_white)
    spawn_strip("Mark_Pedestrian_North_EdgeS", (0.0, 25.25 * M, 0.6), (144.0 * M, 0.12 * M, 0.6), m_white)

    # Central cross-aisle tunnel yellow safety guide lines
    spawn_strip("Mark_Tunnel_LineN", (7.0 * M, 2.4 * M, 0.6), (134.0 * M, 0.14 * M, 0.6), m_yellow)
    spawn_strip("Mark_Tunnel_LineS", (7.0 * M, -0.4 * M, 0.6), (134.0 * M, 0.14 * M, 0.6), m_yellow)

    # Dock staging yellow bay outlines & rubber bumpers along south wall
    centre_x = 7.0 * M
    south_y = -HALL_L / 2.0
    for i in (0, 1, 3, 4, 6, 8):
        dx = centre_x + (4.5 - i) * 13.0 * M
        # Yellow staging lane lines on floor
        for s in (-1, 1):
            spawn_strip(f"Mark_DockLane_{i+1:02d}_{s}", (dx + s * 165.0, south_y + 420.0, 0.6), (14.0, 760.0, 0.6), m_yellow)
            # Heavy black rubber dock bumpers flanking the dock opening
            spawn_strip(f"DockBumper_{i+1:02d}_{s}", (dx + s * 138.0, south_y + 24.0, 130.0), (24.0, 26.0, 260.0), m_rubber)
        # Rolled-up sectional door lintel above dock opening
        spawn_strip(f"DockDoor_{i+1:02d}_Lintel", (dx, south_y + 22.0, 320.0), (290.0, 22.0, 55.0), m_door)

    unreal.log("Added 3PL safety walkways, tunnel guide lines, and dock bumpers/doors.")


def main():
    tex = import_all_textures()

    # Upgrade existing warehouse materials in-place (every actor & ISM updates automatically!)
    build_textured_pbr_material(
        "M_Concrete_Polished",
        tex["T_Concrete_D"], tex["T_Concrete_N"], tex["T_Concrete_R"],
        tile_u=30.0, tile_v=16.0, metallic=0.03, rough_mult=1.05,
    )
    build_textured_pbr_material(
        "M_Wall_Industrial",
        tex["T_WallCladding_D"], tex["T_WallCladding_N"], tex["T_WallCladding_R"],
        tile_u=28.0, tile_v=2.0, metallic=0.18, rough_mult=1.0,
    )
    build_textured_pbr_material(
        "M_Cardboard",
        tex["T_Cardboard_D"], tex["T_Cardboard_N"], tex["T_Cardboard_R"],
        tile_u=1.0, tile_v=1.0, metallic=0.0, rough_mult=1.0,
    )
    build_textured_pbr_material(
        "M_Wood_Pallet",
        tex["T_WoodPallet_D"], tex["T_WoodPallet_N"], tex["T_WoodPallet_R"],
        tile_u=1.0, tile_v=1.0, metallic=0.0, rough_mult=1.0,
    )
    build_textured_pbr_material(
        "M_Rack_Blue",
        tex["T_RackMetal_D"], tex["T_RackMetal_N"], tex["T_RackMetal_R"],
        tile_u=1.0, tile_v=4.0, tint=(0.04, 0.16, 0.48), metallic=0.45, rough_mult=0.95,
    )
    build_textured_pbr_material(
        "M_Rack_Orange",
        tex["T_RackMetal_D"], tex["T_RackMetal_N"], tex["T_RackMetal_R"],
        tile_u=2.0, tile_v=1.0, tint=(0.90, 0.27, 0.03), metallic=0.35, rough_mult=0.95,
    )
    build_textured_pbr_material(
        "M_Guard_Yellow",
        tex["T_RackMetal_D"], tex["T_RackMetal_N"], tex["T_RackMetal_R"],
        tile_u=1.0, tile_v=1.0, tint=(0.94, 0.66, 0.03), metallic=0.25, rough_mult=1.0,
    )

    add_3pl_markings_and_docks()
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
    unreal.log("Photorealistic PBR materials & 3PL markings applied and saved!")


if __name__ == "__main__":
    main()
