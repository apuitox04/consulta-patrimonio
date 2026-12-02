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
    def test_documento_vinculado_en_caso_cifrado(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            source = root / "obra"
            source.mkdir()
            model_json = b'{"asset":{"version":"2.0"}}'
            model_json += b" " * (-len(model_json) % 4)
            model = struct.pack("<IIIII", 0x46546C67, 2, 20 + len(model_json), len(model_json), 0x4E4F534A)
            (source / "obra.glb").write_bytes(model + model_json)
            (source / "plano.pdf").write_bytes(b"%PDF-test")
            (source / "logo.png").write_bytes(b"logo")
            manifest = dict(version=1, name="Obra", model="obra.glb", views=[],
                            documents=[dict(title="Sección", file="plano.pdf")],
                            tour=dict(featured=[dict(title="Escalera", code="E1", document="plano.pdf")]),
                            brand=dict(name="Estudio", logo="logo.png"))
            (source / "proyecto.json").write_text(json.dumps(manifest))
            url = casos.prepare(source, root / "casos", "obra", "https://example.org/visor")
            aes = AESGCM(base64.urlsafe_b64decode(url.split("#")[1] + "=="))
            def read(name):
                data = (root / "casos" / "obra" / (name + ".bin")).read_bytes()
                return gzip.decompress(aes.decrypt(data[:12], data[12:], name.encode()))
            published = json.loads(read("ficha"))
            doc = published["documents"][0]["file"]
            self.assertEqual(published["tour"]["featured"][0]["document"], doc)
            self.assertEqual(read(doc), b"%PDF-test")
            self.assertEqual(published["brand"], dict(name="Estudio", logo="marca"))
            self.assertEqual(read("marca"), b"logo")


