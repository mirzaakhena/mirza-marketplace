---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 07:36
---

## Background
The Areas page of the explorer has tabs Core, Supporting and Generic. Under a tab, every area is shown in full one after another: description, decisions, then its use cases grouped by actor, each group under its own heading. The owner finds this hard to read and has to scroll far.

## Request
In the owner's words: "saya ingin untuk setiap rolenya bisa dibuat tab saja karena membacanya agaka sulit. Selain itu, untuk setiap Usecasesnya bisa dibuat collapse saja (seperti accordion) sehingga user bisa melihat semua judul usecase banyak sekaligus tanpa harus scroll ke bawah."

Asked what exactly collapses, the owner answered: "yang dicollapse itu adalah seperti (based on the owner's Areas page) - Pembatalan - Tambah Jam - Pemesanan - ..." — that is, each area is the collapsible item.

## Done when
- [x] Under the Core, Supporting and Generic tabs, every area (for example Pembatalan, Tambah Jam, Pemesanan) is one collapsible row, closed when the page opens; a closed row shows the area's name, its class and how many use cases it has, so all areas of a tab can be seen at once.
- [x] Opening a row shows that area's description, decisions and use cases; closing hides them again; several areas can be open at once.
- [x] Inside an open area, the actors (such as Admin, Customer, Mitra, Penjadwal) are tabs, each with its number of use cases; only the chosen actor's use case titles show, and the first actor is chosen to begin with.
- [x] Choosing an actor in one area changes nothing in another area or in the Core, Supporting and Generic tabs.
- [x] A link that points to one area (as on the Sequence page) opens the right class tab with that area open.
- [x] An area without use cases or without an area file still says so when opened.
- [ ] (owner) The page reads well on the owner's application.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 7) 1. After the ticket is merged, in a terminal: cd /Users/mirza/Workspace/skeleto/packages/explorer
  2. Run: npx tsx src/cli.ts build /Users/mirza/Workspace/nukitu/src /tmp/nukitu-view
  3. Run: open /tmp/nukitu-view/areas.html
  4. You should see the tabs Core, Supporting and Generic, and under Core closed rows such as Pembatalan, Tambah jam and Pemesanan, each with its class and number of use cases.
  5. Click Pembatalan: its description, decisions and actor tabs (Admin, Customer, Mitra, Penjadwal) appear, with Admin chosen. Click another actor to see only that actor's use case titles. Judge whether this reads well.

## Handoff
The explorer's Areas page now shows each area as a closed details row (name, class, use case count); inside, use cases are split into actor tabs scoped to that area, and areas.html#<area> opens the row below the top bar. Done because the owner found the long page hard to read. Must not break: tabScript now selects only [role=tab][data-tab], so inner tabs must not carry data-tab; actor tabs are hidden without script and each actor keeps its heading.

## Review
- 2026-12-06 standard, round 1, at 649addd: passed.
  1: headless Chrome on nukitu/src build: Core 6, Supporting 12, Generic 1 areas, each a closed 44px row (all within an 800px-high screen), summary shows name, class, count (e.g. Pembatalan cancellation Core 9 use cases); same on a fixture
  2: real mouse clicks on a fixture: opening a row showed reason, decision and use cases; a second row opened while the first stayed open; clicking again closed only that one; Enter on a focused summary also opens
  3: opened row shows actor tabs with counts, first selected, only its titles; on all 19 nukitu areas each tab showed exactly its own panel with li count equal to the tab number, and the tab numbers sum to the row count
  4: choosing Bob in one area and Cat in another left each other and the Core class tab unchanged; both choices held after switching to Generic and back and after close/reopen
  5: clicked the Area link on the fixture Sequence page: Generic tab with identity open; areas.html#<area> for every fixture and all 19 nukitu areas showed the right tab, only that row open, below the top bar (also at 360px width); in-page hashchange works too
  6: fixture area without use cases opens to 'No use cases yet, assumed to exist.'; folder without area file opens to 'This folder has no area file.' under No class
  7: (owner) not judged; M1 build command run on nukitu/src and its expected rows and Admin/Customer/Mitra/Penjadwal tabs with Admin chosen match what the page shows
  note: area.test.ts (12 pass) and explorer typecheck pass in a copy; tests are markup-only, the script behaviour has no automated test, proven here in the browser; with script off all actor headings and titles still show; no page exceptions; actor tabpanels have no aria-labelledby (minor)
