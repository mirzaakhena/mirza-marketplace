---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: [261206144301, 261206144302]
related: []
touches: []
created: 2026-12-06 14:43
---

## Background
The top bar of every explorer page has drop-downs for Sequence, State and Entity: clicking the label opens a list of pages or items. The Sequence page now has its own menu on the left, and the State and Entity pages are getting one too (two other tickets), so the drop-downs repeat what the pages offer.

## Request
In the owner's words: the top bar no longer needs these drop-downs; clicking "Sequence" goes straight to its page, which is simpler. The same holds for State and Entity: plain links, not drop-downs.

## Done when
- [x] In the top bar, Sequence, State and Entity are plain links that go straight to their pages (sequence.html, states.html, entity.html); no item of the bar opens a drop-down any more.
- [x] The link of the open page is still marked as open.
- [x] Everything that was reachable through a drop-down is still reachable from the page itself (through its menu on the left).
- [x] The code and styles of the drop-down menus are gone, not left unused.
- [ ] (owner) The bar looks right on the owner's application.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 5) 1. Build the viewer on your application.
  2. Open any page.
  3. Check the bar: Sequence, State, Entity are plain links with no arrow and no drop-down; the open page is highlighted.

## Handoff
The explorer top bar is now plain links, one per card. Removed the drop-down code: navBar grouping, menu CSS, menuScript (the About-box click-away closer stays as aboutScript), Card.menu/under, stateView (its cards only fed the drop-down), and the leftover menu click handlers in entity.ts and sequence.ts. The States card from actorView is labelled State and sits before Sequence in VIEWS. entity.ts now checks links.has("allstates") before linking a state type. Must not break: state types linked from the entity page, the open-page mark in the bar.

## Review
- 2026-12-06 standard, round 1, at f984774: passed.
  1: Built example and nukitu/src into a private scratchpad folder; on all 12 pages of both builds the nav has no details/summary, and State/Sequence/Entity link to states/sequence/entity.html; no details.menu in built HTML; test asserts it per page
  2: Every built page (24 checked by grep) has exactly one a.on aria-current=page matching the page; screenshots of states in light and dark show State highlighted
  3: Headless Chrome: states.html left menu lists all 4 state types, entity.html entmenu all entities, sequence.html seqmenu all use cases; entity page links state types on links.has('allstates'), tested. Narrow 420 shot was cropped by Chrome min window; bar wraps to rows, judged by that
  4: grep of explorer src, README, docs, skills finds no menuScript, details.menu, Card.menu/under, stateView; remaining details are about-box and filterbox, not in the bar. note: unused 'type Card, type View' import left in view/state.ts (follow-up F1)
  5: (owner) not judged; M1 steps are followable

## Follow-ups
- F1 [open] packages/explorer/src/view/state.ts line 4 still imports 'type Card, type View' from ./page.js, unused since stateView was removed; drop them from the import.
