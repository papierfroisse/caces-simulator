"""
Direct Remote Control CLI for Unreal Engine 5.9 Editor.
Uses UE 5.9's built-in PythonScriptPlugin remote_execution (UDP 239.0.0.1:6766)
so we can run Python commands, query scene/FPS/logs, move the viewport camera,
and capture screenshots directly inside the open UE 5.9 Editor.

Usage:
  python ue5/Scripts/ue5_remote.py ping
  python ue5/Scripts/ue5_remote.py exec "print(unreal.SystemLibrary.get_engine_version())"
  python ue5/Scripts/ue5_remote.py file ue5/Scripts/build_warehouse_ue5.py
  python ue5/Scripts/ue5_remote.py screenshot [width] [height] [filename]
"""

import glob
import os
import sys
import time

UE_PYTHON_DIR = r"C:\Users\Novel\Epic Games\UE_5.9\Engine\Plugins\Experimental\PythonScriptPlugin\Content\Python"
if UE_PYTHON_DIR not in sys.path:
    sys.path.insert(0, UE_PYTHON_DIR)

import remote_execution as remote  # type: ignore

SCREENSHOT_DIR = r"e:\Dev\Projects\active\caces-simulator\ue5\Saved\Screenshots\WindowsEditor"


def connect(timeout_s: float = 5.0):
    config = remote.RemoteExecutionConfig()
    config.multicast_group_endpoint = ("239.0.0.1", 6766)
    config.multicast_bind_address = "0.0.0.0"
    exec_client = remote.RemoteExecution(config)
    exec_client.start()
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        nodes = exec_client.remote_nodes
        if nodes:
            exec_client.open_command_connection(nodes[0]["node_id"])
            return exec_client, nodes[0]
        time.sleep(0.2)
    exec_client.stop()
    raise RuntimeError(
        "No running Unreal Engine 5.9 Editor found on 239.0.0.1:6766. "
        "Make sure UE 5.9 is open with WarehouseSim3PL.uproject and Python Remote Execution enabled."
    )


def run_code(code: str, mode=remote.MODE_EXEC_STATEMENT):
    client, node = connect()
    try:
        res = client.run_command(code, exec_mode=mode)
        return node, res
    finally:
        client.stop()


def print_result(res):
    if res.get("output"):
        for entry in res["output"]:
            print(f"[{entry.get('type', 'Info')}] {entry.get('output', '').rstrip()}")
    if res.get("result") and res.get("result") != "None":
        print(f"[Result] {res['result']}")
    if not res.get("success", False):
        sys.exit(1)


def take_screenshot(width: int = 1280, height: int = 720, out_name: str = "ue5_capture.png", cam_pos=None, cam_rot=None):
    os.makedirs(SCREENSHOT_DIR, exist_ok=True)
    base_name = os.path.splitext(out_name)[0]
    target_path = os.path.join(SCREENSHOT_DIR, base_name + ".png")
    if os.path.exists(target_path):
        os.remove(target_path)

    cam_setup = (
        f"loc = unreal.Vector({cam_pos[0]}, {cam_pos[1]}, {cam_pos[2]})\n"
        f"rot = unreal.Rotator({cam_rot[0]}, {cam_rot[1]}, {cam_rot[2]})\n"
        if cam_pos and cam_rot
        else "loc, rot = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_level_viewport_camera_info()\n"
    )

    py = f"""
import unreal, os
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
{cam_setup}
rt = unreal.RenderingLibrary.create_render_target2d(world, {width}, {height}, unreal.TextureRenderTargetFormat.RTF_RGBA8_SRGB)
cap = actor_sub.spawn_actor_from_class(unreal.SceneCapture2D, loc, rot)
comp = cap.capture_component2d
comp.texture_target = rt
comp.capture_source = unreal.SceneCaptureSource.SCS_FINAL_COLOR_LDR
comp.capture_every_frame = False
comp.capture_on_movement = False
comp.fov_angle = 82.0
comp.capture_scene()
unreal.RenderingLibrary.export_render_target(world, rt, {SCREENSHOT_DIR!r}, {base_name + '.png'!r})
unreal.RenderingLibrary.release_render_target2d(rt)
actor_sub.destroy_actor(cap)
print('Captured at', loc, rot)
"""
    _, res = run_code(py, mode=remote.MODE_EXEC_FILE)
    print_result(res)

    if os.path.exists(target_path) and os.path.getsize(target_path) > 1000:
        print(f"SCREENSHOT_PATH={target_path}")
        return
    # ExportRenderTarget sometimes saves as .hdr or .png depending on format; check any matching file
    matches = glob.glob(os.path.join(SCREENSHOT_DIR, base_name + "*"))
    if matches:
        print(f"SCREENSHOT_PATH={matches[0]}")
        return
    print("WARN: Capture ran, but output file not found in", SCREENSHOT_DIR)
    sys.exit(2)


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)

    cmd = sys.argv[1].lower()
    if cmd == "ping":
        node, res = run_code(
            "import unreal; print('UE', unreal.SystemLibrary.get_engine_version(), '| Map:', unreal.EditorLevelLibrary.get_editor_world().get_name())",
            mode=remote.MODE_EXEC_FILE,
        )
        print(f"Connected to node: {node.get('project_name')} ({node.get('engine_version')})")
        print_result(res)
    elif cmd == "exec":
        code = sys.argv[2]
        _, res = run_code(code, mode=remote.MODE_EXEC_FILE)
        print_result(res)
    elif cmd == "file":
        path = os.path.abspath(sys.argv[2])
        with open(path, "r", encoding="utf-8") as f:
            code = f.read()
        _, res = run_code(code, mode=remote.MODE_EXEC_FILE)
        print_result(res)
    elif cmd == "screenshot":
        w = int(sys.argv[2]) if len(sys.argv) > 2 else 1280
        h = int(sys.argv[3]) if len(sys.argv) > 3 else 720
        name = sys.argv[4] if len(sys.argv) > 4 else "ue5_capture.png"
        take_screenshot(w, h, name)
    else:
        print(f"Unknown command: {cmd}")
        sys.exit(1)


if __name__ == "__main__":
    main()
