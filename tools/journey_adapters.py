#!/usr/bin/env python3
"""The outside services a course journey touches, each with an honest mode report.

Every adapter says which mode it ran in:
  live         the real service was called and answered
  local        a local stand-in did the work (a folder on disk, an ephemeral test key); the service itself was not touched
  not_set_up   the settings the service needs are missing; the adapter lists them and does nothing

Settings are read from the environment only, never from files in the repository, and are never printed.

SharePoint (Microsoft Graph, app-only):  HFL_SP_TENANT_ID, HFL_SP_CLIENT_ID, HFL_SP_CLIENT_SECRET, HFL_SP_SITE_ID, HFL_SP_DRIVE_ID
   The app registration needs Sites.Selected (write) on the Learning Exchange site; list rows need the LX lists to exist
   (LX Enrolments, LX Courses, LX Approvals, LX Credentials).
Certificate signing (Ed25519):            HFL_CERT_SIGNING_KEY (PEM, private) and HFL_CERT_KEY_ID (the public key's published address)
Chain anchor:                             HFL_CHAIN (for example polygon, base, ethereum), HFL_CHAIN_RPC_URL, HFL_CHAIN_FROM,
                                          and a signer held outside this code. The code prepares the transaction; it never holds
                                          a wallet key and never sends funds.
"""
import base64, json, os, pathlib, urllib.parse, urllib.request
import journey_core as J

SP_ENV = ['HFL_SP_TENANT_ID', 'HFL_SP_CLIENT_ID', 'HFL_SP_CLIENT_SECRET', 'HFL_SP_SITE_ID', 'HFL_SP_DRIVE_ID']
SIGN_ENV = ['HFL_CERT_SIGNING_KEY', 'HFL_CERT_KEY_ID']
CHAIN_ENV = ['HFL_CHAIN', 'HFL_CHAIN_RPC_URL', 'HFL_CHAIN_FROM']


def missing(names):
    return [n for n in names if not os.environ.get(n)]


# ---------- SharePoint ----------
class SharePoint:
    """run(ops): live through Microsoft Graph when every HFL_SP_* setting exists; else mirror the plan into a local folder."""

    def __init__(self, mirror_dir=None):
        self.need = missing(SP_ENV)
        self.mode = 'live' if not self.need else ('local' if mirror_dir else 'not_set_up')
        self.mirror = pathlib.Path(mirror_dir) if mirror_dir else None
        self._token = None

    def graph_requests(self, ops):
        """The Graph calls a plan turns into (method, path, body). Used by live mode and by the tests."""
        site, drive = os.environ.get('HFL_SP_SITE_ID', '{site-id}'), os.environ.get('HFL_SP_DRIVE_ID', '{drive-id}')
        out = []
        for o in ops:
            if o['op'] == 'folder':
                parent, name = o['path'].rsplit('/', 1) if '/' in o['path'] else ('', o['path'])
                url = f'/drives/{drive}/root' + (f':/{urllib.parse.quote(parent)}:' if parent else '') + '/children'
                out.append(('POST', url, {'name': name, 'folder': {}, '@microsoft.graph.conflictBehavior': 'replace'}))
            elif o['op'] == 'file':
                out.append(('PUT', f'/drives/{drive}/root:/{urllib.parse.quote(o["path"] + "/" + o["name"])}:/content', o['content']))
            elif o['op'] == 'list_item':
                out.append(('POST', f'/sites/{site}/lists/{urllib.parse.quote(o["list"])}/items', {'fields': o['fields']}))
            else:
                raise J.JourneyError(f'unknown SharePoint op {o["op"]}')
        return out

    def _graph(self, method, path, body):
        if not self._token:
            data = urllib.parse.urlencode(dict(client_id=os.environ['HFL_SP_CLIENT_ID'], client_secret=os.environ['HFL_SP_CLIENT_SECRET'],
                                               scope='https://graph.microsoft.com/.default', grant_type='client_credentials')).encode()
            url = f'https://login.microsoftonline.com/{os.environ["HFL_SP_TENANT_ID"]}/oauth2/v2.0/token'
            with urllib.request.urlopen(urllib.request.Request(url, data=data), timeout=30) as r:
                self._token = json.load(r)['access_token']
        raw = body.encode('utf-8') if isinstance(body, str) else json.dumps(body).encode('utf-8')
        ctype = 'text/plain' if isinstance(body, str) else 'application/json'
        req = urllib.request.Request('https://graph.microsoft.com/v1.0' + path, data=raw, method=method,
                                     headers={'Authorization': 'Bearer ' + self._token, 'Content-Type': ctype})
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status

    def run(self, ops):
        if self.mode == 'not_set_up':
            return dict(mode='not_set_up', needs=self.need, done=0)
        if self.mode == 'live':
            done = 0
            for method, path, body in self.graph_requests(ops):
                self._graph(method, path, body)
                done += 1
            return dict(mode='live', done=done)
        rows = {}
        for o in ops:
            if o['op'] == 'folder':
                (self.mirror / o['path']).mkdir(parents=True, exist_ok=True)
            elif o['op'] == 'file':
                (self.mirror / o['path']).mkdir(parents=True, exist_ok=True)
                (self.mirror / o['path'] / o['name']).write_text(o['content'], encoding='utf-8')
            else:
                rows.setdefault(o['list'], {})[o['idempotency_key']] = o['fields']
        for name, keyed in rows.items():
            p = self.mirror / '_lists' / (name + '.json')
            p.parent.mkdir(parents=True, exist_ok=True)
            old = json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}
            old.update(keyed)
            p.write_text(json.dumps(old, indent=1, ensure_ascii=False), encoding='utf-8')
        return dict(mode='local', done=len(ops), needs=self.need)


