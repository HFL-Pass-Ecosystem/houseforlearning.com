# ODS-MIMO platform model

## Pilot boundary

The `site/assets/ods-mimo/pilot.json` record is a public, versioned learning definition. It joins the existing HFL sector `S04` (Commercial enterprises and management) and pathway `P22` (Marketing and sales) rather than replacing either taxonomy. Its role ladder follows the existing pathway record. The sample course, case figures, role-play prompts, evidence descriptions and rubric are newly written for this demonstration.

The pilot is static and does not create accounts, persist learner work, issue credentials, contact employers or make AI requests. The local outcome map exists only in the current browser tab. The Manav AI control copies a fixed prompt containing the fictional practice case; no Manav AI integration or credentials are present. Marketplace and Workplace links are signposts, not job or income guarantees.

## Learning and earning graph

Recommended platform entities for a later, reviewed backend migration:

| Entity | Core fields and links |
| --- | --- |
| `Sector` | Stable HFL code, label, version, status. Reuse current sector codes. |
| `CareerPathway` | Stable code, sector code, role sequence, prerequisite graph, version. Reuse current pathway codes. |
| `Role` | Role title, sector, pathway, skill requirements, evidence requirements and opportunity links. |
| `Competency` | Stable identifier, plain-language outcome, proficiency scale, evidence types, review guidance and version. |
| `Course` / `CourseRevision` | Course identity, revision, learning outcomes, duration, trainer guide, access and credential status. |
| `LearningActivity` | Modality, instructions, fictional or rights-cleared prompt, expected artifact, feedback and accessibility alternatives. |
| `AssessmentRubric` | Criteria, observable descriptors, assessor guidance, learner reflection and any credential boundary. |
| `SourceRecord` | Provider, external identifier, catalog URL, bibliographic metadata, access class, license URL, rights status, jurisdiction review, attribution and checked timestamp. No source file or full text by default. |
| `Opportunity` | Marketplace or Workplace source, role, eligibility, location, dates, compensation terms and current availability. |
| `LearnerEvidence` | Tenant, learner, competency/course revision, artifact reference, consent, assessor, timestamp, status and retention/deletion metadata. |

The intended graph is `Sector → CareerPathway → Role → Competency → CourseRevision → LearningActivity → AssessmentRubric → LearnerEvidence → Opportunity`. A learner can see which evidence supports a competency and which opportunity requirements it may address. Completion records must not imply accreditation unless an authorized awarding body and approved assessment process are configured.

## Tenant and learner boundaries

This pilot makes no database changes. Before adding persistent learning data, the existing LMS model needs an explicit tenancy review. Every organization-owned course, cohort, assessment and learner artifact should carry a `tenant_id`; all reads and writes must verify both the authenticated user and tenant membership. Row-level policies or server-side authorization must prevent cross-tenant access. Public course metadata should be separated from private learner progress, assessment feedback and employer information. Service-role functions must enforce tenant checks rather than relying on browser filters. No cross-tenant retrieval should be sent to Manav AI or another model.

Keep learner evidence private by default, ask before sharing a portfolio with an employer, support correction/deletion and retention periods, and store the minimum evidence needed. Never include real customer names, contact details, confidential sales data or participant records in public course prompts or catalogue searches.

## ODS-MIMO authoring and facilitation pattern

1. Start with a market signal and distinguish observed facts, interpretations and unanswered questions.
2. Ask the customer to describe a desired change and agree how it would be observed.
3. Connect a relevant capability to that change only when evidence supports the connection.
4. Agree a bounded next step, owner, measure and review point; check that the customer understood and accepted it.
5. Review the evidence with the learner and refine the practice.

The VAK trainer sequence uses a visual signal/outcome map, an aural prompt and teach-back, and a hands-on paired role-play with feedback. Learners produce a de-identified outcome map and observed practice evidence. The assessment supports feedback and progression; this pilot does not award a regulated credential.

## Drive material and anonymization decision

Private Drive material informed only the generalized learning pattern above. The pilot uses original wording and a newly invented scenario. No source slides, trainer scripts, participant data, photos, recordings, client names, company examples, or case text are copied or published. The reviewed Drive folders are not represented as open-licensed, and their originals have not been changed. This design is a synthesis, not a claim that every file was processed or that the source archive was fully learned.

## Rights-aware catalogue policy

- Internet Archive is queried on a learner-initiated, fixed-topic search. The function returns only catalog fields and records whose metadata states CC0, CC BY 4.0, CC BY-SA 4.0, or a Public Domain Mark. A PDM is displayed as a rights signal that requires jurisdiction and third-party-rights checks, not as a universal license guarantee.
- Open Library is queried for bibliographic metadata only. `borrowable` and `printdisabled` remain access-limited references; `public` means public access in the catalog and does not prove a reuse license. No book text, covers or files are fetched or republished.
- Topic parameters are allowlisted to prevent customer, learner or arbitrary search text from being sent to the APIs. Results are capped and cached briefly. API requests identify the HFL pilot and include the HFL contact page.
- Before adding any source to a course, a reviewer must check the record, item-level rights, edition, jurisdiction, attribution and any third-party rights. Keep the review status and date with the source record.

The curated Dari Mac record is linked as metadata only because the Internet Archive metadata displayed the Public Domain Mark during research. No report text is included. The HFL rights reviewer must check the current item record and any third-party rights before any reuse.

## Future Manav AI integration gate

The button in this pilot is a local copy action, not a connected assistant. A real adapter requires an authorized Manav AI endpoint/account, an approved data-processing and retention policy, explicit user action, clear disclosure of what will be transmitted, tenant-scoped context retrieval, rights filtering, citation/provenance in answers, and a path to delete retained prompts or artifacts. The default request should contain only the synthetic case. Learner records, private Drive source text and customer data must be excluded unless separately authorized and protected.
