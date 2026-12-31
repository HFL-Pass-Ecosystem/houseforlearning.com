#!/usr/bin/env python3
"""Puts one drawn scene at the top of every page that has no picture there, so that a visitor sees what the page is about.

The scenes are the 17 strips in site/assets/scenes (see tools/add_scenes_sources.md for where they come from). One scene serves
a whole subject, so 3,900 pages share 17 small files. The subject is read from the page itself: its sector or pathway name
first, then its title. Pages that already show a picture, the founders' pages, legal pages and form pages are left alone.

The pages are kept in git as they are served, so this works on the pages, like add_one_bar.py. Running it twice changes
nothing. Run it from the repo root after new pages have been built:
    python3 -I tools/add_scenes.py
"""
import re
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / 'site'

ALT = {
    'all': 'Drawing: a path that leads through many kinds of work',
    'care': 'Drawing: health and care, with a hospital and an ambulance',
    'digital': 'Drawing: computers, networks and digital tools',
    'enterprise': 'Drawing: building and growing a business',
    'green': 'Drawing: clean energy, water and nature',
    'land': 'Drawing: farming, food and materials from the land',
    'learning': 'Drawing: learning, teaching and certificates',
    'making': 'Drawing: a factory and things being made',
    'money': 'Drawing: money, bills and accounts',
    'moving': 'Drawing: moving people and goods',
    'people': 'Drawing: people joining and working together',
    'places': 'Drawing: building and running places',
    'science': 'Drawing: science and discovery',
    'stories': 'Drawing: stories, media, public service and space',
    'talk': 'Drawing: messages and conversations',
    'tech': 'Drawing: new technology and ideas',
    'work': 'Drawing: a job from plan to finish',
}

# A word counts only when it stands alone; a star lets it go on ("financ*" is finance and financial). First match wins.
WORDS = [
    ('money', 'account* accounting finance* financ* fintech bank* invest* insurance tax bookkeep* payroll currency lending payment* '
              'wallet credit* ratios venture securities erp'),
    ('digital', 'blockchain software app apps mobile data cloud cyber* ddos network* telecom* digital web website internet computer* '
                'computing semiconductor* electronic* iot biometric e-commerce online chatbots virtual'),
    ('tech', 'ai artificial quantum robot* 3d printing holographic immersive innovation emerging technologies nanotechnology'),
    ('care', 'nurs* medic* health* pharma* care clinic* patient* therap* wellbeing wellness fitness physio* anatomy hygiene rehab* '
             'safeguard* safety emergency infection childcare daycare babysitting yoga beauty skincare social-work consent hazards'),
    ('stories', 'space satellite* aerospace media journal* film animation broadcast* publish* podcast* music heritage culture photograph* '
                'creative art arts handicrafts governance government legal law stories moral ethics'),
    ('moving', 'transport* logistic* freight courier aviation airport* maritime port ports ship boat vehicle* automobile automotive '
               'car mobility rail road drone* travel tour* hospitality hotel warehous* shipping cargo'),
    ('land', 'agri* farm* crop* food fish* livestock animal* veterinar* pet horticult* soil forest* garden* landscaping irrigation mining '
             'minerals culinary restaurant* bakeries microgreens flower protein'),
    ('green', 'energy solar wind renewable* climate environment* sustainab* water waste recycl* biofuel hydrogen hydro* desalination '
              'battery batteries greenhouse carbon esg plastic petroleum oil'),
    ('places', 'construct* building buildings civil architect* bim property estate survey* plumbing facilit* home homes site cities city '
               'urban infrastructure quantities bridge handover interior coworking'),
    ('making', 'manufactur* mechanic* machin* automat* industr* weld* panel panels breaker* switch* protection earthing circuit* rcd* mcb* '
               'mccb* cable* wiring boiler* chemical* garment* textile* apparel* craft handmade ppe aluminum steel enclosure* engineer* '
               'motor feeder* trunking cabinet* boxes electric* trip leather releases limitation overload lv sensor* distribution-boards'),
    ('science', 'physic* science sciences scientist* math* maths steam laborator* testing measurement humanities research biotechnology '
                'type-tested error test'),
    ('enterprise', 'business market* sales selling sell retail trade trading wholesale enterprise* entrepreneur* manage* management '
                   'managerial leader* leading strategy strategic procurement negotiat* negotiating proposal client* brand* franchise broker* '
                   'commerce executive organisation* organisations global company consult* economic'),
    ('people', 'career* job jobs resume profile interview hr workforce team teams partner partners role roles recruit* member* community '
               'membership trainee cross-cultural conflict'),
    ('work', 'project* plan quality estimat* inspect* workplace workspace report* register checklist certificate audit* template* form '
             'declaration service sheet'),
    ('learning', 'course* school teach* learn* educat* lesson* english esl language module* tutor* student* study training pathway* '
                 'foundation*'),
]
RULES = [(k, re.compile('(?<![a-z0-9-])(?:' + '|'.join(re.escape(w[:-1]) + '[a-z]*' if w.endswith('*') else re.escape(w) for w in v.split())
                        + ')(?![a-z0-9])')) for k, v in WORDS]

