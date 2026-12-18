"""
Unreal Engine 5.9 Editor Python Script — Photorealistic 3PL Warehouse Level Generator
Generates `/Game/Maps/L_Warehouse3PL` with native PBR materials, Lumen GI/Reflections,
open multi-level blue/orange pallet racking, stocked pallets, central cross-aisle tunnel,
6 semi-trailers at south docks, 5 north 3PL process zones (with 3D stretch-wrapper),
14 tall night-time windows, and high-bay LED RectLights.

How to run inside Unreal Engine 5.9:
  Tools -> Execute Python Script -> `ue5/Scripts/build_warehouse_ue5.py`
"""

import random
import unreal

M = 100.0  # Unreal Engine uses centimeters (100 cm = 1 m)
HALL_W = 152.0 * M
HALL_L = 82.0 * M
HALL_H = 10.0 * M

AISLE_COUNT = 20
AISLE_PITCH = 6.6 * M
BAYS = 15
BAY_PITCH = 2.8 * M
BAY_WIDTH = 2.7 * M
RACK_OFFSET = 2.65 * M
RACK_HEIGHT = 6.9 * M
LEVELS_CM = [0.0, 150.0, 300.0, 450.0, 600.0]
TUNNEL_BAY = 7


def actor_subsys():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def level_subsys():
    return unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)


def make_pbr_material(name, base_color, roughness=0.5, metallic=0.0, emissive=None, overwrite=False):
    pkg_path = "/Game/Materials"
    asset_path = f"{pkg_path}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(asset_path):
        if not overwrite:
            return unreal.EditorAssetLibrary.load_asset(asset_path)
        mat = unreal.EditorAssetLibrary.load_asset(asset_path)
        unreal.MaterialEditingLibrary.delete_all_material_expressions(mat)
    else:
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
        "concrete": make_pbr_material("M_Concrete_Polished", (0.34, 0.36, 0.38), roughness=0.43, metallic=0.04, overwrite=True),
        "wall": make_pbr_material("M_Wall_Industrial", (0.45, 0.48, 0.52), roughness=0.82, metallic=0.05),
        "roof": make_pbr_material("M_Roof_DarkSteel", (0.10, 0.11, 0.13), roughness=0.72, metallic=0.40),
        "rack_blue": make_pbr_material("M_Rack_Blue", (0.04, 0.14, 0.40), roughness=0.42, metallic=0.35),
        "rack_orange": make_pbr_material("M_Rack_Orange", (0.85, 0.25, 0.03), roughness=0.38, metallic=0.25),
        "guard_yellow": make_pbr_material("M_Guard_Yellow", (0.88, 0.58, 0.02), roughness=0.45, metallic=0.20),
        "wood": make_pbr_material("M_Wood_Pallet", (0.50, 0.34, 0.17), roughness=0.88, metallic=0.0),
        "cardboard": make_pbr_material("M_Cardboard", (0.46, 0.30, 0.15), roughness=0.92, metallic=0.0),
        "led": make_pbr_material("M_LED_HighBay", (0.95, 0.98, 1.0), roughness=0.15, emissive=(2.2, 2.5, 2.8), overwrite=True),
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
    actor = actor_subsys().spawn_actor_from_class(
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


def spawn_ism_actor(label, folder, mat, transforms, affect_lumen=True):
    """Spawns a single Actor with a properly attached InstancedStaticMeshComponent in UE 5.9."""
    actor = actor_subsys().spawn_actor_from_class(
        unreal.StaticMeshActor, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0)
    )
    actor.set_actor_label(label)
    actor.set_folder_path(folder)
    # Hide the default empty StaticMeshComponent and attach an InstancedStaticMeshComponent via SubobjectDataSubsystem
    subsys = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
    root_handle = subsys.k2_gather_subobject_data_for_instance(actor)[0]
    params = unreal.AddNewSubobjectParams(
        parent_handle=root_handle,
        new_class=unreal.InstancedStaticMeshComponent,
        blueprint_context=None,
    )
    sub_handle, fail_reason = subsys.add_new_subobject(params)
    if not sub_handle:
        unreal.log_warning(f"Subobject creation failed for {label}: {fail_reason}")
        return actor
    ism = unreal.SubobjectDataBlueprintFunctionLibrary.get_associated_object(
        unreal.SubobjectDataBlueprintFunctionLibrary.get_data(sub_handle)
    )
    ism.set_static_mesh(load_cube())
    ism.set_material(0, mat)
    ism.set_editor_property("affect_distance_field_lighting", affect_lumen)
    tf_list = [
        unreal.Transform(location=unreal.Vector(*loc), rotation=unreal.Rotator(0, 0, 0), scale=unreal.Vector(*scale))
        for loc, scale in transforms
    ]
    ism.add_instances(tf_list, False, True)
    return actor


