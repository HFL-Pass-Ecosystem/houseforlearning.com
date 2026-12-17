# House for Learning: own database (tables, columns, import mapping)

FAMILY: HFL. Site: houseforlearning.com. Task: CAI-P06-ownDB-20261217-10. Status: draft.

The data lives in one SQLite file, `DATA_DIR/hfl.sqlite`, on the Render disk. Private files (ID, police clearance, evidence) live in `DATA_DIR/vault/<member id>/`.
The columns below are the ones the site used on the old hosted database. Nothing was dropped except the old service's own sign-in columns (see the first table).

## Import mapping (one row per table)

| Table | Old source | Import | Key | Columns |
|---|---|---|---|---|
| auth_users | old sign-in user list (admin API) | yes, same ids | id | 8 |
| auth_codes | new table | no | id | 8 |
| members | same table name, `/rest/v1/members` | yes, rows kept as they are; unknown columns ignored | id | 7 |
| signin_handoff | new table | no | wait_id | 4 |
| messages | same table name, `/rest/v1/messages` | yes, rows kept as they are; unknown columns ignored | id | 10 |
| opinions | same table name, `/rest/v1/opinions` | yes, rows kept as they are; unknown columns ignored | id | 7 |
| ajan_consent | same table name, `/rest/v1/ajan_consent` | yes, rows kept as they are; unknown columns ignored | id | 10 |
| karma_events | same table name, `/rest/v1/karma_events` | yes, rows kept as they are; unknown columns ignored | id | 10 |
| ai_services_saved | same table name, `/rest/v1/ai_services_saved` | yes, rows kept as they are; unknown columns ignored | name | 10 |
| lms_enrolments | same table name, `/rest/v1/lms_enrolments` | yes, rows kept as they are; unknown columns ignored | id | 14 |
| lms_attempts | same table name, `/rest/v1/lms_attempts` | yes, rows kept as they are; unknown columns ignored | id | 11 |
| lms_certificates | same table name, `/rest/v1/lms_certificates` | yes, rows kept as they are; unknown columns ignored | code | 10 |
| lms_notifications | same table name, `/rest/v1/lms_notifications` | yes, rows kept as they are; unknown columns ignored | id | 6 |
| lms_courses | same table name, `/rest/v1/lms_courses` | yes, rows kept as they are; unknown columns ignored | id | 15 |
| lms_sales | same table name, `/rest/v1/lms_sales` | yes, rows kept as they are; unknown columns ignored | id | 10 |
| lms_board | same table name, `/rest/v1/lms_board` | yes, rows kept as they are; unknown columns ignored | id | 11 |
| lms_assignments | same table name, `/rest/v1/lms_assignments` | yes, rows kept as they are; unknown columns ignored | id | 13 |
| lms_assignment_submissions | same table name, `/rest/v1/lms_assignment_submissions` | yes, rows kept as they are; unknown columns ignored | id | 14 |
| lms_quiz_bank | same table name, `/rest/v1/lms_quiz_bank` | yes, rows kept as they are; unknown columns ignored | course_key | 8 |
| vp_course_credits | same table name, `/rest/v1/vp_course_credits` | yes, rows kept as they are; unknown columns ignored | course_key | 7 |
| vp_tutors | same table name, `/rest/v1/vp_tutors` | yes, rows kept as they are; unknown columns ignored | user_id | 27 |
| vp_audits | same table name, `/rest/v1/vp_audits` | yes, rows kept as they are; unknown columns ignored | id | 9 |
| vp_cases | same table name, `/rest/v1/vp_cases` | yes, rows kept as they are; unknown columns ignored | id | 18 |
| vp_badges | same table name, `/rest/v1/vp_badges` | yes, rows kept as they are; unknown columns ignored | code | 12 |

## Columns

### auth_users

Sign-in accounts. Read from the old service's user list (id, email, name, confirmed, dates). Password hashes are NOT available.

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| email | text | yes |  (unique) |
| password_hash | text |  |  |
| full_name | text | yes | '' |
| confirmed | bool | yes | false |
| token_ver | int | yes | 0 |
| created_at | ts | yes | now |
| last_login | ts |  |  |

### auth_codes

New. One-time emailed codes. Not imported.

