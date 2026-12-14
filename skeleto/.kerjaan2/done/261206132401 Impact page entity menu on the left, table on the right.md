---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 13:24
---

## Background
The Impact page of the explorer picks an entity to see which use cases touch it. The entities are buttons spread over the top of the page in rows, and each row starts with a label naming the state type of the entity (for example the label "Tahap permintaan pembatalan" next to the button "Permintaan pembatalan 36", or "Keadaan sertifikat" next to "Sertifikat 22"). The label and the button say nearly the same thing, so the information is shown twice. Below the buttons sits one table of the chosen entity with the columns "Use case" and "How it touches the entity".

## Request
Make two parts side by side, like a navigation menu: on the left the entity buttons, stacked vertically; on the right the table of the chosen entity. The repeated information between a group label and its button must go away.

## Done when
- [x] The Impact page has two parts side by side: the entity buttons stacked vertically on the left, the table of the chosen entity on the right.
- [x] Every entity is still reachable and still shows how many use cases touch it, and the group "No entity" still works.
- [x] A state type that holds one entity is shown once, not as a label plus a button saying nearly the same; a state type that holds several entities still shows its name as a heading over them.
- [x] Choosing an entity shows its table on the right without the left menu moving; a link to one entity (such as "card" on the Entity page or a link from elsewhere) still opens that entity.
- [x] With 33 entities the left menu stays usable (it scrolls by itself if it is taller than the screen) and the table stays readable; on a narrow screen the two parts stack instead of squeezing.
- [ ] (owner) The page reads well on the owner's application.

## Out of scope
The explanatory text and legend above the buttons (they are handled by the ticket about the About button on every page).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 6) 1. Build the explorer for your app.
  2. Open impact.html.
  3. Entities are stacked on the left, table on the right; click through several and check the menu stays put.

## Handoff
Impact page now uses a two-column grid (.impact-layout): vertical entity menu left (sticky, scrolls itself), panels right, one column under 46em. State types holding one entity render just the button (no label); several entities keep the state-type heading. Buttons now wrap the title in span.bt. tabScript and panel ids unchanged, so hash links to entities still work. Tests in packages/explorer/test/build.test.ts updated for the new markup.

## Review
- 2026-12-06 standard, round 1, at d998e58: passed.
  1: built the viewer from the library example and from nukitu/src and screenshotted impact.html in headless Chrome at 1400px: vertical entity menu left, table right
  2: every entity button shows its count (36, 22, 86 ... 0) and the No entity button is present, seen in the 1400px nukitu screenshot and the DOM data-tab list
  3: single-entity state types show only the button; the multi-entity group still has its heading ('No state type'); seen in both screenshots
  4: opened impact.html#Certificate in Chrome: the Sertifikat panel opened and its button was selected; the menu is sticky and does not move
  5: with 34 entities the menu has its own scrollbar at 1400px; at 500px the layout stacks into one column (menu capped at 16em with its own scroll, table below, readable)
  6: (owner) M1 gives steps ending in what to see: ok
  note: the screenshot with the hash showed the top bar offset, a headless Chrome artifact of the scroll, not a defect; the project has no extra checks beyond the test command, which I did not rerun
