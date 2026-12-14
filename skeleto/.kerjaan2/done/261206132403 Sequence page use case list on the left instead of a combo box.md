---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: [261206132402]
related: []
touches: []
created: 2026-12-06 13:24
---

## Background
The Sequence page of the explorer picks a use case with a combo box (a drop-down list) and previous and next arrows, and draws the sequence of that one use case. The Impact page (see the ticket about its menu on the left) is being changed so the choices form a vertical menu on the left and the content sits on the right.

## Request
In the owner's words: instead of a combo box for choosing each use case, use the same layout as the Impact page: the use cases in a vertical menu on the left and the content on the right. "By default tampilkan semua hanya ada sequence nya saja. berikan checkbox filter untuk menampilkan semuanya."

Settled with the owner: by default the menu lists only the use cases that have a sequence to show, so the ones that are not built yet are left out. A checkbox switches to all use cases, the ones not built yet included.

## Done when
- [x] The Sequence page has two parts side by side: the use cases as a vertical menu on the left, and the sequence of the chosen use case on the right; the combo box is gone. The previous and next arrows may stay if they still make sense.
- [x] When the page opens, the menu lists only the use cases that are built, and a checkbox, not checked, offers to include the ones not built yet; checking it adds them to the menu, unchecking removes them again.
- [x] A use case that is not built yet is marked as such in the menu and shows the same "not built yet" notice on the right as today.
- [x] The search box and the filters by actor, entity, state, outside system and status keep working and narrow the menu; the count of listed use cases is still shown.
- [x] A link to one use case (from the Actors, Areas, Impact and other pages) still opens that use case, also when it is not built yet (the checkbox is then switched on by itself so the use case is in the menu).
- [x] The menu scrolls by itself when it is taller than the screen, and on a narrow screen the two parts stack, like the Impact page.
- [ ] (owner) The page reads well on the owner's application.

## Out of scope
The explanations and details behind the About and Details buttons (handled by the ticket about the About button on every page).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 7) 1. Open the Sequence page of your application.
  2. Check the menu lists built use cases, tick the checkbox, pick one not built yet.
  3. Try filters and a narrow window.

## Handoff
Sequence page (packages/explorer/src/view/sequence.ts) now has a left menu of use-case links (nav.seqmenu) beside the sections, replacing the combo box. Checkbox f-all includes unbuilt use cases; passes() requires built unless checked. Choosing status 'Not built yet' or linking to an unbuilt use case switches the checkbox on. Prev/next kept. Stacks under 46em like Impact. build.test.ts id list updated (pick -> f-all). Must not break: #id and #id/line hash links.

## Review
- 2026-12-06 standard, round 1, at b0bb491: passed.
  1: built example viewer, headless Chrome at 1300px: grid 270px+982px, nav.seqmenu left, sections right, no #pick element, prev/next kept (screenshot scratchpad wide.png)
  2: opens 15 of 16, f-all unchecked; checked -> 16 incl. unbuilt; unchecked -> 15
  3: unbuilt shows '(not built yet)' in menu; clicking it shows the skeleton notice on the right (.skeleton present)
  4: search loan -> 5; actor Anggota -> 8; entity/state Fine -> 4; status planned -> 1 and switches checkbox on; count text still shown
  5: truly fresh loads via about:blank: #implExtendLoan and #implExtendLoan/5 -> checkbox on, unbuilt shown; #implPayFine -> checkbox off, built shown; hashchange to unbuilt also switches it on
  6: menu overflow-y auto, scrollbar visible at 500px (narrow.png); at 500px grid becomes a column, menu above content, max-height 14em
  7: (owner) Manual checks M1 has followable steps; not blocking
  note: unchecking the checkbox while an unbuilt use case is shown jumps to the first built one while the URL hash still names the unbuilt one; minor
  note: picking status 'Not built yet' then unchecking the box lists nothing; minor
  note: tests not rerun per brief; build.test.ts change is only the id list pick -> f-all