# Names where the first matching word would mislead.
NAMED = {
    'sport enterprises and development': 'people', 'sports and fitness': 'people', 'fitness and recreational sports centers': 'people',
    'esports management': 'people', 'events and recreation management': 'people', 'virtual event planning': 'people',
    'project management and contracting': 'work', 'project management and delivery': 'work', 'construction and project delivery': 'work',
    'outer space projects': 'stories', 'design review of lv distribution systems': 'making', 'electrical grids and energy storage': 'green',
    'your learning home': 'learning', 'my learning home': 'learning', '24-month online executive programme': 'enterprise',
    'data science and analytics': 'digital', 'data analysis and data science practice': 'digital', 'taking a client history': 'care',
    'managing a file to the audit standard': 'work', 'digital marketing practice': 'talk', 'marketing copywriting': 'talk',
    'clear, safe payments': 'money', 'credit table': 'learning', 'how credits stack': 'learning', 'greenhouse gas auditing': 'green',
    'greenhouse gas auditor': 'green', 'ai side-income path': 'tech', 'girl-child and community programmes (kanya kirana)': 'people',
    'car charging stations': 'moving', 'technology for life sciences and healthcare': 'care', 'pharma and life sciences': 'care',
    'biotechnology and life sciences innovation': 'science', 'architecture and urban planning': 'places', 'land, real estate and architecture': 'places',
    'aerospace and defence manufacturing': 'making', 'automotive and electric mobility manufacturing': 'making',
    'power electronics and drives': 'making', 'semiconductor devices and physics': 'digital', 'test, measurement and instrumentation': 'science',
    'engineering drawing and design management': 'places', 'mechanical and plant engineering': 'making', 'energy business and planning': 'green',
    'nuclear and advanced energy': 'green', 'power and electrical engineering': 'making', 'soil science and fertility': 'land',
    'environmental sustainability': 'green', 'aviation and aerospace maintenance': 'moving', 'space science': 'stories',
    'project planning and control': 'work', 'construction project management': 'work', 'procurement and supply chain': 'moving',
    'coaching and conditioning': 'people', 'outdoor and adventure sport': 'people', 'team sports coaching': 'people',
    'physical education teaching': 'people', 'sports facility and programme management': 'people',
    'device and network security': 'digital', 'cybersecurity and digital trust': 'digital', 'geospatial and climate data': 'digital',
    'satellite communications and remote sensing': 'stories', 'skilled trades and construction': 'places',
    'trade, transport and contracting': 'moving', 'thermal plant and boilers': 'making', 'chip design and vlsi': 'digital',
    'law, contracts and compliance': 'enterprise', 'legal regulatory and compliance services': 'enterprise',
    'insurance and risk management': 'money', 'energy trading and finance': 'money', 'cost estimating and quantity surveying': 'places',
    'food processing and preservation': 'land', 'fisheries and aquaculture': 'land', 'electronics and semiconductor manufacturing': 'digital',
    'educational technology and learning design': 'learning', 'education and professional training': 'learning',
    'inclusive and special needs education': 'learning', 'inclusive and special-needs education': 'learning',
    'early childhood education': 'learning', 'vocational and adult education': 'learning', 'language and literacy teaching': 'learning',
    'mathematics and stem tutoring': 'learning', 'school teaching': 'learning', 'media, journalism and content': 'stories',
    'physics and mathematical modelling': 'science', 'life-science laboratory work': 'science', 'research innovation and technology transfer': 'science',
    'medical devices and diagnostics': 'care', 'quality, health and safety': 'work', 'crafts and artisan enterprise': 'making',
    'smart cities and urban infrastructure': 'places', 'sports recreation and event management': 'people',
    'human resources and organisational development': 'people', 'social development and community services': 'people',
    'arts design and creative production': 'stories', 'events and mice': 'people', 'rural technology field work': 'land',
    'data analysis': 'digital', 'software development': 'digital', 'cloud and systems administration': 'digital',
    'electronics and embedded devices': 'digital', 'investment and enterprise development': 'enterprise',
    'public health and preventive care': 'care', 'space technology and satellite applications': 'stories',
    'water supply and wastewater management': 'green', 'engineering drawing and design management': 'places',
}
NAMED.update({name: key for key, names in {
    'land': [
        'culinary arts', 'grocery and daily essentials', 'winery',
        'ghost kitchens', 'grow meat in a lab', 'petcare services',
        'fertilizer',
    ],
    'making': [
        'electromechanical contracting and maintenance', 'power transmission and distribution equipment', 'electronics manufacturing and pcb assembly',
        'assemble and wire', 'consumer units', 'distribution boards 63-160 a',
        'distribution boards 160-850 a', 'residual current devices (rccb, rcbo, relays)', 'rated values: ue, ui, uimp, in, iδn',
        'short-circuit ratings: icu, ics, icw, icm; categories a and b', 'carpentry', 'cement',
        'furniture, wood and interiors', 'jewellery, gems and watches', 'product lines',
        'boards and enclosures: from home unit to main switchboard', 'selecting mcbs and rcds for homes and shops', 'technical information library by product line and year',
        'electronic trip units and releases', 'petrochemicals', 'printing, signage and packaging',
        'greenhouse gas conversion machine manufacturer', 'electric car manufacturer',
    ],
    'enterprise': [
        'office administration and support', 'sme and msme development', 'start-up services',
        'professional services', 'outsourcing services', 'box subscription services',
        'minority businesses', 'distribution companies', 'lead generation for small businesses',
        'luxury', 'shopping', 'thrift store and garage sale resellers',
        'reviewing a contract clause by clause', 'legal services (nyaya kosha)', 'online fulfilment business',
    ],
    'digital': [
        'it', 'it business and managed services', 'it management',
        'it service and support', 'it service & support', 'information technology support services',
        'information technology support and practice', 'tele & video conferencing', 'gadgets',
        'graphic design', 'graphic design for print and screen',
    ],
    'care': [
        'online medical supply and equipment', 'online medical supply and equipment provider', 'online therapy',
        'online therapy support (awareness level)', 'virtual medical appointment system', 'virtual medical appointment systems',
        'blockchain health-record concepts', 'dental', 'private medicare',
        'skills for the elderly and lifelong learning', 'nanotechnology in medicine', 'nanotechnology in medicine (awareness level)',
    ],
    'learning': [
        'online education', 'online tutoring platform', 'online library',
        'online library building', 'learning management system administration', 'teach what you know',
        'trainer and author', 'help', 'starter kit',
        'author studio', 'learning built around your work', 'enterprise software courses',
        'education and edtech campus', 'privacy protection practice',
    ],
    'moving': [
        'package delivery services', 'ride and delivery driving', 'portable wireless charging station',
        'online car dealership', 'online car dealership operations', 'shipping',
        'space tourism awareness',
    ],
    'stories': [
        'freelance writer', 'freelance writing', 'start a blog',
        'entertainment and gaming production', 'vr live events', 'publishing and digital content development',
        '360-degree photography and virtual tours', 'nanosatellites', 'nanosatellites and space data',
        'space tourism', 'digital product design and immersive technology',
    ],
    'talk': [
        'meetings and collaboration (manav meet)', 'tele and video conferencing operations', 'course feedback',
        'you said, we did', 'live sessions', 'webinars and live classes',
        'learning feed', 'community', 'social media management',
        'social media network', 'social media network building', 'digital marketing',
        'talking with patients and families in a second language',
    ],
    'places': [
        'cleaning services', 'cleaning and laundry services', 'housekeeping services',
        'handyman services', 'handymen or handywomen services', 'smart condo developer',
        '3d home building', 'coworking space operations', 'renting out your space',
        'vacations and rentals operations', 'virtual interior design consulting', 'laundry and facility care services',
        'construction and built environment', 'bed and breakfast business', 'security services',
        'work from a centre near you', 'road & bridge development',
    ],
    'people': [
        'sports', 'esports', 'enrichment activities for children',
        'children&#x27;s play and parenting (bala krida, pala sneha)', 'human resources practice', 'start earning',
        'ways to earn', 'recommend courses you believe in', 'teach and grow with us',
        'show what you can do, then get paid for it', 'refer a buyer (line-card order)', 'talent network intake',
        'work with us through your own employer', 'meet', 'virtual event planning platform',
    ],
    'science': [
        'dna analysis', 'cryobank', 'scientific services',
        'dna analysis (awareness level)', 'cryobank operations (awareness level)', 'holographic theater',
    ],
    'money': [
        'crowdfunding platform', 'crowdfunding platform practice', 'support loans (sahaya)',
        'online trading', 'workflow: from first enquiry to money received',
    ],
    'work': [
        'document control and records', 'design review', 'course record',
        'final check', 'prepare a submittal or compliance statement', 'workplace: safe, sound and kind work, on site, hybrid or online',
        'supplier qualification and performance review', 'delivery kpi glossary (on-time-in-full, lead time, stock turns, complaint rate)',
    ],
    'green': [
        'control the water',
    ],
}.items() for name in names})
SKIP = re.compile(r'^(404|privacy|cookies|terms|safety|accessibility|auth-|contact|join|login|family-story|our-leaders|our-story|about|index|'
                  r'member-home|tools|studio|story-|stories|report)')


