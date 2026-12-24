import tempfile
import unittest
from pathlib import Path
from install import install


class Install(unittest.TestCase):
    def test_copy_and_prevent_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            src=Path(tmp)/"source"
            src.mkdir()
            (src/"data").mkdir()
            (src/"data"/"private.db").write_text("private")
            (src/"server.py").write_text("new")
            dest=Path(tmp)/"github"/"obsidianfeed"
            self.assertEqual(install(src,dest),dest.resolve())
            self.assertEqual((dest/"server.py").read_text(),"new")
            self.assertFalse((dest/"data").exists())
            (dest/"server.py").write_text("keep")
            with self.assertRaises(FileExistsError):
                install(src,dest)
            self.assertEqual((dest/"server.py").read_text(),"keep")
            self.assertEqual(install(dest,dest),dest.resolve())
            with self.assertRaises(ValueError):
                install(src,src/"nested")