| Column | Type | Needed | Default |
|---|---|---|---|
| id | serial | yes |  |
| user_id | uuid | yes | auth_users(id) cascade |
| kind | text | yes |  |
| code_hash | text | yes |  |
| link_hash | text | yes |  |
| created_at | ts | yes | now |
| expires_at | ts | yes |  |
| tries | int | yes | 0 |

### members

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | auth_users(id) cascade |
| created_at | ts | yes | now |
| full_name | text |  |  |
| plan | text | yes | free |
| learning_record | json | yes | {} |
| role | text | yes | learner |
| email | text |  |  |

### signin_handoff

New (replaces the old one-tap hand-off). Not imported (minutes of life).

| Column | Type | Needed | Default |
|---|---|---|---|
| wait_id | text | yes |  |
| access_token | text | yes |  |
| refresh_token | text | yes | '' |
| created_at | ts | yes | now |

### messages

| Column | Type | Needed | Default |
|---|---|---|---|
| id | serial | yes |  |
| created_at | ts | yes | now |
| ref | text | yes |  (unique) |
| name | text |  |  |
| email | text |  |  |
| topic | text |  |  |
| message | text | yes |  |
| page | text |  |  |
| site | text |  |  |
| status | text | yes | new |

### opinions

| Column | Type | Needed | Default |
|---|---|---|---|
| id | serial | yes |  |
| created_at | ts | yes | now |
| ref | text | yes |  (unique) |
| rating | int |  |  |
| comment | text |  |  |
| page | text |  |  |
| site | text |  |  |

### ajan_consent

| Column | Type | Needed | Default |
|---|---|---|---|
| id | serial | yes |  |
| client_id | text | yes |  |
| email | text |  |  |
| terms_version | text | yes |  |
| adult_professional | bool | yes |  |
| marketing_opt_in | bool | yes | false |

### karma_events

| Column | Type | Needed | Default |
|---|---|---|---|
| id | serial | yes |  |
| created_at | ts | yes | now |
| user_id | uuid |  | auth_users(id) cascade |
| email | text | yes |  |
| member_id | text |  |  |
| site | text | yes | houseforlearning.com |
| action | text | yes |  |
| ref | text | yes |  |
| points | int | yes |  |
| label | text |  |  |

### ai_services_saved

| Column | Type | Needed | Default |
|---|---|---|---|
| name | text | yes |  |
| website | text | yes | '' |
| provider | text | yes | none |
| env | text | yes | '' |
| base_url | text | yes | '' |
| model | text | yes | '' |
| coupon | text | yes | '' |
| key_enc | text | yes | '' |
| updated_by | text | yes | '' |
| updated_at | ts | yes | now |

### lms_enrolments

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| user_id | uuid | yes | auth_users(id) cascade |
| course_key | text | yes |  |
| title | text | yes |  |
| total | int | yes | 1 |

### lms_attempts

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| user_id | uuid | yes | auth_users(id) cascade |
| course_key | text | yes |  |
| score | int | yes |  |
| max | int | yes |  |
| pct | int | yes |  |
| passed | bool | yes |  |

### lms_certificates

| Column | Type | Needed | Default |
|---|---|---|---|
| code | text | yes |  |
| user_id | uuid | yes | auth_users(id) cascade |
| course_key | text | yes |  |
| title | text | yes |  |
| holder | text | yes |  |
| pct | int | yes |  |
| issued_at | ts | yes | now |
| issuer_key | text | yes | house-for-learning |
| issuer_name | text | yes | House for Learning |
| issuer_domain | text | yes | houseforlearning.com |

### lms_notifications

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| user_id | uuid | yes | auth_users(id) cascade |
| kind | text | yes |  |
| body | text | yes |  |
| read | bool | yes | false |
| created_at | ts | yes | now |

### lms_courses

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| ckey | text |  |  (unique) |
| author_id | uuid | yes | auth_users(id) cascade |
| author_name | text | yes | '' |
| title | text | yes |  |
| summary | text | yes | '' |

### lms_sales

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| course_id | uuid | yes |  |
| course_key | text | yes |  |
| author_id | uuid | yes |  |
| buyer_id | uuid | yes |  |
| price_usd | num | yes | 0 |
| author_share | num | yes | 0 |
| platform_share | num | yes | 0 |
| test | bool | yes | true |
| created_at | ts | yes | now |

