# Academics & Content Manager role

**Why:** let one staff member run the "Academics & Content" admin group without giving them
students, money, integrations, roles or platform settings.

**Role:** `content_manager`, built like `payment_manager` (assignable, requestable, can be switched
off by a superadmin, 24h console session).

**Can open:** Content, Categories, Exams, Exit Exams, AI Study, Site Content, Blog & Articles, Past Papers.

**Approaches**
- Reuse Editor: no code, but also opens comments, sponsors, analytics. Rejected.
- Grant `settings.manage`: smallest change, but opens Rewards, Integrations, Settings. Rejected.
- New role plus a narrow `academics.manage` permission (chosen, "FULL" scope picked by the owner).

**Limits (builder's call):** AI provider API keys and engine benchmarking stay admin-only, because
they are the same secrets as Integrations. "Save changes" for this role covers only the library,
categories, content list and exams.

**Database:** migration 023 widens the role checks. Not run against the live database here.