def build_lighting_first(mats):
    # Apply live Lumen stability + 6GB VRAM friendly CVars (no visual downgrade)
    world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    for cvar in (
        "r.Shadow.Virtual.MaxPhysicalPages 2048",
        "r.Lumen.ScreenProbeGather.Temporal.MaxFramesAccumulated 16",
        "r.Lumen.Reflections.MaxRoughnessToTrace 0.48",
        "r.Lumen.ScreenProbeGather.RadianceCache.ProbeResolution 16",
    ):
        unreal.SystemLibrary.execute_console_command(world, cvar)

    # SkyAtmosphere + SkyLight so ambient bounce in the 152m hall is soft, clean and never pitch-black
    atmo = actor_subsys().spawn_actor_from_class(
        unreal.SkyAtmosphere, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0)
    )
    atmo.set_actor_label("SkyAtmosphere_Base")
    atmo.set_folder_path("Warehouse/Lighting")

    sky = actor_subsys().spawn_actor_from_class(
        unreal.SkyLight, unreal.Vector(0, 0, 800), unreal.Rotator(0, 0, 0)
    )
    sky.set_actor_label("SkyLight_Ambient")
    sky.set_folder_path("Warehouse/Lighting")
    sky.light_component.set_editor_property("real_time_capture", True)
    sky.light_component.set_cast_shadows(False)
    sky.light_component.set_editor_property("lower_hemisphere_is_black", False)
    sky.light_component.set_editor_property("lower_hemisphere_color", unreal.LinearColor(0.30, 0.30, 0.31, 1.0))
    sky.light_component.set_intensity(1.2)
    # Warm-neutral counter-tint so the concrete floor stays true neutral grey instead of sky-blue
    sky.light_component.set_light_color(unreal.LinearColor(1.0, 0.92, 0.82, 1.0))

    # Subtle industrial atmospheric depth across the 152m hall
    fog = actor_subsys().spawn_actor_from_class(
        unreal.ExponentialHeightFog, unreal.Vector(0, 0, 200), unreal.Rotator(0, 0, 0)
    )
    fog.set_actor_label("ExpHeightFog_Warehouse")
    fog.set_folder_path("Warehouse/Lighting")
    fcomp = fog.component
    fcomp.set_fog_density(0.0003)
    fcomp.set_fog_inscattering_color(unreal.LinearColor(0.20, 0.21, 0.22, 1.0))

    # Single soft overhead DirectionalLight (passes through non-shadow-casting roof)
    # Gives crisp, noise-free soft shadows across all 20 aisles in ONE shadow pass instead of 40 overlapping VSMs!
    dir_light = actor_subsys().spawn_actor_from_class(
        unreal.DirectionalLight, unreal.Vector(0, 0, 1400), unreal.Rotator(roll=0.0, pitch=-82.0, yaw=25.0)
    )
    dir_light.set_actor_label("DirLight_HighBay_Shadows")
    dir_light.set_folder_path("Warehouse/Lighting")
    dcomp = dir_light.light_component
    dcomp.set_intensity(4.5)
    dcomp.set_light_color(unreal.LinearColor(0.98, 0.97, 0.95, 1.0))
    dcomp.set_editor_property("light_source_angle", 5.0)

    # PostProcessVolume with well-calibrated indoor industrial exposure + subtle bloom
    ppv = actor_subsys().spawn_actor_from_class(
        unreal.PostProcessVolume, unreal.Vector(0, 0, 300), unreal.Rotator(0, 0, 0)
    )
    ppv.set_actor_label("PPV_Warehouse_Lumen")
    ppv.set_folder_path("Warehouse/Lighting")
    ppv.unbound = True
    settings = ppv.settings
    settings.override_auto_exposure_min_brightness = True
    settings.override_auto_exposure_max_brightness = True
    settings.auto_exposure_min_brightness = 0.25
    settings.auto_exposure_max_brightness = 2.0
    settings.override_auto_exposure_bias = True
    settings.auto_exposure_bias = 0.8
    settings.override_bloom_intensity = True
    settings.bloom_intensity = 0.22
    ppv.settings = settings

    # Visual LED High-Bay fixtures (40 instanced strips, low-noise emissive)
    centre_x = 7.0 * M
    lamp_tfs = []
    for aisle in range(0, AISLE_COUNT, 2):
        ax = centre_x + ((AISLE_COUNT - 1) / 2.0 - aisle) * AISLE_PITCH
        for y in (-28.0 * M, -10.0 * M, 10.0 * M, 30.0 * M):
            lamp_tfs.append(((ax, y, HALL_H - 92.0), (0.38, 1.4, 0.06)))
    led_actor = spawn_ism_actor("ISM_HighBay_LED_Strips", "Warehouse/Lighting", mats["led"], lamp_tfs, affect_lumen=False)
    for comp in led_actor.get_components_by_class(unreal.InstancedStaticMeshComponent):
        comp.set_cast_shadow(False)

    # 15 well-spaced wide-beam industrial high-bay fill RectLights (cast_shadows=False)
    # Calibrated to ~2200 cd (real industrial LED high-bay) with barn doors preventing ceiling blow-out.
    for aisle in (1, 5, 9, 13, 17):
        ax = centre_x + ((AISLE_COUNT - 1) / 2.0 - aisle) * AISLE_PITCH
        for y in (-26.0 * M, 0.0, 26.0 * M):
            light = actor_subsys().spawn_actor_from_class(
                unreal.RectLight,
                unreal.Vector(ax, y, HALL_H - 135.0),
                unreal.Rotator(roll=0.0, pitch=-90.0, yaw=0.0),
            )
            light.set_actor_label(f"HighBayFill_A{aisle + 1:02d}_{int(y / M)}")
            light.set_folder_path("Warehouse/Lighting")
            comp = light.light_component
            comp.set_cast_shadows(False)
            comp.set_intensity(2200.0)
            comp.set_source_width(180.0)
            comp.set_source_height(360.0)
            comp.set_attenuation_radius(3800.0)
            comp.set_editor_property("barn_door_angle", 76.0)
            comp.set_editor_property("barn_door_length", 24.0)
            comp.set_editor_property("specular_scale", 0.45)
            comp.set_light_color(unreal.LinearColor(0.96, 0.97, 0.99, 1.0))


