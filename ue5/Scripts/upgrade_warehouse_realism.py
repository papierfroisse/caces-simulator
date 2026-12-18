"""
UE 5.9 Editor Python Script — Real-World 3PL Warehouse Realism Pass
Directly inspired by real warehouse & dock reference photos:
  - Interior south docks: blue hydraulic dock levelers, raised white sectional doors with slats,
    yellow/black striped bollards, red/green dock-lock safety lights, structural blue wall columns,
    and staged pallets (white-wrapped, black-wrapped, wood crates) in front of docks.
  - Roof steel I-beam trusses spanning the 152m hall (single ISM draw call, affect_lumen=False).
  - Central cross-aisle tunnel anti-fall galvanized grating overhead + orange low rack guard rails.
"""

import random
import unreal

M = 100.0
HALL_W = 152.0 * M
HALL_L = 82.0 * M
HALL_H = 10.0 * M
AISLE_COUNT = 20
AISLE_PITCH = 6.6 * M
CENTRE_X = 7.0 * M
SOUTH_Y = -HALL_L / 2.0


def actor_subsys():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def load_cube():
    return unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")


def make_mat(name, color, roughness=0.5, metallic=0.0, emissive=None):
    pkg = "/Game/Materials"
    asset_path = f"{pkg}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(asset_path):
        return unreal.EditorAssetLibrary.load_asset(asset_path)
    mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        name, pkg, unreal.Material, unreal.MaterialFactoryNew()
    )
    mel = unreal.MaterialEditingLibrary
    col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, -140)
    col.constant = unreal.LinearColor(color[0], color[1], color[2], 1.0)
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)
    r = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 40)
    r.r = float(roughness)
    mel.connect_material_property(r, "", unreal.MaterialProperty.MP_ROUGHNESS)
    m = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 120)
    m.r = float(metallic)
    mel.connect_material_property(m, "", unreal.MaterialProperty.MP_METALLIC)
    if emissive is not None:
        e = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, 220)
        e.constant = unreal.LinearColor(emissive[0], emissive[1], emissive[2], 1.0)
        mel.connect_material_property(e, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(asset_path)
    return mat


def spawn_ism(label, folder, mat, transforms, cast_shadow=True):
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
    ism.set_static_mesh(load_cube())
    ism.set_material(0, mat)
    ism.set_cast_shadow(cast_shadow)
    ism.set_editor_property("affect_distance_field_lighting", False)
    tfs = [
        unreal.Transform(location=unreal.Vector(*loc), rotation=unreal.Rotator(0, 0, 0), scale=unreal.Vector(*sc))
        for loc, sc in transforms
    ]
    ism.add_instances(tfs, False, True)
    return actor


def build_realistic_docks():
    m_leveler_blue = make_mat("M_Dock_LevelerBlue", (0.04, 0.24, 0.62), roughness=0.42, metallic=0.45)
    m_door_white = make_mat("M_Dock_WhitePanel", (0.86, 0.87, 0.88), roughness=0.38, metallic=0.12)
    m_door_frame = make_mat("M_Dock_DarkFrame", (0.07, 0.08, 0.09), roughness=0.55, metallic=0.40)
    m_col_blue = make_mat("M_Struct_BlueColumn", (0.04, 0.17, 0.46), roughness=0.45, metallic=0.50)
    m_bollard_y = make_mat("M_Bollard_Yellow", (0.94, 0.72, 0.02), roughness=0.38, metallic=0.25)
    m_bollard_b = make_mat("M_Bollard_Black", (0.03, 0.03, 0.035), roughness=0.55, metallic=0.20)
    m_light_red = make_mat("M_DockLight_Red", (0.9, 0.04, 0.02), roughness=0.2, emissive=(3.5, 0.15, 0.08))
    m_light_green = make_mat("M_DockLight_Green", (0.04, 0.85, 0.15), roughness=0.2, emissive=(0.12, 3.2, 0.35))
    m_wrap_white = make_mat("M_PalletWrap_White", (0.88, 0.90, 0.92), roughness=0.24, metallic=0.02)
    m_wrap_black = make_mat("M_PalletWrap_Black", (0.04, 0.045, 0.05), roughness=0.22, metallic=0.05)
    m_wood = unreal.EditorAssetLibrary.load_asset("/Game/Materials/M_Wood_Pallet") or make_mat("M_Crate_Wood", (0.62, 0.48, 0.28), roughness=0.82)

    levelers, white_doors, dark_frames, blue_cols = [], [], [], []
    bollard_y, bollard_b, lights_r, lights_g = [], [], [], []
    wrap_w, wrap_b, crates, wall_fillers = [], [], [], []

    open_docks = {0, 1, 3, 4, 6, 8}
    rng = random.Random(3030)

    # Lower south wall concrete/cladding fillers between dock bays (0..310 cm) so no exterior gap shows between trailers
    m_wall_low = make_mat("M_Dock_LowerWall", (0.48, 0.50, 0.52), roughness=0.78, metallic=0.05)
    for i in range(11):
        # Pier centered between bay i-1 and bay i (bay spacing = 1300 cm, dock opening = 290 cm -> pier width = 1010 cm)
        pier_x = CENTRE_X + (5.0 - i) * 13.0 * M
        wall_fillers.append(((pier_x, SOUTH_Y, 155.0), (10.1, 0.42, 3.10)))
    # Side wall extensions to the East/West edges of the 152m hall
    wall_fillers.append(((CENTRE_X + 68.0 * M, SOUTH_Y, 155.0), (10.0, 0.42, 3.10)))
    wall_fillers.append(((CENTRE_X - 71.0 * M, SOUTH_Y, 155.0), (16.0, 0.42, 3.10)))
    spawn_ism("ISM_Dock_LowerWallFillers", "Warehouse/DocksRealism", m_wall_low, wall_fillers, cast_shadow=True)

    for i in range(10):
        dx = CENTRE_X + (4.5 - i) * 13.0 * M
        # Structural blue I-columns between docks (matching reference photo 4)
        blue_cols.append(((dx + 6.5 * M, SOUTH_Y + 32.0, HALL_H / 2.0), (0.36, 0.36, HALL_H / 100.0)))

        # Yellow/black striped safety bollards flanking every dock bay
        for s in (-1, 1):
            bx = dx + s * 172.0
            by = SOUTH_Y + 46.0
            for seg in range(5):
                z = 12.0 + seg * 24.0
                if seg % 2 == 0:
                    bollard_y.append(((bx, by, z), (0.20, 0.20, 0.24)))
                else:
                    bollard_b.append(((bx, by, z), (0.20, 0.20, 0.24)))

        # Blue hydraulic dock leveler embedded in floor
        levelers.append(((dx, SOUTH_Y + 135.0, 1.0), (2.25, 2.30, 0.02)))

        # Dark perimeter dock shelter frame + vertical tracks
        for s in (-1, 1):
            dark_frames.append(((dx + s * 150.0, SOUTH_Y + 24.0, 340.0), (0.14, 0.18, 6.8)))
        dark_frames.append(((dx, SOUTH_Y + 24.0, 312.0), (3.15, 0.20, 0.22)))

        if i in open_docks:
            # Raised white sectional door panels above open dock (4 horizontal slats)
            for p in range(5):
                pz = 355.0 + p * 68.0
                white_doors.append(((dx, SOUTH_Y + 26.0, pz), (2.92, 0.10, 0.62)))
            # Green dock-lock light on top-left & red warning beacons on top-right
            lights_g.append(((dx - 165.0, SOUTH_Y + 28.0, 275.0), (0.16, 0.12, 0.16)))
            lights_r.append(((dx - 135.0, SOUTH_Y + 28.0, 305.0), (0.14, 0.10, 0.10)))
            lights_r.append(((dx + 135.0, SOUTH_Y + 28.0, 305.0), (0.14, 0.10, 0.10)))

            # Staged freight pallets (white-wrapped, black-wrapped, wood crates) queued in front of open docks
            for row in range(2):
                px = dx + (row - 0.5) * 145.0 + rng.uniform(-12.0, 12.0)
                py = SOUTH_Y + 520.0 + rng.uniform(-60.0, 120.0)
                kind = (i + row) % 3
                if kind == 0:
                    wrap_w.append(((px, py, 68.0), (1.20, 0.90, 1.28)))
                elif kind == 1:
                    wrap_b.append(((px, py, 58.0), (1.20, 0.85, 1.08)))
                else:
                    crates.append(((px, py, 52.0), (1.35, 0.95, 0.96)))
        else:
            # Closed white sectional door down to the floor (5 slats)
            for p in range(5):
                pz = 34.0 + p * 62.0
                white_doors.append(((dx, SOUTH_Y + 24.0, pz), (2.92, 0.12, 0.58)))
            lights_r.append(((dx - 165.0, SOUTH_Y + 28.0, 275.0), (0.16, 0.12, 0.16)))

    spawn_ism("ISM_Dock_Levelers_Blue", "Warehouse/DocksRealism", m_leveler_blue, levelers, cast_shadow=False)
    spawn_ism("ISM_Dock_SectionalDoors_White", "Warehouse/DocksRealism", m_door_white, white_doors, cast_shadow=True)
    spawn_ism("ISM_Dock_Frames_Dark", "Warehouse/DocksRealism", m_door_frame, dark_frames, cast_shadow=False)
    spawn_ism("ISM_Struct_WallColumns_Blue", "Warehouse/DocksRealism", m_col_blue, blue_cols, cast_shadow=True)
    spawn_ism("ISM_Dock_Bollards_Yellow", "Warehouse/DocksRealism", m_bollard_y, bollard_y, cast_shadow=True)
    spawn_ism("ISM_Dock_Bollards_Black", "Warehouse/DocksRealism", m_bollard_b, bollard_b, cast_shadow=True)
    spawn_ism("ISM_Dock_Lights_Red", "Warehouse/DocksRealism", m_light_red, lights_r, cast_shadow=False)
    spawn_ism("ISM_Dock_Lights_Green", "Warehouse/DocksRealism", m_light_green, lights_g, cast_shadow=False)
    spawn_ism("ISM_Staging_WrapWhite", "Warehouse/DocksRealism", m_wrap_white, wrap_w, cast_shadow=True)
    spawn_ism("ISM_Staging_WrapBlack", "Warehouse/DocksRealism", m_wrap_black, wrap_b, cast_shadow=True)
    spawn_ism("ISM_Staging_WoodCrates", "Warehouse/DocksRealism", m_wood, crates, cast_shadow=True)


def build_roof_trusses_and_tunnel_grating():
    m_truss = make_mat("M_Roof_SteelTruss", (0.26, 0.28, 0.30), roughness=0.55, metallic=0.65)
    m_galv = make_mat("M_Tunnel_GalvGrating", (0.58, 0.62, 0.66), roughness=0.42, metallic=0.78)
    m_orange = unreal.EditorAssetLibrary.load_asset("/Game/Materials/M_Rack_Orange") or make_mat("M_Guard_Orange", (0.90, 0.28, 0.03), roughness=0.4)

    # Roof steel trusses spanning X across the 152m hall every 10m in Y
    trusses = []
    for y_m in range(-35, 36, 10):
        trusses.append(((0.0, y_m * M, HALL_H - 35.0), (HALL_W / 100.0, 0.28, 0.55)))
    # Longitudinal purlins every 16m in X
    for x_m in range(-64, 65, 16):
        trusses.append(((x_m * M, 0.0, HALL_H - 18.0), (0.20, HALL_L / 100.0, 0.22)))
    spawn_ism("ISM_Roof_SteelTrusses", "Warehouse/Shell", m_truss, trusses, cast_shadow=False)

    # Overhead galvanized anti-fall safety decks above central cross-aisle tunnel (bay 7 -> y = 100 cm)
    # Plus low orange rack-end guard rails (as seen in reference photo 1)
    decks = []
    rails = []
    for aisle in range(AISLE_COUNT):
        ax = CENTRE_X + ((AISLE_COUNT - 1) / 2.0 - aisle) * AISLE_PITCH
        for side in (-1, 1):
            rx = ax + side * 265.0
            decks.append(((rx, 100.0, 294.0), (1.05, 2.75, 0.04)))
            # Low orange guard rails flanking tunnel entry
            for ty in (-55.0, 255.0):
                rails.append(((rx, ty, 24.0), (1.12, 0.10, 0.14)))
    spawn_ism("ISM_Tunnel_SafetyDecks", "Warehouse/Racks", m_galv, decks, cast_shadow=False)
    spawn_ism("ISM_Tunnel_GuardRails_Orange", "Warehouse/Racks", m_orange, rails, cast_shadow=True)


def main():
    build_realistic_docks()
    build_roof_trusses_and_tunnel_grating()
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
    unreal.log("Real-world 3PL docks, roof trusses, staging pallets & tunnel grating added and saved!")


if __name__ == "__main__":
    main()
