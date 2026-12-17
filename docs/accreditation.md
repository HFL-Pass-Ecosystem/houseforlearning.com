# Certificate accreditation design
1. Fingerprint: sha256 of certificate code, holder, title, score, course.
2. Chain: each entry hashes the previous entry, so changing any past row breaks every later row.
3. Signature: Ed25519 with a private key held only by the site. The public key is shown on the verify page, so anyone can check a certificate without trusting us.
4. Daily Merkle root of all entries is stored (lms_accreditation_roots) and stamped on the Bitcoin chain with OpenTimestamps (free). The proof file is downloadable.
5. Open Decision: anchoring on Ethereum mainnet needs gas fees (payment). Not enabled; owner to decide.
Setup (owner): create the key pair, set ACCREDIT_PRIVATE_KEY and ACCREDIT_PUBLIC_KEY on the host.
Still to build: daily root job, OpenTimestamps stamping, public verify page showing the proof.
