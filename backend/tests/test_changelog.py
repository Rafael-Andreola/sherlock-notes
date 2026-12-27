import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_the_newest_changelog_section_is_the_app_version():
    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    versions = re.findall(r"^## (\d+\.\d+\.\d+\S*) - \d{4}-\d{2}-\d{2}$", changelog, re.MULTILINE)
    assert versions, "CHANGELOG.md has no version section"
    assert versions[0] == package["version"]


def test_the_changelog_is_plain_text():
    # The app shows each line as written, so Markdown marks would appear on screen.
    changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    entries = changelog[changelog.index("\n## ") :]
    assert not re.findall(r"\*\*|__|`|\]\(", entries)
