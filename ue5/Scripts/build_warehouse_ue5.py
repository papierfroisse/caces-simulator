"""
Unreal Engine 5.9 Editor Python Script — Photorealistic 3PL Warehouse Level Generator
Generates `/Game/Maps/L_Warehouse3PL` with native PBR materials, Lumen GI/Reflections,
open multi-level blue/orange pallet racking, stocked pallets, central cross-aisle tunnel,
6 semi-trailers at south docks, 5 north 3PL process zones (with 3D stretch-wrapper),
14 tall night-time windows, and high-bay LED RectLights.

How to run inside Unreal Engine 5.9:
  1. Open `ue5/WarehouseSim3PL.uproject`
  2. Tools -> Execute Python Script -> `ue5/Scripts/build_warehouse_ue5.py`
  (or invoke via `runreal/unreal-mcp` directly!)
"""

import random
import unreal

# Unreal Engine uses centimeters (100 cm = 1 m)
M = 100.0
HALL_W = 152.0 * M
HALL_L = 82.0 * M
HALL_H = 10.0 * M

AISLE_COUNT = 20
AISLE_PITCH = 6.6 * M
BAYS = 15
BAY_PITCH = 2.8 * M
BAY_WIDTH = 2.7 * M
RACK_OFFSET = 2.65 * M
RACK_DEPTH = 1.0 * M
RACK_HEIGHT = 6.9 * M
LEVELS_CM = [0.0, 150.0, 300.0, 450.0, 600.0]
TUNNEL_BAY = 7


def make_pbr_material(name, base_color, roughness=0.5, metallic=0.0, emissive=None):
    """Creates or loads a native UE 5.9 PBR Material asset in `/Game/Materials/`."""
    pkg_path = "/Game/Materials"
    asset_path = f"{pkg_path}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(asset_path):
        return unreal.EditorAssetLibrary.load_asset(asset_path)

    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    mat = asset_tools.create_asset(name, pkg_path, unreal.Material, unreal.MaterialFactoryNew())
    mel = unreal.MaterialEditingLibrary

    col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -380, -140)
    col.constant = unreal.LinearColor(base_color[0], base_color[1], base_color[2], 1.0)
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)

    r_node = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -380, 60)
    r_node.r = roughness
    mel.connect_material_property(r_node, "", unreal.MaterialProperty.MP_ROUGHNESS)

    m_node = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -380, 140)
    m_node.r = metallic
    mel.connect_material_property(m_node, "", unreal.MaterialProperty.MP_METALLIC)

    if emissive is not None:
        e_node = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -380, 240)
        e_node.constant = unreal.LinearColor(emissive[0], emissive[1], emissive[2], 1.0)
        mel.connect_material_property(e_node, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(asset_path)
    return mat


def create_materials():
    return {
        "concrete": make_pbr_material("M_Concrete_Polished", (0.34, 0.36, 0.38), roughness=0.26, metallic=0.06),
        "wall": make_pbr_material("M_Wall_Industrial", (0.42, 0.45, 0.48), roughness=0.82, metallic=0.05),
        "roof": make_pbr_material("M_Roof_DarkSteel", (0.08, 0.09, 0.11), roughness=0.72, metallic=0.45),
        "rack_blue": make_pbr_material("M_Rack_Blue", (0.04, 0.14, 0.38), roughness=0.42, metallic=0.35),
        "rack_orange": make_pbr_material("M_Rack_Orange", (0.82, 0.24, 0.03), roughness=0.38, metallic=0.25),
        "guard_yellow": make_pbr_material("M_Guard_Yellow", (0.85, 0.56, 0.02), roughness=0.45, metallic=0.20),
        "wood": make_pbr_material("M_Wood_Pallet", (0.48, 0.32, 0.16), roughness=0.88, metallic=0.0),
        "cardboard": make_pbr_material("M_Cardboard", (0.44, 0.28, 0.14), roughness=0.92, metallic=0.0),
        "led": make_pbr_material("M_LED_HighBay", (0.95, 0.98, 1.0), roughness=0.1, emissive=(10.0, 11.0, 12.0)),
        "window": make_pbr_material("M_Window_Night", (0.015, 0.025, 0.045), roughness=0.08, metallic=0.2),
        "trailer": make_pbr_material("M_Trailer_Body", (0.65, 0.68, 0.70), roughness=0.55, metallic=0.25),
        "zone_green": make_pbr_material("M_Zone_Green", (0.06, 0.36, 0.14), roughness=0.65),
        "zone_blue": make_pbr_material("M_Zone_Blue", (0.04, 0.22, 0.55), roughness=0.65),
        "zone_amber": make_pbr_material("M_Zone_Amber", (0.65, 0.32, 0.02), roughness=0.65),
        "zone_slate": make_pbr_material("M_Zone_Slate", (0.18, 0.22, 0.26), roughness=0.65),
    }


def load_cube():
    return unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")


def spawn_box(name, loc_cm, size_cm, mat, folder="Warehouse"):
    actor = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.StaticMeshActor,
        unreal.Vector(*loc_cm),
        unreal.Rotator(0.0, 0.0, 0.0),
    )
    actor.set_actor_label(name)
    actor.set_folder_path(folder)
    smc = actor.static_mesh_component
    smc.set_static_mesh(load_cube())
    smc.set_material(0, mat)
    actor.set_actor_scale3d(unreal.Vector(size_cm[0] / 100.0, size_cm[1] / 100.0, size_cm[2] / 100.0))
    return actor