def build_shell(mats):
    spawn_box("SM_Floor_Concrete", (0, 0, -25.0), (HALL_W, HALL_L, 50.0), mats["concrete"], "Warehouse/Shell")
    roof = spawn_box("SM_Roof_Deck", (0, 0, HALL_H + 20.0), (HALL_W, HALL_L, 40.0), mats["roof"], "Warehouse/Shell")
    roof.static_mesh_component.set_cast_shadow(False)
    t = 40.0
    spawn_box("SM_Wall_North", (0, HALL_L / 2.0, HALL_H / 2.0), (HALL_W, t, HALL_H), mats["wall"], "Warehouse/Shell")
    spawn_box("SM_Wall_South_Header", (0, -HALL_L / 2.0, 650.0), (HALL_W, t, 700.0), mats["wall"], "Warehouse/Shell")
    spawn_box("SM_Wall_East", (HALL_W / 2.0, 0, HALL_H / 2.0), (t, HALL_L, HALL_H), mats["wall"], "Warehouse/Shell")
    spawn_box("SM_Wall_West", (-HALL_W / 2.0, 0, HALL_H / 2.0), (t, HALL_L, HALL_H), mats["wall"], "Warehouse/Shell")

    win_tfs = []
    for side in (-1, 1):
        wx = side * (HALL_W / 2.0 - 22.0)
        for i in range(7):
            wy = (-30.0 + i * 10.0) * M
            win_tfs.append(((wx, wy, 520.0), (0.06, 1.8, 7.2)))
    spawn_ism_actor("ISM_NightWindows", "Warehouse/Shell", mats["window"], win_tfs)


