import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import ROOT, build, metadata
from place_pages import load_sources


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        shutil.copytree(ROOT / "web", self.root / "web")
        shutil.copyfile(ROOT / "tool.json", self.root / "tool.json")
        shutil.copyfile(ROOT / "README.md", self.root / "README.md")

    def edit(self, **changes):
        tool = json.loads((self.root / "tool.json").read_text())
        tool.update(changes)
        (self.root / "tool.json").write_text(json.dumps(tool))

    def test_build_is_scoped_to_web_and_escapes_metadata(self):
        (self.root / "private.txt").write_text("must not publish")
        self.edit(title='<img src=x onerror="bad()">')
        build(self.root)
        page = (self.root / "dist/index.html").read_text()
        self.assertIn('&lt;img', page)
        self.assertNotIn('<img', page)
        self.assertNotIn('{{', page)
        self.assertRegex(page, r'href="\./style\.css\?v=[a-f0-9]{16}"')
        self.assertFalse((self.root / "dist/private.txt").exists())
        self.assertTrue((self.root / "dist/.nojekyll").exists())

    def test_terminal_calls_use_the_entire_trip_and_same_edition(self):
        data = self.root / "sample/data"
        data.mkdir(parents=True)
        sample = {"sha256": "new", "trips": [["inbound"], ["outbound"]], "stop_times": 4,
                  "stops": [{"id": "bay", "bucket": 0}, {"id": "street", "bucket": 1}]}
        (data / "index.json").write_text(json.dumps(sample))

        def write_shard(n, stop, rows, edition="new"):
            shard = {"schema": 1, "edition": edition, "stops": {stop: rows}}
            (data / f"stops-{n}.json").write_text(json.dumps(shard))

        write_shard(0, "bay", [[0, 300, 10, 0], [1, 360, 1, 0]])
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            load_sources(data.parent)
        write_shard(1, "street", [[0, 240, 9, 0], [1, 420, 2, 0]], "old")
        with self.assertRaisesRegex(ValueError, "edition"):
            load_sources(data.parent)
        write_shard(1, "street", [[0, 240, 10, 0], [1, 420, 2, 0]])
        with self.assertRaisesRegex(ValueError, "duplicate"):
            load_sources(data.parent)
        write_shard(1, "street", [[0, 240, 9, 0], [1, 420, 2, 0]])
        _, index = load_sources(data.parent)
        self.assertEqual(index["final_sequences"], [10, 2])

    def test_reporting_is_scoped_to_initialized_coolcode_tools(self):
        for owner, slug, enabled in [
            ("jsdyer", "coolcode-tool-template", False),
            ("another-owner", "my-tool", False),
            ("jsdyer", "my-tool", True),
        ]:
            with self.subTest(owner=owner, slug=slug):
                self.edit(id=slug, url=f"/{slug}/", source=f"https://github.com/{owner}/{slug}")
                build(self.root)
                page = (self.root / "dist/index.html").read_text()
                self.assertEqual('/assets/tool-metrics.js' in page, enabled)
                self.assertEqual(f'https://coolcode.ca/report/?tool={slug}' in page, enabled)
                self.assertNotIn("{{", page)

    def test_url_matches_tool_id(self):
        self.edit(url="/different/")
        with self.assertRaises(ValueError): metadata(self.root)

    def test_requires_a_source_sentence_and_a_guide_note(self):
        (self.root / "README.md").write_text("# A tool")
        with self.assertRaisesRegex(ValueError, "README note"):
            metadata(self.root)
        self.edit(data_info={"mode": "local", "detail": ""})
        with self.assertRaisesRegex(ValueError, "homepage card"):
            metadata(self.root)

    def test_browser_access_is_explicit(self):
        self.edit(access="install")
        with self.assertRaisesRegex(ValueError, "immediately usable"):
            metadata(self.root)

    def test_failed_build_keeps_existing_output(self):
        build(self.root)
        existing = (self.root / "dist/index.html").read_bytes()
        self.edit(source="javascript:bad()")
        with self.assertRaises(ValueError): build(self.root)
        self.assertEqual((self.root / "dist/index.html").read_bytes(), existing)


if __name__ == "__main__": unittest.main()
