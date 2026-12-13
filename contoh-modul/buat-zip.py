"""Bungkus folder modul ini jadi zip siap pasang di Orin.  python buat-zip.py  -> rilis/<id>-<versi>.zip"""
import json, os, zipfile, hashlib
dasar = os.path.dirname(os.path.abspath(__file__))
m = json.load(open(os.path.join(dasar, "manifest.json"), encoding="utf-8"))
lewati = {"_orin", "rilis", "buat-zip.py", "PANDUAN.md", "__pycache__"}
keluar = os.path.join(dasar, "rilis", f"{m['id']}-{m['versi']}.zip")
os.makedirs(os.path.dirname(keluar), exist_ok=True)
with zipfile.ZipFile(keluar, "w", zipfile.ZIP_DEFLATED) as z:
    for akar, dirs, files in os.walk(dasar):
        dirs[:] = [d for d in dirs if d not in lewati]
        for f in files:
            if f in lewati: continue
            jalur = os.path.join(akar, f)
            z.write(jalur, os.path.relpath(jalur, dasar).replace(os.sep, "/"))
print(keluar)
print("sha256", hashlib.sha256(open(keluar, "rb").read()).hexdigest())
