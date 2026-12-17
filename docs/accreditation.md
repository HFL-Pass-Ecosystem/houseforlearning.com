# Pramana Chain: House for Learning's own certificate ledger (working name, owner to confirm the final name)
No Bitcoin, no Ethereum, no borrowed platform. Everything is ours and open to check.
1. Each certificate gets a fingerprint (sha256) chained to the previous one and signed (Ed25519), stored in lms_accreditations.
2. Sealing puts the new fingerprints into a block: height, previous block hash, time, Merkle root, certificate codes.
3. A block is valid only with at least CHAIN_THRESHOLD signatures from distinct validators in the published validator list (default 2).
4. /api/chain (public) returns blocks, validator public keys and the threshold. Sealing needs the staff token.
5. Anyone can run `node tools/verify-chain.mjs https://houseforlearning.com/api/chain HFL-XXXX-XXXX-XXXX`. It checks every link, hash and signature with no secret and no outside service.
6. A certificate can be proved to be inside a block with a short Merkle path.
Tested: tests/chain.test.mjs (tamper, broken link, too few signatures, unknown validator, Merkle proof) and a mock end-to-end seal and verify run.
Owner setup: create 3 validator key pairs, set CHAIN_VALIDATOR_PRIVATE, CHAIN_VALIDATOR_PUBLIC, CHAIN_THRESHOLD, CHAIN_SEAL_TOKEN, ACCREDIT_PRIVATE_KEY and ACCREDIT_PUBLIC_KEY; run supabase/accreditation.sql.
Open item for owner approval: while all validators run on our one host, the chain is tamper-evident but not yet independent. Real independence needs validator nodes run by other trusted parties (for example partner universities). Not stated as final.
Built: public page site/pramana.html (checks in the browser), daily sealing at 03:00 UTC in server.mjs. Still to build: validator node packaging, link from the certificate page.
