#!/bin/sh
# After adding text in data/atlas-courses/: rebuild the pages that depend on it, then undo the unrelated
# pages that seo_pass and sync_share_tags rewrite on every run. Run from the repository root.
set -e
python3 tools/build_atlas_courses.py
python3 tools/build_sector_pages.py
python3 tools/build_sector_worlds70.py
python3 tools/open_to_search.py >/dev/null
python3 tools/build_sitemap.py
python3 tools/sync_share_tags.py
python3 tools/seo_pass.py
python3 tools/add_pathway_lessons.py
git status --short | grep -v "pathway-course\|site/sector-world-\|tools/\|data/atlas\|sitemap.xml\|pathways-atlas.js\|pathways-v2.json" | awk '{print $2}' | xargs -r git checkout --