def spawn_ism_actor(label, folder, mat, transforms):
    """Spawns a single Actor with an InstancedStaticMeshComponent for ultra-fast GPU instancing."""
    actor = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.Actor, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0)
    )
    actor.set_actor_label(label)
    actor.set_folder_path(folder)
    ism = unreal.InstancedStaticMeshComponent(actor)
    ism.set_static_mesh(load_cube())
    ism.set_material(0, mat)
    actor.add_instance_component(ism)
    ism.register_component()
    for loc, scale in transforms:
        tf = unreal.Transform(location=unreal.Vector(*loc), rotation=unreal.Rotator(0, 0, 0), scale=unreal.Vector(*scale))
        ism.add_instance(tf, True)
    return actor


def build_shell(mats):
    spawn_box("SM_Floor_Concrete", (0, 0, -25.0), (HALL_W, HALL_L, 50.0), mats["concrete"], "Warehouse/Shell")
    spawn_box("SM_Roof_Deck", (0, 0, HALL_H + 20.0), (HALL_W, HALL_L, 40.0), mats["roof"], "Warehouse/Shell")
    t = 40.0
    spawn_box("SM_Wall_North", (0, HALL_L / 2.0, HALL_H / 2.0), (HALL_W, t, HALL_H), mats["wall"], "Warehouse/Shell")
    spawn_box("SM_Wall_South_Header", (0, -HALL_L / 2.0, 650.0), (HALL_W, t, 700.0), mats["wall"], "Warehouse/Shell")
    spawn_box("SM_Wall_East", (HALL_W / 2.0, 0, HALL_H / 2.0), (t, HALL_L, HALL_H), mats["wall"], "Warehouse/Shell")
    spawn_box("SM_Wall_West", (-HALL_W / 2.0, 0, HALL_H / 2.0), (t, HALL_L, HALL_H), mats["wall"], "Warehouse/Shell")

    # 14 tall vertical night-time warehouse windows on east & west walls
    win_tfs = []
    for side in (-1, 1):
        wx = side * (HALL_W / 2.0 - 22.0)
        for i in range(7):
            wy = (-30.0 + i * 10.0) * M
            win_tfs.append(((wx, wy, 520.0), (0.06, 1.8, 7.2)))
    spawn_ism_actor("ISM_NightWindows", "Warehouse/Shell", mats["window"], win_tfs)