### lms_board

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| user_id | uuid | yes | auth_users(id) cascade |
| kind | text | yes | own |
| body | text | yes |  |
| color | text | yes | ivory |
| link | text | yes | '' |
| due | date |  |  |
| done | bool | yes | false |
| day | text | yes | '' |
| created_by | uuid |  |  |
| created_at | ts | yes | now |

### lms_assignments

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| course_id | uuid | yes | lms_courses(id) cascade |
| created_by | uuid | yes | auth_users(id) cascade |
| title | text | yes |  |
| directions | text | yes |  |

### lms_assignment_submissions

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| assignment_id | uuid | yes | lms_assignments(id) cascade |
| user_id | uuid | yes | auth_users(id) cascade |
| attempt | int | yes |  |
| response | text | yes |  |
| evidence_url | text | yes | '' |

### lms_quiz_bank

| Column | Type | Needed | Default |
|---|---|---|---|
| course_key | text | yes |  |

### vp_course_credits

| Column | Type | Needed | Default |
|---|---|---|---|
| course_key | text | yes |  |
| title | text | yes | '' |
| credits | int | yes |  |
| offering | text | yes | B |
| programme | text | yes | '' |
| set_by | uuid |  |  |
| updated_at | ts | yes | now |

### vp_tutors

| Column | Type | Needed | Default |
|---|---|---|---|
| user_id | uuid | yes | auth_users(id) cascade |
| full_name | text | yes |  |
| phone | text | yes | '' |
| country | text | yes | '' |
| city | text | yes | '' |
| area | text | yes | '' |
| subjects | text | yes | '' |
| languages | text | yes | '' |
| home_visits | bool | yes | false |
| id_type | text | yes | '' |
| id_path | text |  |  |
| pcc_path | text |  |  |
| pcc_issuer | text | yes | '' |
| pcc_issued_on | date |  |  |
| pcc_valid_until | date |  |  |
| ref1 | text | yes | '' |
| ref2 | text | yes | '' |
| training_pct | int |  |  |
| training_flags | int |  |  |
| training_at | ts |  |  |
| status | text | yes | applied |
| status_note | text | yes | '' |
| verified_by | uuid |  |  |
| verified_at | ts |  |  |

### vp_audits

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| tutor_id | uuid | yes | vp_tutors(user_id) cascade |
| kind | text | yes |  |
| due | date | yes |  |
| result | text | yes | open |
| note | text | yes | '' |
| auditor_id | uuid |  |  |
| done_at | ts |  |  |
| created_at | ts | yes | now |

### vp_cases

| Column | Type | Needed | Default |
|---|---|---|---|
| id | uuid | yes | uuid |
| case_no | text | yes |  (unique) |
| reporter_id | uuid | yes | auth_users(id) cascade |
| category | text | yes |  |
| booking_ref | text | yes | '' |
| tutor_id | uuid |  |  |
| facts | text | yes |  |
| evidence_path | text |  |  |
| safety | bool | yes | false |
| stage | text | yes | lodged |
| decision | text | yes | '' |
| decision_note | text | yes | '' |
| appeal_text | text | yes | '' |
| decided_by | uuid |  |  |
| decided_at | ts |  |  |
| appealed_at | ts |  |  |
| closed_at | ts |  |  |
| created_at | ts | yes | now |

### vp_badges

| Column | Type | Needed | Default |
|---|---|---|---|
| code | text | yes |  |
| seq | int | yes | seq (unique) |
| user_id | uuid | yes | auth_users(id) cascade |
| kind | text | yes |  |
| title | text | yes |  |
| holder | text | yes |  |
| course_key | text | yes | '' |
| credits | int | yes | 0 |
| issued_at | ts | yes | now |
| prev_hash | text | yes |  |
| hash | text | yes |  (unique) |
| revoked | bool | yes | false |

## What changes for members

- Same member ids, same certificates, enrolments, badges and courses.
- Passwords and open sessions do not carry over. Each member signs in once with an emailed code, then may choose a password.
- The one-tap sign-in with another account is not offered. Email code and email plus password are.
- Private files are copied into the vault with the same names.
