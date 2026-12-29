#!/usr/bin/env python3
"""Put a "copy prompt" button into every detail panel that has a prompt.

The site keeps one detail panel per work. A work that ships an AI prompt gets
a third action in its panel, next to "open work" and "source". This script
reads the generated prompts/<slug>.json files and patches index.html in place,
so the buttons and the prompt files can never disagree.

Run from the site repository root:

    python3 scripts/add_prompt_buttons.py
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PROMPTS = ROOT / "prompts"
INDEX = ROOT / "index.html"

# a few panels are not named after the work they show
ALIASES = {
    "globe": "contributors-globe",
    "corridor": "bookmark-hall",
    "orbit-detail-panel": "pixel-orbit",
    "dual-track-card-space-panel": "3-sy",
}

BUTTON = (
    '          <button class="prompt-link" type="button" data-prompt-copy="{slug}">'
    '<span data-i18n="action.prompt" data-prompt-label>复制提示词</span></button>'
)


def panel_blocks(html):
    pattern = re.compile(
        r'(<section\b[^>]*class="[^"]*work-detail[^"]*"[^>]*id="([^"]+)"[^>]*>)(.*?)(</section>)',
        re.S,
    )
    return pattern


def main():
    html = INDEX.read_text(encoding="utf-8")
    available = {path.stem for path in PROMPTS.glob("*.json")}
    added = []
    skipped = []

    def replace(match):
        open_tag, panel_id, body, close_tag = match.group(1), match.group(2), match.group(3), match.group(4)
        slug = panel_id[:-len("-work-panel")] if panel_id.endswith("-work-panel") else panel_id
        slug = ALIASES.get(slug, slug)
        if slug not in available:
            skipped.append(panel_id + " (no prompt for " + slug + ")")
            return match.group(0)
        if "data-prompt-copy=" in body:
            return match.group(0)
        actions = re.search(r'<div class="detail-actions">(.*?)</div>', body, re.S)
        if not actions:
            skipped.append(panel_id + " (no detail-actions)")
            return match.group(0)
        new_body = body[: actions.end(1)] + "\n" + BUTTON.format(slug=slug) + body[actions.end(1):]
        added.append(slug)
        return open_tag + new_body + close_tag

    html = panel_blocks(html).sub(replace, html)
    INDEX.write_text(html, encoding="utf-8")
    print("added %d buttons" % len(added))
    for slug in added:
        print("  + " + slug)
    if skipped:
        print("skipped %d panels" % len(skipped))
        for line in skipped:
            print("  - " + line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
