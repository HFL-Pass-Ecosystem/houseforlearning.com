# Daily web refresh section (draft)

Shows approved daily items (title, source, date, link) from `data/web-refresh/latest.json`.
The section hides itself while the file has no items, so adding it changes nothing today.

Added near the foot of `site/index.html` (before `</main>`).

    <section id="web-refresh" class="sec" data-src="data/web-refresh/latest.json"></section>
    <script src="assets/web-refresh.js" defer></script>

The file is produced by `daily-refresh/` in HFL-Pass-Ecosystem/ahfl-workspace (approved items only) and copied here by a separate approved step.