# ---------- certificate signing ----------
class Signer:
    """Ed25519 over the canonical credential (sorted keys, no proof). Real key from settings; else an ephemeral TEST key."""

    def __init__(self, allow_test_key=False):
        try:
            from cryptography.hazmat.primitives.asymmetric import ed25519
            from cryptography.hazmat.primitives import serialization
        except ImportError:
            self.mode, self.need, self.key = 'not_set_up', ['python package cryptography'] + missing(SIGN_ENV), None
            return
        self._ser = serialization
        self.need = missing(SIGN_ENV)
        if not self.need:
            self.key = serialization.load_pem_private_key(os.environ['HFL_CERT_SIGNING_KEY'].encode(), password=None)
            self.kid, self.mode = os.environ['HFL_CERT_KEY_ID'], 'live'
        elif allow_test_key:
            self.key, self.kid, self.mode = ed25519.Ed25519PrivateKey.generate(), 'urn:hfl:key:TEST-ephemeral', 'local'
        else:
            self.key, self.mode = None, 'not_set_up'

    def public_raw(self):
        return self.key.public_key().public_bytes(self._ser.Encoding.Raw, self._ser.PublicFormat.Raw)

    def sign(self, cred):
        if self.mode == 'not_set_up':
            return cred, dict(mode='not_set_up', needs=self.need)
        if self.mode == 'local' and not cred['hflRecord']['test']:
            raise J.JourneyError('a real certificate is never signed with a test key')
        msg = J.L.canonical({k: v for k, v in cred.items() if k != 'proof'}).encode('utf-8')
        sig = self.key.sign(msg)
        out = dict(cred, proof=dict(type='DataIntegrityProof', cryptosuite='hfl-ed25519-canonical-json-draft', verificationMethod=self.kid,
                                    proofPurpose='assertionMethod', proofValue=base64.urlsafe_b64encode(sig).decode().rstrip('=')))
        return out, dict(mode=self.mode, kid=self.kid)

    def verify(self, cred, public_raw=None):
        from cryptography.hazmat.primitives.asymmetric import ed25519
        from cryptography.exceptions import InvalidSignature
        pub = ed25519.Ed25519PublicKey.from_public_bytes(public_raw or self.public_raw())
        sig = base64.urlsafe_b64decode(cred['proof']['proofValue'] + '==')
        try:
            pub.verify(sig, J.L.canonical({k: v for k, v in cred.items() if k != 'proof'}).encode('utf-8'))
            return True
        except InvalidSignature:
            return False


# ---------- chain anchor ----------
class Chain:
    """Prepares the anchor transaction for a batch root (a 0-value self-transaction whose data is the root).
    It never sends: a person with the wallet signs and sends it, then record_anchor() stores the transaction id."""

    def __init__(self):
        self.need = missing(CHAIN_ENV)
        self.mode = 'not_set_up' if self.need else 'prepared_only'

    def prepare(self, batch):
        tx = dict(to=os.environ.get('HFL_CHAIN_FROM') or '{owner wallet}', value='0x0', data='0x' + batch['merkle_root'],
                  chain=os.environ.get('HFL_CHAIN') or '{owner to choose}')
        return tx, dict(mode=self.mode, needs=self.need, sent=False)
