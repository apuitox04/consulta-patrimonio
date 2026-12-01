"""Prepara un caso cifrado para GitHub Pages. Ejecutar con Python 3.10+."""
import argparse
import base64
import gzip
import json
import math
import os
import re
import shutil
import struct
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes


def encrypt(source, target, key, name):
    iv = os.urandom(12)
    enc = Cipher(algorithms.AES(key), modes.GCM(iv)).encryptor()
    enc.authenticate_additional_data(name.encode())
    with target.open("xb") as out:
        out.write(iv)

        class Compressed:
            def write(self, data):
                out.write(enc.update(data))
                return len(data)

        with gzip.GzipFile(fileobj=Compressed(), mode="wb", mtime=0) as packed:
            shutil.copyfileobj(source, packed, length=1024 * 1024)
        out.write(enc.finalize())
        out.write(enc.tag)


def prepare(source_dir, cases, slug, site):
    import io

    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,63}", slug):
        raise ValueError("Código de proyecto no válido.")
    page = urlsplit(site)
    if page.scheme not in ("http", "https") or not page.netloc or page.query or page.fragment:
        raise ValueError("Indica la dirección de la plataforma sin parámetros ni clave.")
    root = source_dir.resolve(strict=True)

    def source(name):
        path = (root / name).resolve(strict=True)
        if not path.is_file() or not path.is_relative_to(root):
            raise ValueError("El archivo debe pertenecer a la carpeta de origen.")
        return path

    manifest = json.loads(source("proyecto.json").read_text(encoding="utf-8-sig"))
    if manifest.get("version") != 1 or not isinstance(manifest.get("name"), str) or not manifest["name"].strip():
        raise ValueError("Revisa la versión y el nombre en proyecto.json.")
    model = source(manifest["model"])
    with model.open("rb") as f:
        if f.read(12) != struct.pack("<III", 0x46546C67, 2, model.stat().st_size):
            raise ValueError("Se requiere un GLB 2.0 autocontenido.")
    files = {"modelo": model}
    photos = {}
    views = manifest["views"]
    if not isinstance(views, list):
        raise ValueError("views debe ser una lista.")
    for v in views:
        def vector(x):
            return isinstance(x, list) and len(x) == 3 and all(type(i) in (int, float) and math.isfinite(i) for i in x)
        if not v.get("name") or not vector(v.get("eye")) or not vector(v.get("target")) or v["eye"] == v["target"]:
            raise ValueError("Revisa el nombre, origen y destino de las cámaras.")
        if "fov" in v and not 10 <= v["fov"] <= 135:
            raise ValueError("El campo visual vertical debe estar entre 10 y 135 grados.")
        if "photo" in v:
            photo = source(v["photo"])
            if not v.get("caption"):
                raise ValueError("Cada fotografía necesita un pie.")
            if photo not in photos:
                photos[photo] = "foto" + str(len(photos))
                files[photos[photo]] = photo
            v["photo"] = photos[photo]
    doc_keys = {}
    for i, doc in enumerate(manifest.get("documents", [])):
        original = doc["file"]
        name = "doc" + str(i)
        files[name] = source(original)
        doc["file"] = name
        doc_keys[original] = name
    for feature in manifest.get("tour", {}).get("featured", []):
        if "document" in feature:
            feature["document"] = doc_keys[feature["document"]]
    if "survey" in manifest:
        files["captura"] = source(manifest["survey"]["file"])
        manifest["survey"]["file"] = "captura"
    brand = manifest.get("brand")
    if isinstance(brand, dict) and "logo" in brand:
        files["marca"] = source(brand["logo"])
        brand["logo"] = "marca"
    manifest.pop("sharedAssets", None)
    manifest.update(id=slug, model="modelo")
    key = os.urandom(16)
    cases.mkdir(parents=True, exist_ok=True)
    target = cases / slug
    if target.exists():
        raise FileExistsError("Ya existe ese caso. Utiliza otro código para conservar la publicación anterior.")
    with tempfile.TemporaryDirectory(dir=cases) as temp:
        stage = Path(temp) / slug
        stage.mkdir()
        for name, path in files.items():
            with path.open("rb") as f:
                encrypt(f, stage / (name + ".bin"), key, name)
        data = io.BytesIO(json.dumps(manifest, ensure_ascii=False).encode())
        encrypt(data, stage / "ficha.bin", key, "ficha")
        stage.rename(target)
    token = base64.urlsafe_b64encode(key).decode().rstrip("=")
    return site.rstrip("/") + "/?p=" + slug + "#" + token


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("carpeta", type=Path)
    cli.add_argument("codigo")
    cli.add_argument("--destino", type=Path, default=Path(__file__).resolve().parents[1] / "casos")
    cli.add_argument("--sitio", default="https://apuitox04.github.io/consulta-patrimonio/plataforma/")
    args = cli.parse_args()
    print(prepare(args.carpeta, args.destino, args.codigo, args.sitio))