def build_open_racks_and_stock(mats):
    """Builds 40 open multi-level blue/orange racks with central cross-aisle tunnel + instanced pallets & cartons."""
    rng = random.Random(2026)
    centre_x = 7.0 * M
    centre_y = 1.0 * M
    half_row = (BAYS * BAY_PITCH) / 2.0

    uprights = []
    beams = []
    guards = []
    pallets = []
    cartons = []
    fill_rates = [0.92, 0.92, 0.80, 0.72, 0.65]

    for aisle in range(AISLE_COUNT):
        ax = centre_x + ((AISLE_COUNT - 1) / 2.0 - aisle) * AISLE_PITCH
        for side in (-1, 1):
            rx = ax + side * RACK_OFFSET
            # Yellow end guards at both ends of each rack row
            for end in (-1, 1):
                guards.append(((rx, centre_y + end * (half_row + 16.0), 22.0), (1.1, 0.14, 0.44)))

            # Blue vertical uprights (front & rear post per bay divider)
            for idx in range(BAYS + 1):
                uy = centre_y + (idx - BAYS / 2.0) * BAY_PITCH
                for px_off in (-46.0, 46.0):
                    uprights.append(((rx + px_off, uy, RACK_HEIGHT / 2.0), (0.09, 0.10, RACK_HEIGHT / 100.0)))

            # Orange horizontal beams + stocked pallets/cartons per bay & level
            for bay in range(BAYS):
                by = centre_y + (bay - (BAYS - 1) / 2.0) * BAY_PITCH
                for lvl_i, lvl_z in enumerate(LEVELS_CM):
                    # Leave central cross-aisle tunnel open at bay 7, levels 0 & 1
                    if bay == TUNNEL_BAY and lvl_i <= 1:
                        continue
                    if lvl_i > 0:
                        for bx_off in (-47.0, 47.0):
                            beams.append(((rx + bx_off, by, lvl_z - 5.5), (0.06, BAY_WIDTH / 100.0, 0.11)))
                    for place in range(3):
                        if rng.random() > fill_rates[lvl_i]:
                            continue
                        py = by + (place - 1) * 90.0
                        pallets.append(((rx, py, lvl_z + 7.2), (1.2, 0.8, 0.144)))
                        layers = 3 if rng.random() < 0.35 else 4
                        ch = layers * 25.0
                        cartons.append(((rx, py, lvl_z + 14.4 + ch / 2.0), (1.16, 0.78, ch / 100.0)))

    spawn_ism_actor("ISM_Rack_Uprights_Blue", "Warehouse/Racks", mats["rack_blue"], uprights)
    spawn_ism_actor("ISM_Rack_Beams_Orange", "Warehouse/Racks", mats["rack_orange"], beams)
    spawn_ism_actor("ISM_Rack_Guards_Yellow", "Warehouse/Racks", mats["guard_yellow"], guards)
    spawn_ism_actor("ISM_Stock_Pallets", "Warehouse/Stock", mats["wood"], pallets)
    spawn_ism_actor("ISM_Stock_Cartons", "Warehouse/Stock", mats["cardboard"], cartons)
    unreal.log(f"Built {len(uprights)} uprights, {len(beams)} beams, {len(pallets)} pallets (instanced).")


