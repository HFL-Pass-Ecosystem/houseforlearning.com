"""Writes site/my-spaces.html: the door from this site's sign-in to the shared members pages (netlify/functions/member-spaces.mjs).
Head, menu and footer come from site/members.html, so run this again after those change. Also puts the hidden "My spaces"
button on My page; members.js shows it only when the join is switched on.
Run: python3 tools/build_my_spaces.py"""
import os, re

SITE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "site")
DESC = "My spaces: the pages for customers, partners and people who work with House for Learning, opened with your usual login."
TRAP = '<div class="vh" aria-hidden="true"><label for="ms-website">Leave this empty</label><input id="ms-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>'
MAIN = f'''<main id="main" tabindex="-1">
<section class="hero" aria-labelledby="h1"><div class="wrap hero-grid has-tarang"><div><p class="kicker">members</p><h1 id="h1">My spaces</h1><p>Pages made for you as a customer, a partner or someone who works with us. Your usual House for Learning login opens them.</p></div><div class="tarang-panel" data-tarang data-palette="site-houseforlearning" aria-hidden="true"></div></div></section>
<section class="sec alt" aria-labelledby="ms-h"><div class="wrap"><div class="sec-head"><p class="kicker">your access</p><h2 id="ms-h">Where you stand</h2></div><div class="sec-body"><div id="my-spaces">
<p class="form-status" data-say role="status" tabindex="-1">Checking your access. This can take up to a minute.</p>
<p data-for="new" hidden><button class="btn" type="button" data-ask>Ask our team for access</button></p>
<form class="contact" action="#" method="post" data-for="connect" aria-labelledby="ms-c" hidden><h3 id="ms-c">Connect the account you already have</h3>{TRAP}<div class="field"><label for="ms-user">Sign-in name for the members pages</label><input type="text" id="ms-user" name="user" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="60" required></div><div class="field"><label for="ms-pw">Password for the members pages</label><input type="password" id="ms-pw" name="password" autocomplete="current-password" maxlength="200" required></div><div><button class="btn" type="submit">Connect and open</button></div><p>You do this once. <a data-members="/members/forgot">Forgot that password?</a></p></form>
<p data-for="login" hidden><a class="btn" href="login.html?next=my-spaces.html">Log in</a></p>
<p data-for="own" hidden><a class="btn" data-members="/members/login?own=1">Open the members sign-in</a></p>
<p data-for="retry" hidden><button class="btn" type="button" data-retry>Try again</button></p>
<p><a href="choose-your-space.html">See what each space is for</a> &middot; <a href="members.html">Back to My page</a> &middot; <a href="contact.html">Contact us</a></p>
</div></div></div></section>
</main>'''
BUTTON = ' <a class="btn btn-ghost" href="my-spaces.html" data-spaces hidden>My spaces</a>'


def main():
    p = os.path.join(SITE, "members.html")
    t = open(p, encoding="utf-8").read()
    anchor = '<a class="btn" href="workspace.html">Open my workspace</a>'
    if BUTTON not in t:
        assert t.count(anchor) == 1, "My page has changed: place the My spaces button by hand"
        t = t.replace(anchor, anchor + BUTTON)
        open(p, "w", encoding="utf-8").write(t)
    out = t[:t.index("<main")] + MAIN + t[t.index("</main>") + 7:]
    out = out.replace("https://houseforlearning.com/members.html", "https://houseforlearning.com/my-spaces.html")
    out = re.sub(r"<title>.*?</title>", "<title>My spaces | House for Learning</title>", out, count=1)
    out = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + DESC, out, count=1)
    out = out.replace('<script src="assets/members.js" defer></script>', '<script src="assets/my-spaces.js" defer></script>')
    open(os.path.join(SITE, "my-spaces.html"), "w", encoding="utf-8").write(out)


if __name__ == "__main__":
    main()
