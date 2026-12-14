---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 07:36
---

## Background
The Queue page of the explorer lists open gaps, assumptions, recommendations, planned skeletons, shortcuts, decisions and risky unproven use cases in tabs, each as a table. There is no way to search; finding one item means reading through the table.

## Request
The owner wants a search filter on the Queue page.

## Done when
- [x] The Queue page has a search box; typing in it leaves only the rows whose text (such as id, question or decision, use case, file location) contains what was typed, ignoring upper and lower case.
- [x] The search applies to every tab and stays in effect when switching tabs, and the reader can tell how many rows match in each tab.
- [x] Clearing the box shows every row again.
- [x] A tab with no matching row says so.
- [x] A link that points to one item on the Queue page still opens that item.
- [ ] (owner) The search box looks right on the owner's application.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] While searching, each tab shows 'matches of total' and a line gives the total over all tabs; the group labels keep their unfiltered totals; the selected tab does not change by itself
  Why: Group labels say what waits for the owner, which a search does not change
  If wrong: queueSearchScript in packages/explorer/src/view/queue.ts
- A2 [unseen] A row's searched text includes the file locations in its collapsed 'referred to' list; a match must lie within one cell; spaces at the ends of the typed text are ignored; a link to a row the search hides clears the search
  Why: They are part of the row, and a linked item must stay reachable
  If wrong: queueSearchScript in packages/explorer/src/view/queue.ts

## Manual checks
- M1 [waiting] (item 6) 1. In /Users/mirza/Workspace/skeleto (with this ticket merged) run: npx tsx packages/explorer/src/cli.ts build <your application's source folder> /tmp/queue-site
  2. Open /tmp/queue-site/queue.html in a browser.
  3. Type a word from one of your questions into the box above the tabs.
  4. You should see a search box that fits the page, only matching rows, each tab counting 'N of M', and a total beside the box; clearing the box brings every row back. Check the dark theme and a narrow window too.

## Handoff
Queue page of the explorer got a search box above the tabs (queueSearchScript in src/view/queue.ts, run after tabScript). It hides non-matching rows in every tab, shows 'N of M' on each tab, says when a tab has no match, and clears itself when a link targets a hidden row. The box is rendered hidden and shown by the script, so without script the page is unchanged. Must not break: row ids as link targets, tabScript opening the linked tab, and the server-rendered tab counts that a build test reads.
