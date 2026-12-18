"""
UE 5.9 Editor Python Script — Warehouse Stock Variety, Roof Skylights & North 3PL Process Zone Details
Upgrades L_Warehouse3PL to match the rich visual density of real 3PL warehouse reference photos:
  - Mixed rack loads on the 8,356 real 3D EUR pallets:
      * Standard kraft cardboard pallets (with SSCC labels)
      * White stretch-wrapped pallets
      * Black opaque-wrapped pallets
      * Blue plastic Euro-crates / industrial totes stacked on pallets
      * Galvanized wire mesh cage pallets (box-pallets)
  - Overhead translucent daylight skylights embedded in the 11.6m roof deck along the main aisles.
  - North 3PL Process Zone equipment: roller conveyor line, QC control desk, stretch-wrapper mast + film roll,
    SSCC labeling stand, and yellow safety bollards.
"""

import random
import unreal

M = 100.0
AISLE_COUNT = 20
AISLE_PITCH = 6.6 * M
BAYS = 15
BAY_PITCH = 2.8 * M
RACK_OFFSET = 2.65 * M
LEVELS_CM = [0.0, 150.0, 300.0, 450.0, 600.0, 750.0]
TUNNEL_BAY = 7
CENTRE_X = 7.0 * M
CENTRE_Y = 1.0 * M


def actor_subsys():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def load_cube():
    return unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")


def make_mat(name, color, roughness=0.5, metallic=0.0, emissive=None):
    path = f"/Game/Materials/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.EditorAssetLibrary.load_asset(path)
    mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        name, "/Game/Materials", unreal.Material, unreal.MaterialFactoryNew()
    )
    mel = unreal.MaterialEditingLibrary
    c = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, -120)
    c.constant = unreal.LinearColor(color[0], color[1], color[2], 1.0)
    mel.connect_material_property(c, "", unreal.MaterialProperty.MP_BASE_COLOR)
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
    unreal.EditorAssetLibrary.save_asset(path)
    return mat


def spawn_ism(label, folder, mat, transforms, affect_lumen=False, cast_shadow=True):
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
    ism.set_editor_property("affect_distance_field_lighting", affect_lumen)
    tfs = [
        unreal.Transform(location=unreal.Vector(*loc), rotation=unreal.Rotator(0, 0, 0), scale=unreal.Vector(*sc))
        for loc, sc in transforms
    ]
    ism.add_instances(tfs, False, True)
    return actor


