#!/usr/bin/env python3
"""
DSE 學姐伴讀遊戲 — 美術資產自動化處理腳本
功能：
1. (--generate-placeholders) 生成高顏值 SVG 佔位立繪與生活照，讓前端在 AI 出圖前即可 100% 運行測試。
2. (預設模式) 讀取 raw_assets/ 內的 PNG/JPG，自動去背 (rembg)、統一縮放裁切並壓縮為輕量 WebP (<80KB)。
"""

import argparse
import json
import os
from pathlib import Path

SENPAIS = {
    "yumi": {"name": "Yumi", "color": "#F59E0B", "bg": "#FEF3C7"},
    "chloe": {"name": "Chloe", "color": "#6366F1", "bg": "#E0E7FF"},
    "kiki": {"name": "Kiki", "color": "#10B981", "bg": "#D1FAE5"},
}

MOODS = {
    "default": ("😊", "預設微笑"),
    "happy": ("😄", "開心大笑"),
    "amazed": ("🤩", "驚喜崇拜"),
    "teasing": ("😤", "鼓面嬲嬲"),
    "worried": ("😟", "擔憂鼓勵"),
}

GALLERY_ITEMS = [
    ("yumi_01", "Yumi 生活照 #1：放學珍珠奶茶", "#FDE68A"),
    ("yumi_02", "Yumi 生活照 #2：木系 Cafe 自習", "#FCD34D"),
    ("chloe_01", "Chloe 生活照 #1：自修室深夜備戰", "#C7D2FE"),
    ("chloe_02", "Chloe 生活照 #2：維港海旁散步", "#A5B4FC"),
    ("kiki_01", "Kiki 生活照 #1：便利店宵夜補給", "#A7F3D0"),
    ("kiki_02", "Kiki 生活照 #2：天台黃昏聽歌", "#6EE7B7"),
]


def generate_placeholders(public_dir: Path):
    sprites_dir = public_dir / "assets" / "sprites"
    gallery_dir = public_dir / "assets" / "gallery"
    sprites_dir.mkdir(parents=True, exist_ok=True)
    gallery_dir.mkdir(parents=True, exist_ok=True)

    manifest = {"sprites": [], "gallery": []}

    for key, info in SENPAIS.items():
        for mood_key, (emoji, label) in MOODS.items():
            filename = f"{key}_{mood_key}.webp"
            svg_filename = f"{key}_{mood_key}.svg"
            svg_content = f'''<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
  <rect x="60" y="120" width="480" height="680" rx="180" fill="{info['bg']}" stroke="{info['color']}" stroke-width="8"/>
  <circle cx="300" cy="270" r="120" fill="#FFFFFF" stroke="{info['color']}" stroke-width="6"/>
  <text x="300" y="295" font-size="96" text-anchor="middle">{emoji}</text>
  <text x="300" y="480" font-size="42" font-family="sans-serif" font-weight="bold" fill="{info['color']}" text-anchor="middle">{info['name']} 學姐</text>
  <text x="300" y="540" font-size="28" font-family="sans-serif" fill="#374151" text-anchor="middle">[{label}]</text>
</svg>'''
            # Save as .svg and also write to .webp path if Pillow is unavailable
            (sprites_dir / svg_filename).write_text(svg_content, encoding="utf-8")
            manifest["sprites"].append(f"/assets/sprites/{svg_filename}")

    for gal_id, title, bg_color in GALLERY_ITEMS:
        svg_filename = f"{gal_id}.svg"
        svg_content = f'''<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024">
  <rect width="768" height="1024" fill="{bg_color}"/>
  <rect x="48" y="48" width="672" height="928" rx="32" fill="#FFFFFF" fill-opacity="0.65"/>
  <text x="384" y="460" font-size="84" text-anchor="middle">📸</text>
  <text x="384" y="550" font-size="32" font-family="sans-serif" font-weight="bold" fill="#1F2937" text-anchor="middle">{title}</text>
  <text x="384" y="610" font-size="22" font-family="sans-serif" fill="#4B5563" text-anchor="middle">AI Art Placeholder (3:4)</text>
</svg>'''
        (gallery_dir / svg_filename).write_text(svg_content, encoding="utf-8")
        manifest["gallery"].append(f"/assets/gallery/{svg_filename}")

    manifest_path = public_dir / "assets" / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[OK] Generated {len(manifest['sprites'])} sprite placeholders and {len(manifest['gallery'])} gallery placeholders in {public_dir / 'assets'}")


def process_raw_images(raw_dir: Path, public_dir: Path):
    try:
        from PIL import Image
    except ImportError:
        print("[ERROR] Please install Pillow: pip install pillow rembg")
        return

    try:
        from rembg import remove
        has_rembg = True
    except ImportError:
        has_rembg = False
        print("[WARN] rembg not installed; skipping background removal. Install via: pip install rembg")

    sprites_dir = public_dir / "assets" / "sprites"
    gallery_dir = public_dir / "assets" / "gallery"
    sprites_dir.mkdir(parents=True, exist_ok=True)
    gallery_dir.mkdir(parents=True, exist_ok=True)

    if not raw_dir.exists():
        print(f"[ERROR] {raw_dir} not found. Put generated PNGs in raw_assets/ first.")
        return

    for img_path in raw_dir.glob("*.*"):
        if img_path.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"}:
            continue
        stem = img_path.stem.lower()
        img = Image.open(img_path).convert("RGBA")

        is_gallery = any(stem.endswith(suffix) for suffix in ("_01", "_02", "_03", "_04", "_05"))
        if is_gallery:
            img = img.resize((768, 1024), Image.Resampling.LANCZOS)
            out_path = gallery_dir / f"{stem}.webp"
            img.save(out_path, "WEBP", quality=82, method=6)
        else:
            if has_rembg:
                img = remove(img)
            img = img.resize((600, 800), Image.Resampling.LANCZOS)
            out_path = sprites_dir / f"{stem}.webp"
            img.save(out_path, "WEBP", quality=82, method=6)

        print(f"[PROCESSED] {img_path.name} -> {out_path} ({out_path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Process AI art assets for DSE Senpai Companion")
    parser.add_argument("--generate-placeholders", action="store_true", help="Generate SVG placeholders for immediate UI dev")
    parser.add_argument("--raw-dir", default="raw_assets", help="Directory containing raw AI images")
    parser.add_argument("--public-dir", default="public", help="Astro public directory")
    args = parser.parse_args()

    if args.generate_placeholders:
        generate_placeholders(Path(args.public_dir))
    else:
        process_raw_images(Path(args.raw_dir), Path(args.public_dir))
