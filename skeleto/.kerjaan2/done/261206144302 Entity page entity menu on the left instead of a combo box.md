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
The Entity page of the explorer shows the diagram of all entities and, below it, a card for each entity chosen with a combo box (a drop-down list) and previous and next arrows. The top bar has an "Entity" drop-down that lists the entities too. The owner wants the top bar items to be plain links, so the page itself must offer the list of entities.

## Request
Give the Entity page a vertical menu on the left that lists the entities, and the content on the right (the diagram and the card of the chosen entity), like the Impact and Sequence pages. The combo box goes away.

## Done when
- [x] The Entity page has a vertical menu on the left listing every entity by its title, grouped as the top bar drop-down groups them today, and the diagram and the card of the chosen entity on the right; the combo box is gone.
- [x] Choosing an entity in the menu shows its card and marks it in the diagram, as the combo box does today; clicking an entity in the diagram still chooses it, and the menu follows.
- [x] A link to one entity (entity.html#<name>, from other pages) still opens that entity.
- [x] The menu scrolls by itself when it is taller than the screen, and on a narrow screen the two parts stack, like the Impact page.
- [ ] (owner) The page reads well on the owner's application.

## Out of scope
The top bar (handled by the ticket about the plain links in the top bar).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 5) 1. Build the viewer for your application.
  2. Open entity.html.
  3. See the list of entities on the left and the diagram and card on the right.
  4. Click entries and diagram boxes.

## Handoff
Entity page (packages/explorer/src/view/entity.ts) now has a vertical nav.entmenu on the left (grouped by folder like the top bar, via the shared groupsOf) and the diagram, prev/next arrows and cards in .entmain on the right. The select is removed; the script marks the current menu link (aria-current) and scrolls only the menu itself. Layout CSS mirrors the Sequence page and stacks under 46em. Top bar untouched. Hash links and diagram clicks work as before. build.test.ts updated: no #pick/select, menu present.

## Review
- 2026-12-06 standard, round 1, at e8e4ade: passed.
  1: built example viewer, headless Chrome at 1280x800: 7 menu links by title (Buku..Reservasi) under group label 'entity' (same groupsOf as top bar), diagram and card on right, 0 select elements; screenshot confirms
  2: CDP: menu click -> card+box marked+aria-current; real mouse click on Fine diagram field -> hash #Fine, menu followed; next/prev arrows also followed
  3: entity.html#Branch loaded fresh -> Branch card, menu current, box marked; hashchange to Fine also works
  4: wide: menu sticky, overflow-y auto; in 300px-high window menu clientHeight 240 < scrollHeight 296 and scrolls (scrollTop 56) to keep last current item visible while window stays at 0; at 420px width grid is one column, menu static above content, no horizontal scroll (screenshot)
  5: owner line; Manual checks M1 has steps from a cold start but build step is vague (no command named, e.g. skeleto-explorer build <dir> <out>) - note only
  note: build.test.ts assertions check no select/#pick and menu present; adequate, behavior proven in browser
