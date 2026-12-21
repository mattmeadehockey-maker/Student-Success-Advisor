# Vendor security questionnaire: answer sheet (HECVAT-style)

Written 2026-12-18. This is **not** a completed HECVAT. Babson IT will send their own form (HECVAT Lite or Full, or
theirs). This sheet has honest first answers grouped the way those forms are, so filling the real one takes an hour, not
a week. **Yes** = true today and checkable (evidence in `security-overview-and-data-map.md`). **Partial** = true with a
limit. **No / Not yet** = not true today. When a question here does not match theirs, answer theirs from this evidence,
never from this wording. Matt reviews before anything is sent; a wrong "Yes" is worse than a "Not yet".

## A. Company and product

| Question | Answer |
| --- | --- |
| Who runs the service? | One person, the site owner (Matt Meade). No employees or subcontractors |
| Hosting | Fly.io, one machine and one volume, region `ewr` (US). Fly is the infrastructure subprocessor |
| What does the product do with institution data? | Shows advisors and administrators summaries of their own students' standing; read-only connections to Workday and Canvas; never writes to school systems |
| Customers using it in production | Individual students today; **no institution has used it in a live pilot yet** |
| Financial viability / insurance | Not yet: no cyber insurance. **Ask the institution whether they require it** |

## B. Documentation and policies

| Question | Answer |
| --- | --- |
| Written information-security policy | **Partial.** This packet (overview, data map, incident plan) is the policy in practice; a one-page policy statement is a fast addition |
| Incident-response plan | **Draft written**, to be adopted and drilled: `incident-response-plan.md` |
| Business continuity / disaster recovery plan | **Partial.** Backups and the restore steps exist (`docs/deploy.md` section 5); a recovery drill has not been recorded. Target: restore within 4 hours, lose at most 24 hours of changes |
| Change management | Yes. Every release: backup, full automated tests (1,909), clean build from a clean checkout, deployed by one person, checked, with a rollback command |
| Vulnerability management | Partial. Dependencies audited (0 known production vulnerabilities on 2026-12-18); no scheduled scan, no third-party test |
| Penetration test / SOC 2 / ISO 27001 | **No.** None yet |
| Accessibility statement (VPAT / WCAG 2.1 AA) | **Not yet.** An accessibility check against WCAG 2.1 AA has not been completed |
| Staff security training / background checks | One person; no formal programme |

## C. Authentication, authorization and accounting

| Question | Answer |
| --- | --- |
| Single sign-on | Yes (built): Microsoft Entra, OpenID Connect, single tenant; not yet run against a real tenant |
| Does it enforce MFA | **For SSO accounts, Entra enforces it.** For the site's own accounts: an authenticator-app second step is live for the Owner account (deployed v198; **No** until the Owner turns it on); **not offered** to Administrators, advisors or students without school sign-in |
| Password rules | Minimum 8 characters; scrypt hashing with a unique salt; breached-password check: **No** |
| Account lockout | Yes: 5 wrong passwords per username locks 15 minutes; per-address limits |
| Session management | Random token, only its hash stored; httpOnly, SameSite=Lax, Secure; ended on sign-out, password change and account disable; **400-day life, no idle timeout** |
| Role-based access | Yes: student, advisor, administrator, owner; enforced server-side on every action |
| Separation between customers | Yes: institution id on every institution table; automated tests |
| Privileged (owner) access | One owner account; every owner action and every support view of an institution is logged; two-step sign-in is deployed (v198), **to be turned on by the Owner** |
| Audit logs | Yes: owner actions, institution events, advisor and administrator activity including AI questions. Administrators can read their institution's record. **No automatic retention limit or tamper-proofing** |

## D. Application and infrastructure security