def build_process_zones_and_docks(mats):
    zones = [
        ("Zone_DepartPrepa", 60.0 * M, 34.0 * M, 22.0 * M, 12.0 * M, mats["zone_green"]),
        ("Zone_Controle", 35.0 * M, 34.0 * M, 22.0 * M, 12.0 * M, mats["zone_slate"]),
        ("Zone_Emballage_Filmeuse", 9.0 * M, 34.0 * M, 24.0 * M, 12.0 * M, mats["zone_blue"]),
        ("Zone_Etiquetage_SSCC", -16.0 * M, 34.0 * M, 20.0 * M, 12.0 * M, mats["zone_amber"]),
        ("Zone_Expedition", -43.0 * M, 34.0 * M, 28.0 * M, 12.0 * M, mats["zone_green"]),
    ]
    for name, x, y, w, l, mat in zones:
        spawn_box(name, (x, y, 0.4), (w, l, 0.8), mat, "Warehouse/ProcessZones")

    # 3D Rotary Stretch-Wrapper (Filmeuse) in EMBALLAGE zone
    spawn_box("Filmeuse_Turntable", (9.0 * M, 34.0 * M, 3.0), (220.0, 220.0, 6.0), mats["zone_slate"], "Warehouse/ProcessZones")
    spawn_box("Filmeuse_Mast", (9.0 * M, 35.35 * M, 130.0), (28.0, 24.0, 260.0), mats["rack_blue"], "Warehouse/ProcessZones")

    # 6 semi-trailers backed against the south dock wall
    centre_x = 7.0 * M
    south_y = -HALL_L / 2.0
    for i in (0, 1, 3, 4, 6, 8):
        dx = centre_x + (4.5 - i) * 13.0 * M
        spawn_box(f"Trailer_Dock_{i + 1:02d}_Floor", (dx, south_y - 700.0, -5.0), (248.0, 1360.0, 10.0), mats["wood"], "Warehouse/Docks")
        spawn_box(f"Trailer_Dock_{i + 1:02d}_Roof", (dx, south_y - 700.0, 275.0), (256.0, 1360.0, 10.0), mats["trailer"], "Warehouse/Docks")
        for s in (-1, 1):
            spawn_box(f"Trailer_Dock_{i + 1:02d}_Side_{s}", (dx + s * 126.0, south_y - 700.0, 135.0), (8.0, 1360.0, 270.0), mats["trailer"], "Warehouse/Docks")


def build_lumen_lighting_and_spawn(mats):
    ppv = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.PostProcessVolume, unreal.Vector(0, 0, 300), unreal.Rotator(0, 0, 0)
    )
    ppv.set_actor_label("PPV_Warehouse_Lumen")
    ppv.set_folder_path("Warehouse/Lighting")
    ppv.unbound = True

    centre_x = 7.0 * M
    lamp_tfs = []
    for aisle in range(0, AISLE_COUNT, 2):
        ax = centre_x + ((AISLE_COUNT - 1) / 2.0 - aisle) * AISLE_PITCH
        for y in (-28.0 * M, -10.0 * M, 10.0 * M, 30.0 * M):
            lamp_tfs.append(((ax, y, HALL_H - 92.0), (0.38, 1.4, 0.06)))
            light = unreal.EditorLevelLibrary.spawn_actor_from_class(
                unreal.RectLight,
                unreal.Vector(ax, y, HALL_H - 102.0),
                unreal.Rotator(-90.0, 0.0, 0.0),
            )
            light.set_actor_label(f"HighBay_A{aisle + 1:02d}_{int(y / M)}")
            light.set_folder_path("Warehouse/Lighting")
            comp = light.light_component
            comp.set_intensity(18000.0)
            comp.set_source_width(40.0)
            comp.set_source_height(140.0)
            comp.set_attenuation_radius(2200.0)
            comp.set_light_color(unreal.LinearColor(0.92, 0.96, 1.0, 1.0))

    spawn_ism_actor("ISM_HighBay_LED_Strips", "Warehouse/Lighting", mats["led"], lamp_tfs)

    # Spawn PlayerStart facing down Aisle 10 (+Y)
    ps = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.PlayerStart, unreal.Vector(centre_x, -31.0 * M, 110.0), unreal.Rotator(0.0, 90.0, 0.0)
    )
    ps.set_actor_label("PlayerStart_Aisle10")
    ps.set_folder_path("Warehouse")


def main():
    unreal.EditorLevelLibrary.new_level("/Game/Maps/L_Warehouse3PL")
    mats = create_materials()
    build_shell(mats)
    build_open_racks_and_stock(mats)
    build_process_zones_and_docks(mats)
    build_lumen_lighting_and_spawn(mats)
    unreal.EditorLevelLibrary.save_current_level()
    unreal.log("L_Warehouse3PL (PBR + Lumen + Instanced Racks/Stock) generated and saved!")


if __name__ == "__main__":
    main()