def build_open_racks_and_stock(mats):
    rng = random.Random(2026)
    centre_x = 7.0 * M
    centre_y = 1.0 * M
    half_row = (BAYS * BAY_PITCH) / 2.0

    uprights, beams, guards, pallets, cartons = [], [], [], [], []
    fill_rates = [0.92, 0.92, 0.80, 0.72, 0.65]

    for aisle in range(AISLE_COUNT):
        ax = centre_x + ((AISLE_COUNT - 1) / 2.0 - aisle) * AISLE_PITCH
        for side in (-1, 1):
            rx = ax + side * RACK_OFFSET
            for end in (-1, 1):
                guards.append(((rx, centre_y + end * (half_row + 16.0), 22.0), (1.1, 0.14, 0.44)))

            for idx in range(BAYS + 1):
                uy = centre_y + (idx - BAYS / 2.0) * BAY_PITCH
                for px_off in (-46.0, 46.0):
                    uprights.append(((rx + px_off, uy, RACK_HEIGHT / 2.0), (0.09, 0.10, RACK_HEIGHT / 100.0)))

            for bay in range(BAYS):
                by = centre_y + (bay - (BAYS - 1) / 2.0) * BAY_PITCH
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
                        pallets.append(((rx, py, lvl_z + 7.2), (1.2, 0.8, 0.144)))
                        layers = 3 if rng.random() < 0.35 else 4
                        ch = layers * 25.0
                        cartons.append(((rx, py, lvl_z + 14.4 + ch / 2.0), (1.16, 0.78, ch / 100.0)))

    spawn_ism_actor("ISM_Rack_Uprights_Blue", "Warehouse/Racks", mats["rack_blue"], uprights, affect_lumen=False)
    spawn_ism_actor("ISM_Rack_Beams_Orange", "Warehouse/Racks", mats["rack_orange"], beams, affect_lumen=False)
    spawn_ism_actor("ISM_Rack_Guards_Yellow", "Warehouse/Racks", mats["guard_yellow"], guards, affect_lumen=False)
    spawn_ism_actor("ISM_Stock_Pallets", "Warehouse/Stock", mats["wood"], pallets, affect_lumen=False)
    spawn_ism_actor("ISM_Stock_Cartons", "Warehouse/Stock", mats["cardboard"], cartons, affect_lumen=True)
    unreal.log(f"Built {len(uprights)} uprights, {len(beams)} beams, {len(pallets)} pallets.")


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

    spawn_box("Filmeuse_Turntable", (9.0 * M, 34.0 * M, 3.0), (220.0, 220.0, 6.0), mats["zone_slate"], "Warehouse/ProcessZones")
    spawn_box("Filmeuse_Mast", (9.0 * M, 35.35 * M, 130.0), (28.0, 24.0, 260.0), mats["rack_blue"], "Warehouse/ProcessZones")

    centre_x = 7.0 * M
    south_y = -HALL_L / 2.0
    for i in (0, 1, 3, 4, 6, 8):
        dx = centre_x + (4.5 - i) * 13.0 * M
        spawn_box(f"Trailer_Dock_{i + 1:02d}_Floor", (dx, south_y - 700.0, -5.0), (248.0, 1360.0, 10.0), mats["wood"], "Warehouse/Docks")
        spawn_box(f"Trailer_Dock_{i + 1:02d}_Roof", (dx, south_y - 700.0, 275.0), (256.0, 1360.0, 10.0), mats["trailer"], "Warehouse/Docks")
        for s in (-1, 1):
            spawn_box(f"Trailer_Dock_{i + 1:02d}_Side_{s}", (dx + s * 126.0, south_y - 700.0, 135.0), (8.0, 1360.0, 270.0), mats["trailer"], "Warehouse/Docks")

    ps = actor_subsys().spawn_actor_from_class(
        unreal.PlayerStart, unreal.Vector(centre_x, -31.0 * M, 110.0), unreal.Rotator(roll=0.0, pitch=0.0, yaw=90.0)
    )
    ps.set_actor_label("PlayerStart_Aisle10")
    ps.set_folder_path("Warehouse")


def clear_current_level():
    """Destroy all spawnable actors in the current level so re-runs never stack duplicates."""
    sub = actor_subsys()
    keep_classes = {
        "WorldSettings",
        "Brush",
        "DefaultPhysicsVolume",
        "AbstractNavData",
        "WorldDataLayers",
        "WorldPartitionMiniMap",
        "GameplayDebuggerCategoryReplicator",
    }
    destroyed = 0
    for actor in list(sub.get_all_level_actors()):
        if actor.get_class().get_name() in keep_classes:
            continue
        try:
            if sub.destroy_actor(actor):
                destroyed += 1
        except Exception:
            pass
    unreal.log(f"Cleared {destroyed} existing actors before rebuild.")


def main():
    if unreal.EditorAssetLibrary.does_asset_exist("/Game/Maps/L_Warehouse3PL"):
        level_subsys().load_level("/Game/Maps/L_Warehouse3PL")
    else:
        level_subsys().new_level("/Game/Maps/L_Warehouse3PL")
    clear_current_level()
    mats = create_materials()
    build_shell(mats)
    build_lighting_first(mats)
    build_open_racks_and_stock(mats)
    build_process_zones_and_docks(mats)
    level_subsys().save_current_level()
    # Position editor viewport camera centered inside Aisle 10 looking toward the central tunnel
    aisle10_x = 7.0 * M + ((AISLE_COUNT - 1) / 2.0 - 9) * AISLE_PITCH
    unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(
        unreal.Vector(aisle10_x, -29.0 * M, 250.0),
        unreal.Rotator(roll=0.0, pitch=-6.0, yaw=90.0),
    )
    unreal.log("L_Warehouse3PL (PBR + Lumen + Instanced Racks/Stock) generated and saved!")


if __name__ == "__main__":
    main()
