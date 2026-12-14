---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-07 18:49
---

## Background
DEV-16 keeps the prototype outside Skeleto, free in language and form, with only the minimal constraints needed to infer entities and use cases from it (among them a repository layer where the dummy and the API implementation share one interface). An application used as a case study found that this is not enough when the prototype's code is carried on into the real application: after the backend was built, removing the example data took many tickets and hundreds of files, because (1) hundreds of backend tests compared results with the prototype, so removing it meant rewriting tests, and at one point seven business rules lost their guard with no test turning red; (2) one shared folder held example data, imitation logic, types, formulas and display helpers together, imported directly by the screens, so it could not be thrown away as a whole.

The owner, in their words: "Saya ingin kamu masukkan itu sebagai aturan. Tapi ini bukan khusus untuk project Nukitu ya. Aturan ini harus bisa berlaku secara global. Anggap saja Nukitu ini hanya studi kasus."

Proposed and approved by the owner:
1. Four separate places: Screens (display, wording, number format; kept), Contract (the repository interfaces and their data types; kept), Dummy (example data and imitation logic in ONE folder; thrown away whole), API (the implementation that calls the backend; kept).
2. Screens know only the contract; the dummy is chosen at one single wiring point.
3. A guard test from the first day that fails when a screen or the contract imports from the dummy folder.
4. What stays in use after integration (types, formatters, wording) must not live inside the dummy folder.
5. At the saturation point, the rules the dummy runs are written down as rules (Decisions), and backend tests are made from that writing with their own made-up data. The backend is never compared with the dummy.
6. The real application carries no demo mode; if a demo for the client is still needed, its version is tagged in git.
Measure of success: when integration is done, deleting the dummy folder and changing the one wiring point is enough, and every test stays green.

The owner's understanding that matters: what is left behind is the EXAMPLE (the data) of the prototype; the flow, the rules and how the screens compose their sentences are still taken from the prototype.

## Request
Make these rules of the Skeleto rule set, tightening DEV-16, not removing it. Decided by the owner (2026-12-07): they are mandatory ONLY when the prototype's code is carried on to become the application. The owner decides that at the start of the prototype and the answer is written down. A mock-up that will be thrown away keeps only the present minimal constraints. The rules hold for any application and any language or framework of the frontend; no application is named.

Added by the owner while the ticket was in flight, on how logic is divided between frontend and backend. The owner rejected the wording "screens neither decide nor compute business rules; they show what the backend returns" and said: "Untuk validasi sederhana semua harus ada di frontend. basically frontend jelas tetap boleh punya logic tetapi logic untuk menjalankan aplikasi frontend itu sendiri termasuk state untuk menampilkan data dan sebagainya. Backend hanya mengurus bagian proses bisnis." Then, on whether the backend still checks input: "Tentu saja input tetap harus dijaga di backend supaya tetap valid. kaidah 'DO NOT TRUST FRONTEND' tetap kita tegakkan karena bisa jadi API nya dipanggil secara langsung". So: the frontend holds the logic that runs the frontend itself (screen state, navigation, how data is presented) and all simple validation (required, format, length, range); the backend holds the business process (rules, computations, changes of state, whether an action is allowed); the backend never trusts the frontend and checks its input again at its edge, because the API can be called directly. This holds for every application, whether or not the prototype's code is carried on, and with any frontend (a later port to another frontend rewrites screen logic and simple validation, while the business process stays in the backend).

Decided by the owner (2026-12-07) on the reviewer's finding that DEV-16 clashes with the "thrown away" answer: a prototype stays in the application's repository as long as it is the source from which entities and use cases are inferred; a mock-up answered "thrown away" may be deleted once the skeleton of entities and use cases is decided by the owner; the check "a dummy implementation next to the API one" holds only until integration is done, and after it the check is that the dummy is gone. The owner agreed with this ("Saya setuju.").

## Done when
- [x] The rule set says that at the start of a prototype the owner decides whether its code is carried on into the application, where that answer is written, and that the rules below are mandatory only then.
- [x] Each of the six points above and the measure of success is in the rule set (DEV-16 tightened or new numbered rules beside it, numbered as docs/README.md prescribes, each with level and who checks it), with a short reason; a point an existing rule or data principle already covers widens or refers to it instead of repeating it.
- [x] REVIEW_CHECKLIST.md lists them and says what a reviewer looks for.
- [x] The discovery skill (and the modeler agent where it matters) asks the owner the carry-on question at the start of the prototype and builds the prototype in that shape when the answer is yes.
- [x] No rule names Nukitu, money or HTTP specifics beyond what the existing prototype and controller rules already speak of, and none ties the shape to one language or framework.
- [x] The repository's tests, typecheck and build pass.
- [x] The rule set states, as numbered rules that apply to every application (not only a carried-on prototype): the frontend holds the logic of running itself and all simple validation; the business process lives in the backend only; the backend does not trust the frontend and checks input again even when the frontend already did. An existing rule that already says a part of this is widened or referred to, not repeated, and no rule forbids the frontend to have logic of its own.
- [x] DEV-16 and its checklist row no longer clash with the new rules: the prototype is kept while it is the source for inferring entities and use cases; a thrown-away mock-up may be deleted after the owner decided the skeleton; a dummy next to the API implementation is asked for only until integration is done, and its absence after that.

## Out of scope
Applying the rules to any application.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] The carry-on answer is written in the application's root CLAUDE.md, one sentence with the answer, the owner and the date
  Why: DEV-24 already makes that file the place every AI session reads for application-specific rules; the draft is archived (DEV-20) and Decision markers only live in backend code
  If wrong: Change the place named in DEV-25, its checklist row, the discovery skill step 5 and the modeler input 3
