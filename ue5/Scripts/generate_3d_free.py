"""
100% Free Cloud Image-to-3D Generator for 3PL Forklifts
Uses public Hugging Face Spaces (Hunyuan3D-2.1 / TRELLIS.2 / Hunyuan3D-2) via gradio_client.
Zero local GPU VRAM used, zero paid API key required.

Usage:
  python ue5/Scripts/generate_3d_free.py inspect
  python ue5/Scripts/generate_3d_free.py run <input_image> <output_glb>
"""

import os
import shutil
import sys
from gradio_client import Client, handle_file

SPACES = [
    "tencent/Hunyuan3D-2.1",
    "microsoft/TRELLIS.2",
    "tencent/Hunyuan3D-2",
    "trellis-community/TRELLIS",
]


def find_working_space():
    for sid in SPACES:
        try:
            print(f"Probing Hugging Face Space: {sid} ...", flush=True)
            client = Client(sid, verbose=False)
            api = client.view_api(return_format="dict")
            endpoints = list(api.get("named_endpoints", {}).keys())
            print(f"  OK! Endpoints: {endpoints}", flush=True)
            return sid, client, api
        except Exception as e:
            print(f"  Unavailable ({sid}): {e}", flush=True)
    raise RuntimeError("No public 3D Space reachable right now.")


def extract_glb_from_result(result):
    """Recursively find the first .glb file path in a Gradio response."""
    if isinstance(result, str) and result.lower().endswith(".glb") and os.path.exists(result):
        return result
    if isinstance(result, dict):
        for v in result.values():
            found = extract_glb_from_result(v)
            if found:
                return found
    if isinstance(result, (list, tuple)):
        for item in result:
            found = extract_glb_from_result(item)
            if found:
                return found
    return None


def load_hf_token():
    tok = os.environ.get("HF_TOKEN")
    if tok:
        return tok.strip()
    env_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))
    if os.path.exists(env_path):
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line.startswith("HF_TOKEN="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    return None


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)

    cmd = sys.argv[1].lower()
    if cmd == "inspect":
        sid, client, api = find_working_space()
        print(f"\n=== Active Space: {sid} ===")
        for ep, info in api.get("named_endpoints", {}).items():
            params = [(p.get("parameter_name"), p.get("python_type", {}).get("type"), p.get("parameter_default")) for p in info.get("parameters", [])]
            print(f"  {ep}: {params}")
        return

    if cmd == "run":
        img_path = os.path.abspath(sys.argv[2])
        out_glb = os.path.abspath(sys.argv[3])
        os.makedirs(os.path.dirname(out_glb), exist_ok=True)

        hf_token = load_hf_token()
        if not hf_token:
            raise RuntimeError("HF_TOKEN not found in environment or .env file.")

        # Try Hunyuan3D-2.1 first (PBR materials, 270s <= 300s free HF quota), fallback to Hunyuan3D-2
        for space_id, use_caption in (("tencent/Hunyuan3D-2.1", False), ("tencent/Hunyuan3D-2", True)):
            try:
                print(f"Connecting to {space_id} with authenticated HF token ...", flush=True)
                client = Client(space_id, token=hf_token, verbose=False)
                kwargs = dict(
                    image=handle_file(img_path),
                    mv_image_front=None,
                    mv_image_back=None,
                    mv_image_left=None,
                    mv_image_right=None,
                    steps=30,
                    guidance_scale=5.5,
                    seed=2026,
                    octree_resolution=320,
                    check_box_rembg=True,
                    num_chunks=8000,
                    randomize_seed=False,
                    api_name="/generation_all",
                )
                if use_caption:
                    kwargs["caption"] = ""
                print(f"Generating textured PBR 3D mesh on {space_id} ...", flush=True)
                res = client.predict(**kwargs)
                print("Raw result:", res, flush=True)
                glb = None
                if isinstance(res, (list, tuple)) and len(res) >= 2:
                    glb = extract_glb_from_result(res[1]) or extract_glb_from_result(res[0])
                if not glb:
                    glb = extract_glb_from_result(res)
                if glb:
                    shutil.copy2(glb, out_glb)
                    print(f"SUCCESS ({space_id}): Saved PBR 3D model to {out_glb} ({os.path.getsize(out_glb)} bytes)")
                    return
            except Exception as e:
                print(f"Space {space_id} failed: {e}", flush=True)
        raise RuntimeError("All Hugging Face 3D Spaces failed.")


if __name__ == "__main__":
    main()
