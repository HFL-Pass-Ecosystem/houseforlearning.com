# Held course text

Full text for the 203 healthcare pathway courses (P37 to P42), in the same line format as `data/atlas-courses/`.

Nothing in this folder is built or published. `tools/build_atlas_courses.py` reads only `data/atlas-courses/`.

The text names no doses, drug amounts or clinical thresholds, and places every clinical task under the employer's policy and a registered professional's supervision. A registered nurse or pharmacist named by the owner checks each file. To publish a checked file, move it into `data/atlas-courses/` and run `tools/after_atlas.sh`.
