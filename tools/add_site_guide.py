"""Add the Site guide (tools/site_guide/README.md) to every page: a 'Site guide' button with a 30/60/90-second tour and a
site map read from the page's own menu, plus a 'Learn how to use our platform' line in Loka. One script tag before </body>
(no inline code, CSP-safe). Idempotent. Runs late in tools/rebuild_all.py so rebuilt pages keep it."""
import os, subprocess, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.exit(subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'tools', 'site_guide', 'add_site_guide.py'), os.path.join(ROOT, 'site'),
                         'assets/site-guide.js', '--skip', '^(drafts|assets|family-story)/']).returncode)
