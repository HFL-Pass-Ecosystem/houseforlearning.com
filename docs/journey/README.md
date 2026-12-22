# Course journey, end to end

`tools/journey_core.py` walks one learner through one course level:

1. **Website enrolment** (`enrol`): any of the four HFL websites in `data/portal/lx_lists.json`; pseudonymous learner code.
2. **SharePoint learner space** (`sharepoint_plan`): folder per course / level / learner with `01 Lesson`, `02 Assessment`,
   `03 Evidence`, `04 Certificate`, `05 Accreditation`, plus a row in the LX Enrolments list. Run by `journey_adapters.SharePoint`.
3. **Lesson and assessment** (`lesson_files`, `build_assessment`): the lesson text goes in only when the unit is Approved and its
   rights are known; otherwise a held-back note. Assessment = knowledge check + practical task + rubric, from the unit itself.
4. **Marking** (`mark`): system pre-mark of the knowledge check; a named human assessor (not the learner) checks the practical.
5. **Certificate** (`prepare_certificate`): Open Badges 3.0 / W3C VC 2.0 shape, only for an Approved unit and a pass, issued by a
   named approver who is neither learner nor assessor. `journey_adapters.Signer` adds an Ed25519 proof.
6. **Accreditation** (`accreditation_batch`): Merkle tree of certificate hashes; the root is what one chain transaction carries.
   `verify_credential` checks any certificate against its batch. Status stays `prepared` until `record_anchor` stores a real tx id.
7. **Back to the website** (`website_return`): My courses record, marketplace badge (needs learner consent), workplace desk
   eligibility, and an HFL-Pass membership request. All are Pending approval rows; `decide` + `grant_membership` turn an
   Approved row into a grant under the portal rules.

Test run for every course: `python3 tools/run_journey_e2e.py --out /tmp/run` (see `audits/journey-e2e/`).
Tests: `python3 -m unittest tests/test_journey.py`.

## What the owner supplies before any step runs live

| Step | Needed |
|---|---|
| SharePoint | A Learning Exchange site; an Entra app registration with Sites.Selected (write) on it; the lists LX Enrolments, LX Courses, LX Approvals, LX Credentials; settings HFL_SP_TENANT_ID, HFL_SP_CLIENT_ID, HFL_SP_CLIENT_SECRET, HFL_SP_SITE_ID, HFL_SP_DRIVE_ID on the service that runs the journey |
| Real certificates | Named people in `data/levels/approvers.json`; human Check, Validation and Approval of each unit; the rights decision for the drafted units |
| Signing | An issuer Ed25519 key held as HFL_CERT_SIGNING_KEY with its public key published at HFL_CERT_KEY_ID |
| Blockchain | The chain to use, an RPC address and a wallet that the owner controls (HFL_CHAIN, HFL_CHAIN_RPC_URL, HFL_CHAIN_FROM). The code prepares the transaction and never holds the wallet key |
| HFL-Pass membership | A named admin to decide the membership rows; a members-app reader for the hand-off payload |
