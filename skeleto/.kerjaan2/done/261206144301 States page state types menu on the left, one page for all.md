---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 14:43
---

## Background
The explorer has a page "All states" (states.html) that draws the diagrams of every state type one below the other with a filter by actor, and, separately, one page for each state type (state-<name>.html) with its own diagram, a numbered table of transitions and notes on its states. The pages for each state type are reached through a "State" drop-down in the top bar and from other pages (for example the Entity cards and the Actors page). The drop-down is redundant: the owner wants one page with a menu on the left instead.

## Request
In the owner's words: apply the same layout as the Impact and Sequence pages (a menu on the left, the content on the right, and a simpler header) to the page that shows the state diagrams. The left menu lists the state types by their titles, for example "Tahap permintaan pembatalan", "Keadaan sertifikat", "Tahap Kontrak", "Tahap permintaan tambah jam", one under the other, not as a drop-down.

## Done when
- [x] states.html has a vertical menu on the left listing every state type by its title (no drop-down), and on the right the content of the chosen state type: its diagram, its numbered table of transitions and the notes on its states, as the page of that state type shows today.
- [x] The filter by actor still works on the chosen state type.
- [x] A link to one state type (from the Entity cards, the Actors page and elsewhere) opens states.html with that state type chosen; the separate pages state-<name>.html no longer exist and nothing links to them.
- [x] The first state type is chosen when the page opens with no address to a state type; the menu scrolls by itself when it is taller than the screen, and on a narrow screen the two parts stack, like the Impact page.
- [x] Nothing that the pages of the state types showed is lost except the repeated headers.
- [ ] (owner) The page reads well on the owner's application.

## Out of scope
The top bar (handled by the ticket about the plain links in the top bar).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 6) 1. Build the explorer for your application.
  2. Open states.html.
  3. Click each state type in the left menu and an actor button. You should see its diagram, table and notes read well.

## Handoff
states.html is now the one page of all state types: a left menu of buttons (data-state) and one section per type (diagram, numbered table, notes); built in actor.ts from sectionOf in state.ts. The address is #Name or #Name&actor=X (actorScript in picker.ts); each section has its own actor picker. state-<name>.html pages are gone; stateView in state.ts keeps only cards pointing to states.html#Name so the old top-bar drop-down still works until its ticket removes it (then delete stateView and fileOf stays for entity.ts links). Do not touch page.ts navBar here.

## Review
- 2026-12-06 standard, round 1, at 1ad197e: passed.
  1: built example into private scratchpad, driven in headless Chrome at 1200px: 4 tab buttons by title (Ketersediaan buku, Status denda, Tahap peminjaman, Tahap reservasi), 0 select elements, chosen section shows diagram svg, Transitions h3 with numbered table, The states notes
  2: #LoanStage&actor=Anggota faded 2 of 6 rows and lit 6 elements; actor=Time faded 5 of 6; clicking an actor on FineStatus faded 3/4 and clear resets; hash updates
  3: built example and nukitu: no state-*.html file, grep of every built page finds no state-*.html link; clicking the Entity page link states.html#LoanStage opens LoanStage; deep links #LoanStage and #LoanStage&actor=X work; there is no separate Actors page, its role is states.html itself
  4: no hash and #Nope open BookAvailability; at 500px grid is one column, tabs position static max-height 16em; at 1200px sticky + overflow-y auto, as Impact
  5: legend, description, entity and file, table, notes kept per section (read by code and Chrome); legend moved to the page header, one copy instead of one per page
  6: owner item, Manual checks M1 is followable
  note: switching state type drops the actor when the new type lacks it; kept when present, by design. Top bar State drop-down still present until its ticket; stateView only keeps cards. Did not rerun the suite per the brief.