def plain(s):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s)).replace('&amp;', 'and').replace('&middot;', '·').strip().lower()


def pick(*names):
    """The scene for the first name that says something; names go from the surest to the vaguest."""
    for n in names:
        if n in NAMED:
            return NAMED[n]
        for key, rule in RULES:
            if rule.search(n):
                return key
    return 'learning'


def tag(key):
    return (f'<img class="scene" src="assets/scenes/{key}.webp" width="1200" height="196" decoding="async" alt="{ALT[key]}">')


def close_of(t, start):
    """Position of the </div> that closes the <div> opened at start."""
    depth = 0
    for m in re.finditer(r'<(/?)div\b', t[start:]):
        depth += -1 if m.group(1) else 1
        if depth == 0:
            return start + m.start()
    raise ValueError('unbalanced div')


def place(name, t):
    if 'class="scene"' in t or SKIP.match(name) or not ('assets/site.css' in t or 'worlds/sector-page.css' in t):
        return None
    m = re.search(r'<p class="sw-kicker">(.*?)</p>', t, re.S)
    if m and '<main id="main" class="sw">' in t:
        parts = [plain(x) for x in m.group(1).split('&middot;')]
        slug = name[13:-5].replace('-', ' ') if name.startswith('sector-world-') else ''
        key = pick(slug) if slug else pick(*(parts[1:2] or parts))
        return key, t[:m.start()] + tag(key) + t[m.start():]
    s = re.search(r'<section class="hero"[^>]*>\s*(<div class="wrap hero-grid(?: solo)?">)', t)
    if not s:
        return None
    end = close_of(t, s.start(1))
    hero = t[s.start(1):end]
    if '<img' in hero or '<video' in hero or '<form' in hero:
        return None
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', hero, re.S)
    kick = re.search(r'<p class="kicker"[^>]*>(.*?)</p>', hero, re.S)
    k = plain(kick.group(1)) if kick else ''
    title = re.sub(r'(:| - ).*(edition|english as a second language)$', '', plain(h1.group(1))) if h1 else ''
    key = 'learning' if k in ('school course', 'learner group') else pick(title, k)
    return key, t[:end] + tag(key) + t[end:]


def main():
    n, count = 0, {}
    for f in sorted(SITE.glob('*.html')):
        with open(f, encoding='utf-8', newline='') as fh:
            t = fh.read()
        r = place(f.name, t)
        if r:
            with open(f, 'w', encoding='utf-8', newline='') as fh:
                fh.write(r[1])
            n += 1
            count[r[0]] = count.get(r[0], 0) + 1
            if '-v' in sys.argv:
                print(r[0], f.name)
    print(n, 'pages given a scene', dict(sorted(count.items(), key=lambda x: -x[1])))


if __name__ == '__main__':
    main()
