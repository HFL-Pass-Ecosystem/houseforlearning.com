"""Make a site's site-guide.js from the shared engine and that site's settings (JSON)."""
import json, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
def make(cfg_path, out_js, out_css=None):
    cfg = json.load(open(cfg_path, encoding='utf-8'))
    eng = open(os.path.join(HERE, 'engine.js'), encoding='utf-8').read()
    js = eng.replace('__CONFIG__', json.dumps(cfg, ensure_ascii=False, indent=1))
    open(out_js, 'w', encoding='utf-8').write(js)
    if out_css:
        open(out_css, 'w', encoding='utf-8').write(open(os.path.join(HERE, 'site-guide.css'), encoding='utf-8').read())
if __name__ == '__main__':
    make(*sys.argv[1:])
