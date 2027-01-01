# 把 render.py 算好的 PNG 壓成 WebP 放進 assets/shelf/，尺寸寫進 assets/js/shelf-data.js。
# 用法（repo 根目錄，需要 cwebp）：python3 tools/blender/pack.py <render.py 的輸出資料夾>
# 只會更新資料夾裡有的那幾本，其他書不動。做完要跑 python3 tools/stamp_assets.py。
import hashlib, json, pathlib, re, subprocess, sys
SRC = pathlib.Path(sys.argv[1])
ROOT = pathlib.Path(__file__).resolve().parents[2]
DST, JS = ROOT / "assets/shelf", ROOT / "assets/js/shelf-data.js"
HEAD = "// 由 tools/blender/pack.py 產生，不要手改。尺寸單位是書櫃的 1 格 px；[寬, 高, 原點 x, 原點 y, 佔寬, 書高]\nvar SHELF_ART = "


def webp(png, to, q):
    to.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["cwebp", "-quiet", "-q", str(q), "-alpha_q", "85", "-m", "6", "-sharp_yuv", str(png), "-o", str(to)], check=True)


def row(m):
    return [round(m[k], 1) for k in ("w", "h", "ax", "ay", "adv", "tall") if k in m]


art = json.loads(re.search(r"var SHELF_ART = (.*);", JS.read_text("utf-8"), re.S)[1]) if JS.exists() else {"case": {}, "props": {}, "books": {}}
for what in ("case", "props", "books"):
    mf = SRC / f"{what}.json"
    if not mf.exists():
        continue
    for name, m in json.loads(mf.read_text("utf-8")).items():
        if what == "books":
            art["books"][name] = {kind: row(v) for kind, v in m.items()}
            for kind in m:
                webp(SRC / f"{name}-{kind}.png", DST / "books" / f"{name}-{kind}.webp", 78)
        else:
            art[what][name] = row(m)
            webp(SRC / f"{name}.png", DST / f"{name}.webp", 80)
h = hashlib.sha256()
for f in sorted(DST.rglob("*.webp")):
    h.update(f.read_bytes())
art["v"] = h.hexdigest()[:8]                                  # 圖重算過，網址就會變，不會拿到舊快取
parts = [f'"v": {json.dumps(art["v"])}'] + [f'"{w}": {{\n' + ",\n".join(f"  {json.dumps(n)}: {json.dumps(v)}" for n, v in art[w].items()) + "\n}" for w in ("case", "props", "books")]
JS.write_text(HEAD + "{" + ",\n".join(parts) + "};\n", "utf-8")
print("書", len(art["books"]), "本，素材合計", round(sum(f.stat().st_size for f in DST.rglob("*") if f.is_file()) / 1024), "KB")