| Question | Answer |
| --- | --- |
| Encryption in transit | Yes: HTTPS only, HSTS |
| Encryption at rest | Yes for the database and files via Fly's encrypted volume (**vendor statement, not independently verified**); stored connection secrets are additionally AES-256-GCM encrypted with a key held outside the database |
| Key management | `APP_ENCRYPTION_KEY` as a Fly secret, or a key file on the volume; rotation is a documented command; **no hardware key store** |
| Secure development | Automated tests on every change; lint and type checks; `npm audit`; no secrets in the repository; **no formal code review by a second person** |
| Web protections | Content-Security-Policy, framing blocked, nosniff, same-origin form checks, SameSite cookies; CSP allows inline scripts (documented limit) |
| Input and file handling | PDF header check, 10 MB limit, daily limits, files stored under the student's own folder only, never served to anyone else |
| Penetration testing | **Not yet** |
| Logging and monitoring | Server logs (in production they hold errors and request notes, no grades, chats or journal text; only a development machine with no email key prints email text) and a health log; **no outside uptime monitor and no alerting yet** (a to-do for the owner) |
| Malware scanning of uploads | **No.** Uploads are PDFs only, read by the AI, never executed |
| Patching | Dependencies updated by the owner when audit or release notes call for it; no fixed schedule |
| Network | Fly's edge; one public service; no other open ports |

## E. Data protection and privacy

| Question | Answer |
| --- | --- |
| What student data is held | See the data inventory in `security-overview-and-data-map.md`. No SSN, date of birth, financial aid, billing, health, disciplinary or immigration data is asked for |
| FERPA | Built to be used as a **school official with a legitimate educational interest** under the school's agreement; the school decides. Advisors see only what the Privacy page lists; the student can read exactly that in Settings → Privacy |
| Data location | United States (Fly region `ewr`); AI requests go to Google; email via Resend (US) |
| Data ownership | The institution owns its advising records; the student owns their own data. Nothing is sold, used for ads, or used to train AI models |
| Subprocessors | Fly.io (hosting), Google (Gemini AI), Resend (email), Microsoft (sign-in, if the school uses it), Cloudflare R2 (encrypted backups, **not on yet**). Canvas and Workday are the school's own systems, read only |
| AI use | Google Gemini on the institution's own paid key (under the school's agreement with Google, which does not let Google use content to improve its products). Advisors never see a student's AI chats. Students can see what the Advisor can read in Settings → Privacy |
| Retention and deletion | Student can delete at any time (gone at once; backups age out within 30 days). At the end of a license: 30 days to download, then everything is deleted (rehearsed on a copy of live data). The institution gets its advising records back |
| Data export | Every person gets a personal download link for 30 days when a license ends or they leave |
| Minimum aggregation | Groups under 3 are hidden in administrator totals; owner's combined numbers never describe groups under 10 |
| Breach notification | Proposed: the institution within 72 hours of confirming exposure (`incident-response-plan.md`); **to adopt**, or follow the institution's own number |
| Privacy notice | Plain-language Privacy and Terms pages on the site |

## F. Availability, backup and recovery

| Question | Answer |
| --- | --- |
| Availability target | Best effort; no uptime SLA offered for a pilot. Fly restarts the app if `/healthz` stops answering |
| Redundancy | **No.** One machine and one database file (documented trade-off for the pilot size) |
| Backups | Daily database copy (newest 7), Fly volume snapshots daily for 30 days, an extra copy before each deploy; encrypted off-site copy **not on yet** |
| Recovery objectives | Proposed: restore in 4 hours, lose up to 24 hours of changes; **a timed restore drill is still to be done** |
| Maintenance windows | Deploys take about a minute; the owner announces larger changes to an institution's Administrator beforehand |

## G. Third parties and integrations

| Question | Answer |
| --- | --- |
| Workday | Read-only report through a view-only integration user limited to one report; never written back; **not yet run against a real tenant** |
| Canvas | Read-only scopes; the student or institution key is stored encrypted and can be removed by them at any time |
| Microsoft Entra | Single tenant; `openid`, `profile`, `email` only |
| Third-party scripts or trackers | None. The policy blocks loading from other sites; usage counters are the site's own |

## What to do before sending any of this

1. Matt reads the three documents and strikes anything he cannot stand behind.
2. Close the cheap gaps first: set up the uptime monitor, turn on the encrypted off-site backup, run one timed restore
   drill, adopt the incident plan.
3. Decide on MFA for the Owner and on shorter sessions (see gaps 1 and 6 in the overview).
4. Ask Babson IT which form they use, and whether they require insurance, a penetration test or an accessibility statement
   for a pilot. A small pilot often does not.