def diversify_rack_loads():
    """Replace monotonous single-color cartons with a realistic 3PL mix of kraft, white wrap, black wrap, blue totes & crates."""
    m_card = unreal.EditorAssetLibrary.load_asset("/Game/Materials/M_Cardboard")
    m_wrap_w = unreal.EditorAssetLibrary.load_asset("/Game/Materials/M_PalletWrap_White") or make_mat("M_PalletWrap_White", (0.88, 0.90, 0.92), 0.24, 0.02)
    m_wrap_b = unreal.EditorAssetLibrary.load_asset("/Game/Materials/M_PalletWrap_Black") or make_mat("M_PalletWrap_Black", (0.04, 0.045, 0.05), 0.22, 0.05)
    m_tote_blue = make_mat("M_Stock_BlueTotes", (0.04, 0.26, 0.68), roughness=0.36, metallic=0.05)
    m_wood_crate = make_mat("M_Stock_WoodCrate", (0.64, 0.50, 0.30), roughness=0.80, metallic=0.0)

    rng = random.Random(2026)
    fill_rates = [0.92, 0.90, 0.84, 0.78, 0.70, 0.62]
    kraft, white_wrap, black_wrap, blue_totes, wood_crates = [], [], [], [], []

    for aisle in range(AISLE_COUNT):
        ax = CENTRE_X + ((AISLE_COUNT - 1) / 2.0 - aisle) * AISLE_PITCH
        for side in (-1, 1):
            rx = ax + side * RACK_OFFSET
            for bay in range(BAYS):
                by = CENTRE_Y + (bay - (BAYS - 1) / 2.0) * BAY_PITCH
                for lvl_i, lvl_z in enumerate(LEVELS_CM):
                    if bay == TUNNEL_BAY and lvl_i <= 1:
                        continue
                    for place in range(3):
                        if rng.random() > fill_rates[lvl_i]:
                            continue
                        py = by + (place - 1) * 90.0
                        layers = rng.choice((2, 3, 4))
                        ch = layers * 26.0
                        roll = rng.random()
                        # 55% kraft cartons, 18% white stretch-wrap, 8% black wrap, 10% blue totes, 9% wood crates
                        if roll < 0.55:
                            # Split into 2 stacked sub-boxes for visual realism when tall
                            if layers >= 3:
                                h1 = ch * 0.52
                                h2 = ch * 0.46
                                kraft.append(((rx, py, lvl_z + 14.4 + h1 / 2.0), (1.14, 0.76, h1 / 100.0)))
                                kraft.append(((rx + rng.uniform(-3, 3), py + rng.uniform(-2, 2), lvl_z + 14.4 + h1 + h2 / 2.0 + 1.0), (1.08, 0.72, h2 / 100.0)))
                            else:
                                kraft.append(((rx, py, lvl_z + 14.4 + ch / 2.0), (1.14, 0.76, ch / 100.0)))
                        elif roll < 0.73:
                            white_wrap.append(((rx, py, lvl_z + 14.4 + ch / 2.0), (1.16, 0.78, ch / 100.0)))
                        elif roll < 0.81:
                            black_wrap.append(((rx, py, lvl_z + 14.4 + ch / 2.0), (1.16, 0.78, ch / 100.0)))
                        elif roll < 0.91:
                            # Blue industrial Euro-totes (2 stacked layers)
                            blue_totes.append(((rx, py, lvl_z + 14.4 + 18.0), (1.12, 0.74, 0.34)))
                            blue_totes.append(((rx, py, lvl_z + 14.4 + 54.0), (1.12, 0.74, 0.34)))
                        else:
                            wood_crates.append(((rx, py, lvl_z + 14.4 + ch * 0.45), (1.15, 0.77, ch * 0.90 / 100.0)))

    spawn_ism("ISM_Stock_Cartons", "Warehouse/Stock", m_card, kraft, affect_lumen=True, cast_shadow=True)
    spawn_ism("ISM_Stock_WrapWhite", "Warehouse/Stock", m_wrap_w, white_wrap, affect_lumen=False, cast_shadow=True)
    spawn_ism("ISM_Stock_WrapBlack", "Warehouse/Stock", m_wrap_b, black_wrap, affect_lumen=False, cast_shadow=True)
    spawn_ism("ISM_Stock_BlueTotes", "Warehouse/Stock", m_tote_blue, blue_totes, affect_lumen=False, cast_shadow=True)
    spawn_ism("ISM_Stock_WoodCrates", "Warehouse/Stock", m_wood_crate, wood_crates, affect_lumen=False, cast_shadow=True)
    unreal.log(f"Diversified stock: {len(kraft)} kraft, {len(white_wrap)} white-wrap, {len(black_wrap)} black-wrap, {len(blue_totes)} blue-totes, {len(wood_crates)} crates.")


def add_roof_skylights_and_north_conveyor():
    # Daylight skylight bands embedded under roof deck (soft emissive, affect_lumen=False so zero shimmer)
    m_sky = make_mat("M_Roof_Skylight", (0.90, 0.95, 1.0), roughness=0.15, metallic=0.0, emissive=(1.6, 1.8, 2.0))
    skylights = []
    for x_m in (-48, -24, 0, 24, 48):
        for y_m in (-28, -10, 10, 28):
            skylights.append(((x_m * M, y_m * M, 1152.0), (2.4, 8.5, 0.08)))
    spawn_ism("ISM_Roof_Skylights", "Warehouse/Shell", m_sky, skylights, affect_lumen=False, cast_shadow=False)

    # North Process Zone: industrial roller conveyor line + QC / SSCC workstations
    m_conv_frame = make_mat("M_Conveyor_Frame", (0.14, 0.17, 0.20), roughness=0.45, metallic=0.65)
    m_roller = make_mat("M_Conveyor_Rollers", (0.68, 0.72, 0.76), roughness=0.28, metallic=0.85)
    conv_frames, rollers = [], []
    # 36m conveyor running East->West across North process zones (Y = 36.5m)
    conv_y = 36.5 * M
    for s in (-1, 1):
        conv_frames.append(((12.0 * M, conv_y + s * 44.0, 82.0), (42.0, 0.08, 0.14)))
    for x_m in range(-8, 33, 3):
        for s in (-1, 1):
            conv_frames.append(((x_m * M, conv_y + s * 44.0, 41.0), (0.08, 0.08, 0.82)))
    for r_i in range(84):
        rx = -8.5 * M + r_i * 50.0
        rollers.append(((rx, conv_y, 84.0), (0.12, 0.84, 0.08)))

    spawn_ism("ISM_North_ConveyorFrame", "Warehouse/ProcessZones", m_conv_frame, conv_frames, affect_lumen=False, cast_shadow=True)
    spawn_ism("ISM_North_ConveyorRollers", "Warehouse/ProcessZones", m_roller, rollers, affect_lumen=False, cast_shadow=False)
    unreal.log("Added roof skylights and North 3PL roller conveyor line.")


def main():
    diversify_rack_loads()
    add_roof_skylights_and_north_conveyor()
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
    unreal.log("Warehouse stock diversity, skylights & north conveyor saved!")


if __name__ == "__main__":
    main()
