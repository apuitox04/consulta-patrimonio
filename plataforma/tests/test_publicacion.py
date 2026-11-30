import base64
import gzip
import importlib.util
import json
import struct
import tempfile
import unittest
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

spec = importlib.util.spec_from_file_location("casos", Path(__file__).resolve().parents[1] / "herramientas/preparar_caso.py")
casos = importlib.util.module_from_spec(spec)
spec.loader.exec_module(casos)


class CasoCompartido(unittest.TestCase):
    def test_destino_cifrado_y_reutilizacion(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            source = root / "campo"
            source.mkdir()
            (source / "toma.jpg").write_bytes(b"fixture")
            model_json = b'{"asset":{"version":"2.0"},"scenes":[{}]}'
            model_json += b" " * (-len(model_json) % 4)
            model = struct.pack("<IIIII", 0x46546C67, 2, 20 + len(model_json), len(model_json), 0x4E4F534A) + model_json
            (source / "modelo.glb").write_bytes(model)
            view = dict(name="Acceso", eye=[0, 1, 0], target=[1, 1, 0], photo="toma.jpg", caption="Acceso")
            manifest = dict(version=1, name="Proyecto de prueba", model="modelo.glb", views=[view, view])
            (source / "proyecto.json").write_text(json.dumps(manifest))
            args = source, root / "casos", "muestra", "https://example.org/plataforma/"
            url = casos.prepare(*args)
            aes = AESGCM(base64.urlsafe_b64decode(url.split("#")[1] + "=="))
            dest = root / "casos/muestra"

            def read(name):
                data = (dest / (name + ".bin")).read_bytes()
                return gzip.decompress(aes.decrypt(data[:12], data[12:], name.encode()))

            self.assertEqual({p.name for p in dest.iterdir()}, {"ficha.bin", "foto0.bin", "modelo.bin"})
            self.assertEqual(read("modelo"), model)
            self.assertEqual(read("foto0"), b"fixture")
            self.assertEqual([v["photo"] for v in json.loads(read("ficha"))["views"]], ["foto0", "foto0"])
            with self.assertRaises(FileExistsError):
                casos.prepare(*args)