- A2 [unseen] The guard test (DEV-28) refuses an import from the dummy folder by any file other than the wiring point, including the API part and screen tests, not only screens and the contract
  Why: The measure of success (delete the dummy folder, change the wiring point, every test green) fails if the API or a screen test imports the dummy, so the narrower guard would not protect it
  If wrong: Narrow DEV-28 and its checklist row to screens and the contract
- A3 [unseen] Point 5 'written down as rules (Decisions)' is done by the modeler writing each dummy rule as a Recommendation in the backend skeleton, which the owner's confirmation turns into Decision (Recommendation)
  Why: UTG-6 lets a Decision hold only the owner's answer and its origin must be TechDebt, Assumption or Recommendation; the modeler may not write Decision
  If wrong: Let DEV-29 write Decision directly at saturation and allow a Prototype origin in UTG-6 and the explorer check
- A4 [unseen] The seven new rules are DEV-25 to DEV-31 in tahap-depan.md, level Wajib, each opening with 'Berlaku kalau kode prototipe diteruskan menjadi aplikasi (DEV-25)'; the measure of success is its own rule (DEV-31)
  Why: DEV-21 and DEV-12 are retired, 24 is the highest; the discovery skill test requires its DEV numbers to be headings in tahap-depan.md
  If wrong: Merge or renumber before merge; numbers are never reused once on main
- A5 [unseen] The frontend/backend division lives in docs/konsep/controller.md: CTL-2 widened (heading now says input the frontend already checked is checked again), new CTL-7 (frontend logic and simple validation) and CTL-8 (business process only in the backend), all Wajib, checked by a reviewer
  Why: The controller is the backend's edge that faces the frontend and CTL-2 already holds input checking; docs/ has no frontend document and a new rule file would need a new prefix
  If wrong: Move CTL-7 and CTL-8 to another document or prefix, retire their numbers, and restore the old CTL-2 heading in the checklist

## Decisions
- 2026-12-07 the owner changed what this ticket asks for: Owner: frontend keeps its own logic and all simple validation; backend holds only the business process and never trusts the frontend (input checked again at the backend, the API can be called directly)
- 2026-12-07 the owner changed what this ticket asks for: Owner: frontend keeps its own logic and all simple validation; backend holds only the business process and never trusts the frontend (input checked again at the backend, the API can be called directly)
- 2026-12-07 the owner changed what this ticket asks for: Owner agreed how DEV-16 fits the thrown-away answer: keep while it is the source, deletable after the skeleton is decided, dummy-next-to-API only until integration

## Handoff
DEV-25 to DEV-31 in tahap-depan.md: owner decides at the start whether prototype code is carried on (answer in app CLAUDE.md); only then four places plus wiring point and guard test, one dummy folder, dummy rules as Recommendation/Decision each with its own backend test, no demo mode, integration = delete dummy folder. DEV-16 fits it: prototype kept while it is the inference source, a thrown-away one may go after the skeleton is decided, dummy beside API only until integration. For every app: CTL-2 widened, CTL-7 (frontend logic, simple validation), CTL-8 (business process only in backend). Must not break: discovery-skill DEV numbers are tahap-depan headings; no doc forbids frontend logic.

## Review
- 2026-12-07 standard, round 1, at 0cc6f8b: passed.
  1: DEV-25, 'Kapan berlaku' and DEV-16 say it; readme tests pass in a copy of HEAD
  2: DEV-26..31 carry all six points and the success measure; no contradiction with DEV-16/17, data principles or UTG-6 (by reading)
  3: rows DEV-25..31 ask for each duty; 48 readme and discovery tests pass
  4: by reading plus discovery tests: step 5 asks and records, step 6 builds the shape, modeler agrees
  5: added lines show only HTTP and Flutter, inside re-edited old sentences; no Nukitu in docs, checklist, skills, agents
  6: the brief's recorded typecheck, tests and build on 5f16cff824
  7: CTL-2 widened, CTL-7 and CTL-8 hold for every application and allow frontend logic (by reading plus readme test)
  8: DEV-16 and its row match the owner's three points; reverting the row's integration clause fails one readme test
  note: CTL-8 does not say the prototype's dummy is exempt, though DEV-16 allows business logic there
  note: the modeler treats an unrecorded answer as thrown away while the DEV-25 row calls it undecided; it does report it

## Follow-ups
- F1 [ticketed] DEV-16 wording does not fit the two prototype fates added by DEV-25 (docs/proses/tahap-depan.md; needs an owner decision, because the ticket kept DEV-16's constraints as they were). DEV-16 says the prototype lives in the app repo from day one and is 'bukan berkas yang dibuang', and assumes a dummy and an API implementation of one interface, while DEV-25 offers 'Dibuang' (thrown away) as an answer held to exactly those constraints. Also the DEV-16 row of REVIEW_CHECKLIST.md still asks for a dummy repository next to the API one, which a carried-on app no longer has after DEV-31.
  → 261207184901
- F2 [ticketed] Dummy rules can be lost at integration (docs/proses/tahap-depan.md). DEV-29 writes each as a Recommendation and requires a backend test only once it is a Decision; DEV-31 closes integration regardless of open Recommendations, so an unconfirmed rule has no test and its dummy file:line evidence is gone. Suggest DEV-31 and its checklist row require every such Recommendation answered and tested before the dummy is deleted. Also the DEV-29 summary under 'Yang bisa diperiksa reviewer' should mention the test and the Recommendation state, as the checklist row does.
  → 261207190701
