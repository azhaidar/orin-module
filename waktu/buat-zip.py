"""Bungkus modul Waktu jadi zip siap pasang di Orin (Modul > Pasang dari zip).
Jalankan dari folder ini:  python buat-zip.py   -> rilis/waktu-<versi>.zip
Folder _orin (salinan SDK untuk uji di browser), rilis, dan berkas ini tidak ikut."""
import json, os, zipfile, hashlib
dasar = os.path.dirname(os.path.abspath(__file__))
versi = json.load(open(os.path.join(dasar, "manifest.json"), encoding="utf-8"))["versi"]
lewati = {"_orin", "rilis", "buat-zip.py", "PETUNJUK.md", "README.md", "__pycache__"}
keluar = os.path.join(dasar, "rilis", f"waktu-{versi}.zip")
os.makedirs(os.path.dirname(keluar), exist_ok=True)
with zipfile.ZipFile(keluar, "w", zipfile.ZIP_DEFLATED) as z:
    for akar, dirs, files in os.walk(dasar):
        rel = os.path.relpath(akar, dasar)
        if rel.split(os.sep)[0] in lewati: continue
        for f in files:
            if rel == "." and f in lewati: continue
            jalur = os.path.join(akar, f)
            z.write(jalur, os.path.relpath(jalur, dasar).replace(os.sep, "/"))
sha = hashlib.sha256(open(keluar, "rb").read()).hexdigest()
print(keluar); print("sha256", sha)
