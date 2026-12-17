"""Controlled Python worker for OpenDCAI/GameFactory-3A integration.

Reads a single JSON request from stdin:
  { "action": "probe_capabilities" | "generate_3d_bundle", "payload": {...} }
and writes a single JSON response to stdout.
"""
from __future__ import annotations

import importlib.util
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

SAFE_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


def find_repo_root() -> Path:
    here = Path(__file__).resolve()
    for parent in here.parents:
        if (parent / "vendor" / "gamefactory-3a").is_dir():
            return parent
    raise FileNotFoundError("Could not locate vendor/gamefactory-3a from worker path")


def probe_capabilities(repo_root: Path) -> dict[str, Any]:
    vendor_dir = repo_root / "vendor" / "gamefactory-3a"
    code_asset_path = vendor_dir / "operators" / "gen_3d_object" / "funcs" / "code_asset.py"
    glb_writer_path = vendor_dir / "models" / "common" / "glb_writer.py"

    has_vendor = vendor_dir.is_dir()
    has_code_asset = code_asset_path.is_file() and glb_writer_path.is_file()
    has_torch = importlib.util.find_spec("torch") is not None
    has_bpy = importlib.util.find_spec("bpy") is not None

    cuda_available = False
    vram_mb = 0
    if has_torch:
        try:
            import torch  # type: ignore
            cuda_available = bool(torch.cuda.is_available())
            if cuda_available:
                props = torch.cuda.get_device_properties(0)
                vram_mb = int(props.total_memory / (1024 * 1024))
        except Exception:
            cuda_available = False

    has_tripo = bool(os.environ.get("TRIPO_API_KEY", "").strip())
    has_meshy = bool(os.environ.get("MESHY_API_KEY", "").strip())
    has_tokenhub = bool(os.environ.get("TOKENHUB_API_KEY", "").strip())

    capabilities = [
        {
            "id": "3d_object_code_glb",
            "name": "3D GLB Mesh Composition (code_asset + glb_writer)",
            "status": "available_locally" if has_code_asset else "unavailable",
            "provider": "gamefactory-3a/code_asset",
            "hardwareNote": "Runs locally on CPU using Python stdlib (0 MB VRAM).",
        },
        {
            "id": "3d_object_trellis2",
            "name": "Image/Text-to-3D (TRELLIS.2 / Cloud 3D)",
            "status": (
                "available_external"
                if (has_tripo or has_meshy or has_tokenhub)
                else ("requires_hardware" if (not cuda_available or vram_mb < 16000) else "requires_installation")
            ),
            "provider": "trellis2 / tripo / meshy",
            "hardwareNote": "Local TRELLIS.2 requires >=16 GB VRAM + CUDA; RTX 3050 (6 GB) uses code_asset GLB or external API.",
        },
        {
            "id": "3d_scene_worldmirror",
            "name": "3D Scene Reconstruction (WorldMirror / WorldPlay)",
            "status": "requires_hardware" if (not cuda_available or vram_mb < 16000) else "requires_installation",
            "provider": "worldmirror / worldplay",
            "hardwareNote": "WorldMirror (~1.5 GB) & WorldPlay (~90 GB) require PyTorch CUDA; procedural Three.js terrain + GLB props active locally.",
        },
        {
            "id": "motion_puppeteer",
            "name": "Rigging & Motion Synthesis (Puppeteer / MoMask)",
            "status": "requires_installation" if not (has_torch and has_bpy) else "available_locally",
            "provider": "puppeteer / momask",
            "hardwareNote": "Requires PyTorch CUDA + Blender bpy; Three.js procedural AnimationClip runtime active locally.",
        },
        {
            "id": "audio_woosh",
            "name": "3D Game Audio & SFX (Qwen3-TTS / Woosh-DFlow)",
            "status": "requires_installation" if not has_torch else "available_locally",
            "provider": "qwen3-tts / woosh-dflow",
            "hardwareNote": "Requires PyTorch weights; WebAudio procedural SFX & music fallback active locally.",
        },
    ]

    return {
        "ok": True,
        "pythonVersion": sys.version.split()[0],
        "vendorPresent": has_vendor,
        "codeAssetReady": has_code_asset,
        "hasTorch": has_torch,
        "cudaAvailable": cuda_available,
        "vramMb": vram_mb,
        "capabilities": capabilities,
    }


def generate_3d_bundle(repo_root: Path, payload: dict[str, Any]) -> dict[str, Any]:
    vendor_dir = repo_root / "vendor" / "gamefactory-3a"
    if str(vendor_dir) not in sys.path:
        sys.path.insert(0, str(vendor_dir))

    from operators.gen_3d_object.funcs.code_asset import build_code_asset  # type: ignore

    out_dir_raw = str(payload.get("outDir") or "").strip()
    if not out_dir_raw:
        raise ValueError("outDir is required")
    out_dir = Path(out_dir_raw).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    items = payload.get("items")
    if not isinstance(items, list) or not items:
        raise ValueError("items must be a non-empty list")

    results: list[dict[str, Any]] = []
    for item in items:
        asset_id = str(item.get("id") or "").strip()
        if not SAFE_ID_RE.match(asset_id):
            raise ValueError(f"Unsafe asset id: {asset_id!r}")
        role = str(item.get("role") or "prop")
        spec = item.get("spec")
        if not isinstance(spec, dict):
            raise ValueError(f"Missing spec dict for asset {asset_id}")

        target_path = (out_dir / f"{asset_id}.glb").resolve()
        if target_path.parent != out_dir:
            raise ValueError("Path traversal detected")

        report = build_code_asset(spec, str(target_path), strict=True)
        glb_ok = bool(report.get("ok")) and target_path.is_file() and target_path.stat().st_size > 12
        if glb_ok:
            with target_path.open("rb") as f:
                magic = f.read(4)
            glb_ok = magic == b"glTF"

        results.append(
            {
                "id": asset_id,
                "role": role,
                "subject": report.get("subject", asset_id),
                "ok": glb_ok,
                "glbPath": str(target_path) if glb_ok else None,
                "relativePath": f"assets/3d/{asset_id}.glb",
                "sizeBytes": target_path.stat().st_size if glb_ok else 0,
                "triangles": int(report.get("triangles") or 0),
                "bounds": report.get("bounds"),
                "forwardAxis": report.get("forward_axis", "+z"),
                "scaleMetres": report.get("scale_hint_metres"),
                "partIds": report.get("part_ids", []),
                "warnings": report.get("warnings", []),
                "failures": report.get("failures", []),
                "provider": "gamefactory-3a/code_asset",
                "licence": "Apache-2.0",
                "commercialSafe": "yes",
            }
        )

    return {
        "ok": all(r["ok"] for r in results),
        "assets": results,
    }


def main() -> int:
    try:
        raw = sys.stdin.read()
        req = json.loads(raw) if raw.strip() else {}
        action = req.get("action")
        payload = req.get("payload") or {}
        repo_root = find_repo_root()

        if action == "probe_capabilities":
            out = probe_capabilities(repo_root)
        elif action == "generate_3d_bundle":
            out = generate_3d_bundle(repo_root, payload)
        else:
            out = {"ok": False, "error": f"Unknown action: {action!r}"}

        sys.stdout.write(json.dumps(out))
        return 0 if out.get("ok", False) else 1
    except Exception as exc:
        sys.stdout.write(json.dumps({"ok": False, "error": str(exc)}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

