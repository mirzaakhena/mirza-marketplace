// The Dependencies tab's graph: which open ticket (Todo, In progress, Review)
// waits for which, laid out
// top down as the Flow diagram reads (a ticket stands below every open ticket it
// waits for).
// Pure: no DOM, so tests read it too. app.js draws what it returns.
'use strict';

// Assumption R4WQ8N: the tickets in Todo, In progress and Review are boxes,
// and only blocked_by draws an arrow (related has no direction). An arrow
// goes from the ticket waited for to the ticket waiting. A blocker in Backlog
// or Cancel draws no box; the waiting ticket names it, so it never looks free
// when it is not. A done blocker is not shown. A ticket with no arrow is a
// box too: every ticket that waits for no open ticket stands in the top row.
(function () {
  const W = 260;
  const H = 108;
  const SLOT = 12; // the width an arrow takes in a row it only crosses
  const GX = 28;
  const GY = 56;
  const PAD = 24;
  const SHOWN = ['todo', 'in_progress', 'review'];

  // all: the board's tickets ({ id, status, blockedBy }), in the order wanted.
  function layout(all) {
    const byId = new Map(all.map((t) => [t.id, t]));
    const shown = all.filter((t) => SHOWN.includes(t.status));
    const isShown = new Set(shown.map((t) => t.id));
    const nodes = new Map(shown.map((t) => {
      const open = (t.blockedBy || []).filter((id) => byId.has(id) && byId.get(id).status !== 'done');
      return [t.id, { id: t.id, from: open.filter((id) => isShown.has(id)), to: [], outside: open.filter((id) => !isShown.has(id)) }];
    }));
    for (const n of nodes.values()) for (const id of n.from) nodes.get(id).to.push(n.id);
    const edges = [...nodes.values()].flatMap((n) => n.from.map((from) => ({ from, to: n.id })));

    // The row: the longest chain of blockers. A ring (a mistake on the
    // board) is cut at the ticket where it is met again.
    const row = new Map();
    const visiting = new Set();
    const colOf = (id) => {
      if (row.has(id)) return row.get(id);
      visiting.add(id);
      let c = 0;
      for (const f of nodes.get(id).from) if (!visiting.has(f)) c = Math.max(c, colOf(f) + 1);
      visiting.delete(id);
      row.set(id, c);
      return c;
    };
    shown.forEach((t) => colOf(t.id));

    // Each group of connected tickets gets its own band, so a chain is read
    // on its own and every band starts in the top row. A band moves left as
    // far as the bands before it allow, row by row: a small group stands
    // beside the boxes of its own rows, not past the widest row of the board.
    const groupOf = new Map();
    const groups = [];
    for (const n of nodes.values()) {
      if (groupOf.has(n.id)) continue;
      const g = [];
      const todoList = [n.id];
      groupOf.set(n.id, g);
      while (todoList.length) {
        const id = todoList.pop();
        g.push(id);
        for (const next of [...nodes.get(id).from, ...nodes.get(id).to]) {
          if (!groupOf.has(next)) { groupOf.set(next, g); todoList.push(next); }
        }
      }
      groups.push(g);
    }
    groups.sort((a, b) => b.length - a.length);

    // An arrow that a longer chain already says is drawn faint, not left out:
    // a -> c beside a -> b -> c.
    const reaches = (from, to) => {
      const seen = new Set();
      const next = nodes.get(to).from.filter((id) => id !== from);
      while (next.length) {
        const id = next.pop();
        if (id === from) return true;
        if (id === to || seen.has(id)) continue;
        seen.add(id);
        next.push(...nodes.get(id).from);
      }
      return false;
    };

    const at = new Map(shown.map((t, i) => [t.id, i]));
    const boxes = [];
    const wires = [];
    const bands = [];
    for (const g of groups) {
      // The rows, with a slot for every arrow that crosses one.
      const rows = [];
      const item = (r, id) => {
        const it = { id, up: [], down: [], w: id ? W : SLOT };
        (rows[r] ||= []).push(it);
        return it;
      };
      const items = new Map([...g].sort((a, b) => at.get(a) - at.get(b)).map((id) => [id, item(row.get(id), id)]));
      const chains = edges.filter((e) => items.has(e.to)).map((e) => {
        const chain = [items.get(e.from)];
        for (let r = row.get(e.from) + 1; r < row.get(e.to); r++) chain.push(item(r, null));
        chain.push(items.get(e.to));
        for (let i = 1; i < chain.length; i++) { chain[i - 1].down.push(chain[i]); chain[i].up.push(chain[i - 1]); }
        return { ...e, chain };
      });
      // Fewer crossings: order each row by where its neighbours stand.
      const place = () => rows.forEach((list) => list.forEach((it, i) => { it.pos = (i + 0.5) / list.length; }));
      const mean = (list, fallback) => (list.length ? list.reduce((s, x) => s + x.pos, 0) / list.length : fallback);
      place();
      for (let round = 0; round < 6; round++) {
        const side = round % 2 ? 'down' : 'up';
        for (const list of round % 2 ? [...rows].reverse() : rows) {
          list.sort((a, b) => mean(a[side], a.pos) - mean(b[side], b.pos));
          place();
        }
      }
      const wide = rows.map((list) => list.reduce((s, it) => s + it.w + GX, -GX));
      bands.push({ rows, wide, chains, width: Math.max(...wide) });
    }

    const edge = []; // where each row is taken up to
    let deepest = 0;
    for (const { rows, wide, chains, width: band } of bands) {
      const inset = wide.map((w) => (band - w) / 2);
      const left = Math.max(...inset.map((dx, r) => (edge[r] === undefined ? PAD : edge[r] + GX) - dx));
      rows.forEach((list, r) => {
        let x = left + inset[r];
        for (const it of list) {
          Object.assign(it, { x, y: PAD + r * (H + GY) });
          if (it.id) boxes.push({ ...nodes.get(it.id), x: it.x, y: it.y, w: W, h: H });
          x += it.w + GX;
        }
        edge[r] = x - GX;
      });
      for (const { from, to, chain } of chains) {
        const mid = (it) => it.x + it.w / 2;
        let d = `M${mid(chain[0])},${chain[0].y + H}`;
        for (let i = 1; i < chain.length; i++) {
          const a = chain[i - 1];
          const b = chain[i];
          const y = a.y + H;
          d += ` C${mid(a)},${y + GY / 2} ${mid(b)},${b.y - GY / 2} ${mid(b)},${b.y}`;
          if (i < chain.length - 1) d += ` L${mid(b)},${b.y + H}`;
        }
        wires.push({ from, to, d, implied: reaches(from, to) });
      }
      deepest = Math.max(deepest, rows.length);
    }
    const width = bands.length ? Math.max(...edge) + PAD : 0;
    return { boxes, wires, width, height: deepest ? PAD * 2 + deepest * (H + GY) - GY : 0, total: shown.length };
  }

  // The tickets before and after one, however far.
  function chainOf(boxes, id) {
    const byId = new Map(boxes.map((b) => [b.id, b]));
    const walk = (side) => {
      const seen = new Set();
      const next = [id];
      while (next.length) for (const n of byId.get(next.pop())?.[side] || []) if (!seen.has(n)) { seen.add(n); next.push(n); }
      return seen;
    };
    return { before: walk('from'), after: walk('to') };
  }

  // A title in at most `lines` lines of `size` characters.
  function wrap(text, size, lines) {
    const out = [''];
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const line = out.at(-1);
      if (!line) out[out.length - 1] = word;
      else if (line.length + 1 + word.length <= size) out[out.length - 1] = `${line} ${word}`;
      else out.push(word);
    }
    const cut = out.slice(0, lines).map((l) => (l.length > size ? `${l.slice(0, size - 1)}…` : l));
    if (out.length > lines && !cut.at(-1).endsWith('…')) cut[lines - 1] = `${cut.at(-1).slice(0, size - 1)}…`;
    return cut;
  }

  globalThis.AgtDeps = { layout, chainOf, wrap };
})();
