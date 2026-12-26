// `agt view --demo`: synthetic boards held in memory, so the owner can see
// how every ticket and every page of the viewer looks in a given state.
// Nothing here reads or writes a file, runs git or looks at a real board.
// Every answer is a pure function of the fixture below, the overrides the
// page sends (its demo settings, kept in the browser) and the clock: the
// tickets' states are set, their ticket logs are written to match, and every
// count, badge, tab and drawer is derived from those, in the shapes the real
// API answers (snapshot.mjs, tabs.mjs).
// Assumption 4VK817: the demo's times are counted back from the minute
// the server started (a ticket's log spread evenly from its birth to its
// last line, so a restart moves every time along); the step of an agent at
// work changes every 6 s unless the owner typed one, said by the live
// stream; a test run marked running started two minutes before that clock;
// one idle worker is over the context limit; the Question numbers count
// what was answered first, then what is open.
import { statusAfter, phaseWords, rejectTip, ticketStats, ticketRow, ticketOrder, waitsFor } from './snapshot.mjs';
import { modelName } from './transcript.mjs';
import { resolveRun, runHead, sliceLog, runName, runQuery, RUN_NAME, qCopyId } from './tabs.mjs';
import { newCount, countLines, countsOf } from '../core/testrun.mjs';
import { dashboardOf } from './dashboard.mjs';
import { choiceWords, gateWords, gateCmd } from '../core/cmd-dod.mjs';
import { now as stampOf } from '../core/util.mjs';
import { flowSteps } from './flow.mjs';
import { foremanRow } from './foreman.mjs';
import { boardPage, depsPart, countsPart, ticketsPage, labelsPage, questionsPage, agentsPage } from './paging.mjs';

export const STATUSES = ['backlog', 'todo', 'in_progress', 'review', 'done', 'cancel'];
const CLOSED = ['done', 'cancel'];
const OPEN = ['todo', 'in_progress', 'review'];
const H = 3600000;
const MIN = 60000;

// The situations a ticket can be in, per status: the phases of
// core/state.mjs phase(), shown with the same words as the cards.
export const SITUATIONS = {
  backlog: ['backlog'],
  todo: ['dod-stage', 'dod-proposed', 'ready', 'blocked', 'owner:question', 'owner:dod', 'stopped:prerequisite', 'stopped:split'],
  in_progress: ['working', 'rejected:1', 'land-back', 'amended', 'amended:dod-proposed', 'owner:question', 'owner:stopped', 'owner:dod'],
  review: ['reviewing', 'raised', 'land-back-review', 'owner:rejections', 'owner:raised-dod', 'owner:question', 'owner:stopped', 'passed', 'passed:accepted', 'landing:fulltests'],
  done: ['done'],
  cancel: ['cancel'],
};
export const PRESETS = [['every', 'Every state once'], ['quiet', 'Quiet board'], ['busy', 'Busy board'], ['owner', 'Waiting for the owner']];

// ----- small deterministic helpers -----
const hash = (s) => {
  let h = 2166136261;
  for (const c of String(s)) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};
const hex = (seed, n) => Array.from({ length: Math.ceil(n / 8) }, (_, i) => hash(`${seed}:${i}`).toString(16).padStart(8, '0')).join('').slice(0, n);
const agentId = (seed) => `a${hex(seed, 16)}`;
const sha = (seed) => hex(`sha:${seed}`, 40);
const ms = (t) => (t ? new Date(String(t).replace(' ', 'T')).getTime() : null);

// ----- the fixture -----
// born: hours before the demo's clock started; last: minutes before it, the
// time of the ticket's last log line. w: which worker of the pool works it.
const MS_SHOP = [
  { id: 'MS-261208090001', title: 'Fondasi kasir', passed: true, at: 160 },
  { id: 'MS-261210090001', title: 'Keranjang dan pembayaran', passed: false, at: 100 },
  { id: 'MS-261213090001', title: 'Laporan', passed: false, at: 10 },
];
const [M1, M2, M3] = MS_SHOP.map((m) => m.id);
// A passed ticket waits to land, or lands while its milestone's full tests run (§123).
const isPassed = (sit) => sit.startsWith('passed') || sit === 'landing:fulltests';
const T = (id, title, status, situation, more = {}) => ({ id, title, status, situation, ...more });
const SHOP = [
  T('261209101501', 'Ekspor laporan penjualan ke PDF', 'backlog', 'backlog', { born: 120 }),
  T('261211143001', 'Mode gelap di layar kasir', 'backlog', 'backlog', { born: 70 }),
  T('261213090101', 'Diskon member di keranjang', 'todo', 'dod-stage', { milestone: M2, agent: 'worker', born: 5, last: 6, w: 0 }),
  T('261213091201', 'Struk bisa dicetak ulang', 'todo', 'dod-proposed', { milestone: M2, agent: 'reviewer', born: 5, last: 4, w: 1 }),
  T('261212160001', 'Batas kredit pelanggan grosir', 'todo', 'owner:question', { milestone: M2, questions: 2, born: 24, last: 50, w: 2 }),
  T('261212161001', 'Sinkron stok dengan gudang', 'todo', 'stopped:prerequisite', { milestone: M2, born: 24, last: 180, w: 2 }),
  T('261213100001', 'Kode promo di halaman bayar', 'todo', 'ready', { milestone: M2, born: 4, last: 40, w: 0, answered: 1 }),
  T('261213101501', 'Ubah teks tombol Bayar', 'todo', 'ready', { milestone: M2, light: true, born: 4, last: 35, w: 1 }),
  T('261213110001', 'Riwayat transaksi per kasir', 'todo', 'blocked', { milestone: M2, blocked_by: ['261212090001'], born: 3, last: 170 }),
  T('261212170001', 'Notifikasi stok menipis', 'todo', 'owner:question', { milestone: M2, blocked_by: ['261210120001'], questions: 1, born: 22, last: 100 }),
  T('261212180001', 'Pembulatan harga ke Rp100', 'todo', 'owner:dod', { milestone: M2, born: 20, last: 120, w: 3 }),
  T('261213120001', 'Modul laporan bulanan lengkap', 'todo', 'stopped:split', { milestone: M3, born: 2, last: 70, w: 4 }),
  T('261213130001', 'Grafik penjualan harian', 'todo', 'dod-stage', { milestone: M3, born: 1, last: 55 }),
  T('261212090001', 'Bayar dengan QRIS', 'in_progress', 'working', { milestone: M2, agent: 'worker', tests: true, born: 30, last: 12, w: 0, files: ['src/pay/qris.js', 'src/pay/index.js', 'test/qris.test.js'] }),
  T('261212100001', 'Retur barang tanpa struk', 'in_progress', 'owner:question', { milestone: M2, questions: 1, gap: 'R4TQ8N', born: 28, last: 90, w: 1 }),
  T('261212110001', 'Impor katalog dari CSV', 'in_progress', 'owner:stopped', { milestone: M2, born: 27, last: 120, w: 2 }),
  T('261212120001', 'Pajak PPN per item', 'in_progress', 'rejected:1', { milestone: M2, agent: 'worker', born: 26, last: 20, w: 3, step: 'Edit src/cart/tax.js' }),
  T('261212130001', 'Shift kasir buka dan tutup', 'in_progress', 'land-back', { milestone: M2, born: 26, last: 60, w: 4 }),
  T('261212140001', 'Satuan dus dan pcs', 'in_progress', 'amended', { milestone: M2, born: 25, last: 30, w: 0 }),
  T('261212150001', 'Harga grosir bertingkat', 'in_progress', 'amended:dod-proposed', { milestone: M2, agent: 'reviewer', born: 25, last: 8, w: 1 }),
  T('261211090001', 'Login kasir dengan PIN', 'review', 'reviewing', { milestone: M2, agent: 'reviewer', tests: true, born: 50, last: 9, w: 2, retire: 'reviewer' }),
  T('261211100001', 'Cari barang lewat barcode', 'review', 'owner:rejections', { milestone: M2, born: 50, last: 180, w: 3 }),
  T('261211110001', 'Laci uang terbuka otomatis', 'review', 'passed', { milestone: M2, born: 48, last: 25, w: 4 }),
  T('261211120001', 'Diskon akhir pekan', 'review', 'passed:accepted', { milestone: M2, born: 48, last: 60, w: 0 }),
  T('261211130001', 'Perbaiki salah ketik di struk', 'review', 'raised', { milestone: M2, type: 'bug', light: true, agent: 'reviewer', born: 47, last: 15, w: 1 }),
  T('261211140001', 'Tutup kas harian', 'review', 'land-back-review', { milestone: M2, born: 46, last: 35, w: 2 }),
  T('261211150001', 'Label rak otomatis', 'review', 'owner:raised-dod', { milestone: M2, light: true, born: 46, last: 150, w: 3 }),
  T('261208100001', 'Daftar barang dan harga', 'done', 'done', { milestone: M1, born: 150, last: 140 * 60, w: 0, dodReturns: 1, files: ['src/catalog/list.js', 'src/catalog/item.js', 'test/catalog.test.js'] }),
  T('261208110001', 'Keranjang belanja dasar', 'done', 'done', { milestone: M1, born: 148, last: 132 * 60, w: 1, rejects: 1 }),
  T('261209090001', 'Hitung kembalian', 'done', 'done', { milestone: M1, light: true, born: 125, last: 118 * 60, w: 2 }),
  T('261210090001', 'Struk tidak memuat nama toko', 'done', 'done', { milestone: M2, type: 'bug', born: 100, last: 76 * 60, w: 3, landBacks: 1 }),
  T('261210100001', 'Metode bayar tunai dan kartu', 'done', 'done', { milestone: M2, born: 98, last: 51 * 60, w: 4, rejects: 1, answered: 1, retire: 'worker' }),
  T('261210120001', 'Peringatan stok lewat SMS', 'cancel', 'cancel', { milestone: M2, born: 96, last: 60 * 60, w: 4 }),
];
// Versi pertama: all its tickets done, full tests green, the gate waits for the owner (23JXDZ).
const MS_QUIET = [{ id: 'MS-261205090001', title: 'Versi pertama', passed: false, at: 220, green: 158 }, { id: 'MS-261207090001', title: 'Versi kedua', passed: false, at: 152 }];
const QUIET = [
  T('261205100001', 'Catat pengeluaran harian', 'done', 'done', { milestone: MS_QUIET[0].id, born: 216, last: 200 * 60, w: 0 }),
  T('261205110001', 'Kategori pengeluaran', 'done', 'done', { milestone: MS_QUIET[0].id, born: 214, last: 190 * 60, w: 0, rejects: 1 }),
  T('261206090001', 'Ringkasan bulanan', 'done', 'done', { milestone: MS_QUIET[0].id, born: 190, last: 170 * 60, w: 1 }),
  T('261206100001', 'Ubah format tanggal', 'done', 'done', { milestone: MS_QUIET[0].id, light: true, born: 188, last: 160 * 60, w: 1 }),
  // §123: the last ticket of Versi kedua lands; its full tests run first.
  T('261207090001', 'Ekspor ke CSV', 'review', 'landing:fulltests', { milestone: MS_QUIET[1].id, born: 150, last: 3, w: 0 }),
  T('261207100001', 'Anggaran per kategori', 'backlog', 'backlog', { born: 140 }),
];

// Labels in the code (kind, id, where, body; TechDebt with debt and layer
// or milestone; Decision with origin, question and decision; answered: the
// owner's words recorded by agt answer).
const LABELS_SHOP = [
  { kind: 'TechDebt', debt: 'Planned', layer: 'persistence', at: 'src/store/memory.js:12', body: 'stok disimpan di memori sampai lapisan basis data ada' },
  { kind: 'TechDebt', debt: 'Shortcut', milestone: M2, at: 'src/cart/tax.js:40', body: 'PPN dihitung per transaksi, belum per item (261212120001)' },
  { kind: 'TechDebt', debt: 'Shortcut', milestone: M2, at: 'src/promo/weekend.js:30', body: 'Done when 2 belum terpenuhi: diskon tidak dibatasi jam (261211120001)' },
  { kind: 'TechDebt', debt: 'Shortcut', milestone: M1, at: 'src/catalog/list.js:88', body: 'daftar barang belum memakai paging (261208100001)' },
  { kind: 'TechDebt', debt: 'Shortcut', milestone: M1, at: 'src/change/calc.js:21', body: 'pembulatan kembalian disederhanakan (261209090001)', accepted: true },
  { kind: 'TechDebt', debt: 'Shortcut', milestone: M3, at: 'src/report/daily.js:5', body: 'grafik memakai data contoh' },
  { kind: 'Gap', id: 'R4TQ8N', at: 'src/returns/policy.js:14', body: 'retur tanpa struk: uang kembali atau tukar barang saja? (261212100001)', refs: ['src/returns/index.js:3'] },
  { kind: 'Gap', id: 'H2KD9P', at: 'src/receipt/header.js:9', body: 'struk perlu memuat NPWP toko? (261210090001)', answered: 'Ya, di baris kedua di bawah nama toko' },
  { kind: 'Gap', id: 'M8XW3C', at: 'src/cashier/void.js:22', body: 'kasir boleh membatalkan transaksi tanpa supervisor?' },
  { kind: 'Decision', id: 'M8XW3C', origin: 'Gap', at: 'src/cashier/void.js:23', body: 'kasir boleh membatalkan transaksi tanpa supervisor? => tidak; pembatalan butuh PIN supervisor' },
  { kind: 'Assumption', id: 'P5NV7E', at: 'src/pay/qris.js:31', body: 'kode QRIS kedaluwarsa setelah 5 menit (261212090001)', refs: ['test/qris.test.js:18', 'src/pay/index.js:7'] },
  { kind: 'Assumption', id: 'K3JH6W', at: 'src/cart/total.js:17', body: 'harga sudah termasuk PPN (261208110001)' },
  { kind: 'Decision', id: 'K3JH6W', origin: 'Assumption', at: 'src/cart/total.js:18', body: 'harga sudah termasuk PPN => benar, harga di rak termasuk PPN' },
  { kind: 'Recommendation', id: 'T9BZ4F', at: 'src/cart/session.js:4', body: 'simpan keranjang yang belum dibayar agar bisa dilanjutkan' },
  { kind: 'Recommendation', id: 'W6CQ2R', at: 'src/report/index.js:2', body: 'laporan laba kotor per kategori', answered: 'Nanti, di milestone Laporan' },
];
const LABELS_QUIET = [
  { kind: 'TechDebt', debt: 'Planned', layer: 'sync', at: 'src/store.js:3', body: 'data hanya di perangkat sampai sinkronisasi ada' },
  { kind: 'Assumption', id: 'Z2LM5T', at: 'src/format.js:8', body: 'tanggal ditulis DD-MM-YYYY (261206100001)' },
  { kind: 'Decision', id: 'Z2LM5T', origin: 'Assumption', at: 'src/format.js:9', body: 'tanggal ditulis DD-MM-YYYY => benar' },
];

const FIXTURE = {
  'demo-shop': { milestones: MS_SHOP, tickets: SHOP, labels: LABELS_SHOP, analysts: 2 },
  'demo-quiet': { milestones: MS_QUIET, tickets: QUIET, labels: LABELS_QUIET, analysts: 1 },
};
export const BOARD_NAMES = Object.keys(FIXTURE);

const QUESTION_TEXTS = [
  'Batasnya per pelanggan atau per toko?',
  'Kalau melewati batas, transaksi ditolak atau perlu persetujuan supervisor?',
  'Perlu dicatat di laporan harian juga?',
  'Berlaku juga untuk barang promo?',
];
const ANSWER_TEXTS = ['Per pelanggan', 'Ya, tampil di laporan harian'];
const FILE_POOL = ['src/cart/index.js', 'src/cart/tax.js', 'src/pay/index.js', 'src/receipt/print.js', 'src/catalog/item.js', 'src/cashier/shift.js', 'src/store/memory.js', 'test/cart.test.js', 'test/pay.test.js', 'test/receipt.test.js'];
const MODELS = ['claude-opus-5-5', 'claude-sonnet-5', 'claude-haiku-4-5'];

// ----- overrides (the page's demo settings) -----

// The settings travel with each request as ?demo=<base64url of JSON>:
// { v: 1, boards: { <name>: { preset, set: { <id>: { field: value } }, add: [{ id, title }], del: [<id>] } } }
export const encodeOverrides = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
export function decodeOverrides(s) {
  if (!s || s.length > 100000) return {};
  try {
    const o = JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
    return o && o.v === 1 && typeof o.boards === 'object' ? o : {};
  } catch {
    return {};
  }
}

const NEUTRAL = { todo: 'dod-stage', in_progress: 'working', review: 'reviewing' };
const PRESET_FN = {
  every: (s) => s,
  // Nothing at work, nothing waits for the owner; work in flight has landed.
  quiet: (s) => {
    const o = { ...s, agent: 'none', tests: false, questions: 0 };
    if (s.status === 'in_progress' || s.status === 'review') Object.assign(o, { status: 'done', situation: 'done' });
    if (s.status === 'todo' && !['ready', 'blocked', 'dod-stage', 'dod-proposed'].includes(s.situation)) o.situation = 'ready';
    return o;
  },
  // An agent at work on every open ticket that can have one, tests running in work and review.
  busy: (s, i) => {
    const o = { ...s, questions: 0 };
    if (s.status === 'todo') {
      if (/^(owner|stopped)/.test(s.situation)) o.situation = 'dod-stage';
      o.agent = o.situation === 'dod-proposed' ? 'reviewer' : o.situation === 'dod-stage' ? 'worker' : 'none';
    } else if (s.status === 'in_progress') Object.assign(o, { situation: /^owner/.test(s.situation) ? 'working' : s.situation, agent: s.situation === 'amended:dod-proposed' ? 'reviewer' : 'worker', tests: i % 2 === 0 });
    else if (s.status === 'review') {
      if (/^owner/.test(s.situation)) o.situation = 'reviewing';
      Object.assign(o, isPassed(o.situation) ? { agent: 'none' } : { agent: 'reviewer', tests: i % 2 === 1 });
    }
    return o;
  },
  // Every open ticket waits for the owner, in one way or another.
  owner: (s, i) => {
    const o = { ...s, agent: 'none', tests: false };
    const pick = (list) => list[i % list.length];
    if (s.status === 'todo') o.situation = pick(['owner:question', 'owner:dod']);
    if (s.status === 'in_progress') o.situation = pick(['owner:question', 'owner:stopped', 'owner:dod']);
    if (s.status === 'review') o.situation = s.light ? 'owner:raised-dod' : pick(['owner:rejections', 'owner:stopped', 'owner:question']);
    if (o.situation === 'owner:question') o.questions = Math.max(1, o.questions || 0);
    return o;
  },
};

const BASE = { type: 'task', milestone: null, light: false, agent: 'none', step: '', tests: false, questions: 0, blocked_by: [], born: 6, last: 30, w: 0, answered: 0, rejects: 0, landBacks: 0, dodReturns: 0 };

// The tickets of a board after its preset, the tickets added and removed,
// and the per-ticket changes; every value checked, a bad one left out.
export function specsOf(name, ov = {}) {
  const fx = FIXTURE[name];
  const o = ov.boards?.[name] || {};
  const presetFn = (Object.hasOwn(PRESET_FN, o.preset) && PRESET_FN[o.preset]) || PRESET_FN.every;
  let specs = fx.tickets.map((t) => ({ ...BASE, ...t, blocked_by: [...(t.blocked_by || [])] })).map(presetFn);
  for (const a of Array.isArray(o.add) ? o.add.slice(0, 50) : []) {
    if (!a || !/^\d{12}$/.test(a.id) || specs.some((s) => s.id === a.id)) continue;
    specs.push({ ...BASE, id: a.id, title: String(a.title || `Tiket demo ${a.id.slice(-4)}`).slice(0, 120), status: 'todo', situation: 'dod-stage', milestone: currentOf(fx.milestones, specs)?.id || null, born: 0.5, last: 2 });
  }
  const del = new Set(Array.isArray(o.del) ? o.del : []);
  specs = specs.filter((s) => !del.has(s.id));
  const ids = new Set(specs.map((s) => s.id));
  const set = o.set && typeof o.set === 'object' ? o.set : {};
  specs = specs.map((s) => {
    const p = set[s.id];
    if (!p || typeof p !== 'object') return s;
    const x = { ...s };
    if (STATUSES.includes(p.status)) x.status = p.status;
    if (typeof p.situation === 'string') x.situation = p.situation;
    if (['none', 'worker', 'reviewer'].includes(p.agent)) x.agent = p.agent;
    if (typeof p.step === 'string') x.step = p.step.slice(0, 200);
    if (typeof p.tests === 'boolean') x.tests = p.tests;
    if (Number.isInteger(p.questions) && p.questions >= 0 && p.questions <= 9) x.questions = p.questions;
    if (typeof p.light === 'boolean') x.light = p.light;
    if (p.milestone === null || fx.milestones.some((m) => m.id === p.milestone)) x.milestone = p.milestone;
    if (Array.isArray(p.blocked_by)) x.blocked_by = p.blocked_by.filter((id) => typeof id === 'string' && id !== s.id).slice(0, 10);
    if (typeof p.title === 'string' && p.title.trim()) x.title = p.title.trim().slice(0, 120);
    return x;
  });
  for (const s of specs) {
    if (!SITUATIONS[s.status].includes(s.situation)) s.situation = NEUTRAL[s.status] || SITUATIONS[s.status][0];
    s.blocked_by = s.blocked_by.filter((id) => ids.has(id));
  }
  return specs;
}

// ----- milestones -----
function currentOf(mss, specs) {
  return mss.find((m) => specs.some((s) => s.milestone === m.id && s.status !== 'cancel' && s.status !== 'done')) || null;
}
function milestonesOf(fx, specs) {
  const cur = currentOf(fx.milestones, specs);
  return fx.milestones.map((m) => {
    const own = specs.filter((s) => s.milestone === m.id && s.status !== 'cancel');
    return { id: m.id, title: m.title, passed: m.passed, reached: own.length > 0 && own.every((s) => s.status === 'done'), current: m.id === cur?.id };
  });
}

// ----- the derived state of a ticket (what core/state.mjs phase() says) -----
const blockersOf = (s, byId) => s.blocked_by.filter((id) => byId.has(id) && byId.get(id).status !== 'done');
function derive(s, byId) {
  const open = OPEN.includes(s.status);
  const sit = s.situation;
  const kind = sit.startsWith('owner:') ? sit.slice(6) : null;
  const questions = open ? Math.max(s.questions, kind === 'question' ? 1 : 0) : 0;
  const ownerWait = open ? kind || (questions ? 'question' : null) : null;
  const blockers = blockersOf(s, byId);
  let phase = s.status;
  if (s.status === 'todo') {
    if (sit === 'ready') phase = 'ready';
    else if (ownerWait) phase = `owner:${ownerWait}`;
    else if (sit.startsWith('stopped:')) phase = sit;
    else if (blockers.length) phase = 'blocked';
    else phase = sit === 'blocked' ? 'dod-stage' : sit;
  } else if (s.status === 'in_progress') phase = ownerWait ? `owner:${ownerWait}` : sit;
  else if (s.status === 'review') phase = isPassed(sit) ? sit : ownerWait ? `owner:${ownerWait}` : sit;
  const phaseText = phase === 'blocked' ? waitsFor(blockers) : phaseWords(phase);
  return { phase, phaseText, questions, ownerWait, blockers };
}
const hasDoD = (s) => ['in_progress', 'review', 'done'].includes(s.status) || (s.status === 'todo' && ['dod-proposed', 'ready', 'owner:dod'].includes(s.situation));

// ----- the ticket log, written to reach the ticket's state -----
function workerOf(s, pool) {
  return pool[(Number.isInteger(s.w) ? s.w : hash(s.id)) % pool.length];
}
const reviewerOf = (s) => agentId(`reviewer:${s.id}`);
const DONE_WHEN = ['Pelanggan melihat hasilnya di layar kasir', 'Tes otomatis membuktikan aturan utamanya', 'Struk mencetak angka yang sama dengan layar'];

function logOf(s, ctx) {
  const out = [];
  const pool = ctx.pool;
  const oldW = s.retire === 'worker' ? ctx.retiredWorker : null;
  const W = workerOf(s, pool);
  const R = reviewerOf(s);
  const oldR = s.retire === 'reviewer' ? agentId(`reviewer-old:${s.id}`) : null;
  const analyst = `analyst:${ctx.analyst}`;
  const wb = `worker:${W}`;
  const rb = `reviewer:${R}`;
  const files = s.files || [0, 1, 2].map((i) => FILE_POOL[(hash(s.id) + i * 3) % FILE_POOL.length]);
  const e = (event, data = {}, by = 'foreman') => out.push({ event, ...data, by });
  let wSent = 0;
  let rSent = 0;
  const sendW = () => {
    if (oldW && wSent === 0) e('agent', { role: 'worker', agent: oldW });
    else e('agent', { role: 'worker', agent: W, retired: oldW && wSent === 1 ? oldW : undefined });
    wSent++;
  };
  const sendR = () => {
    if (oldR && rSent === 0) e('agent', { role: 'reviewer', agent: oldR });
    else e('agent', { role: 'reviewer', agent: R, retired: oldR && rSent === 1 ? oldR : undefined });
    rSent++;
  };
  let commits = 0;
  let head = null;
  const slug = s.id.slice(-6);
  const part = (kind, exit, extra = {}) => ({ kind, command: kind === 'specific' || kind === 'own' ? `node --test test/t${slug}.test.js` : 'npm test', exit, seconds: kind === 'fast' ? Math.round(320 + (hash(`${s.id}:${extra.run}:${commits}`) % 160)) / 10 : 4.6, failed: exit && exit !== 124 ? [`${s.title.toLowerCase()} menolak masukan kosong`] : [], log: `.agent-tickets/runs/${s.id}-${extra.run || 'test'}-${kind}.log`, ...(exit === 124 ? { timedOut: true } : {}) });
  const testRun = (kind, by, exit = 0) => e('test', { kind, counts: kind !== 'test', exit, parts: kind === 'test' ? [part('own', exit)] : [part('specific', 0, { run: kind }), part('fast', exit, { run: kind })] }, by);
  const timeout = (by) => {
    testRun('test', by, 124);
    e('timeout', { minutes: 15, command: 'npm test', run: 'test' }, by);
  };
  const answered = () => {
    for (let n = 1; n <= s.answered; n++) {
      e('question', { n }, wb);
      e('answer', { n, words: ANSWER_TEXTS[(n - 1) % ANSWER_TEXTS.length] });
    }
  };
  const propose = (data = {}) => e('propose', data, wb);
  const dod = () => {
    sendW();
    answered();
    for (let i = 0; i < s.dodReturns; i++) {
      propose();
      sendR();
      e('dod-verdict', { result: 'return', notes: ['Done when 2 belum bisa diperiksa: sebutkan tes yang membuktikannya'] }, rb);
      sendW();
    }
    if (s.light) {
      propose({ light: true });
      e('seal', { print: sha(`seal:${s.id}`), via: 'worker' }, wb);
    } else {
      propose();
      sendR();
      e('dod-verdict', { result: 'agree', notes: ['Setiap bagian Request punya baris yang bisa diperiksa'] }, rb);
      e('seal', { print: sha(`seal:${s.id}`), via: 'reviewer' }, rb);
    }
  };
  const start = () => {
    e('start', { branch: `agt/${s.id}`, base: sha(`base:${s.id}`).slice(0, 7) });
    sendW();
  };
  const submit = () => {
    testRun('submit', wb);
    head = sha(`${s.id}:${++commits}`);
    e('submit', { commit: head, files: files.length, ...(s.light ? { passed: true } : {}) }, wb);
  };
  let round = 0;
  const verdict = (pass, grounds = ['done-when:2']) => {
    round++;
    e('verdict', pass ? { result: 'pass', round, commit: head, notes: ['Setiap baris Done when dibuktikan dengan menjalankan tesnya'] } : { result: 'reject', round, commit: head, grounds, notes: [grounds.includes('dod') ? 'DoD ini tidak memeriksa batas jumlah berkas' : 'Done when 2: tes untuk masukan kosong tidak ada'] }, rb);
  };
  const landBack = (kind) => {
    if (kind === 'red') testRun('land', 'foreman', 1);
    e('land-back', { kind, why: kind === 'red' ? 'tests red on the merged content' : 'merge conflict with main in src/cart/index.js', since: head });
    sendW();
  };
  const raise = () => {
    testRun('land', 'foreman');
    e('raise', { why: 'touches more than light_max_files files', files: 9 });
  };
  const amend = () => e('amend', { words: 'Tambahkan juga satuan lusin', from: s.status === 'review' ? 'review' : 'in_progress' });

  e('created', { status: s.status === 'backlog' ? 'backlog' : 'todo', milestone: s.milestone || undefined }, analyst);
  if (s.status !== 'backlog') e('moved', { from: null, to: 'todo' }, analyst);
  const sit = s.situation;
  if (s.status === 'cancel') {
    sendW();
    e('cancelled', { words: 'Tidak jadi; pelanggan memakai aplikasi pesan saja', from: 'todo' });
  } else if (s.status === 'todo') {
    if (sit === 'dod-stage' || sit === 'owner:question') sendW();
    else if (sit === 'dod-proposed') {
      sendW();
      propose();
    } else if (sit === 'ready') dod();
    else if (sit === 'owner:dod') {
      sendW();
      for (let i = 0; i < 2; i++) {
        propose();
        sendR();
        e('dod-verdict', { result: 'return', notes: ['Out of scope belum menyebut pembulatan untuk diskon'] }, rb);
        if (!i) sendW();
      }
    } else if (sit.startsWith('stopped:')) {
      sendW();
      e('stop', sit === 'stopped:prerequisite' ? { kind: 'prerequisite', why: 'API gudang belum ada; perlu tiket untuk endpoint stok dulu' } : { kind: 'split', why: 'Terlalu besar: laporan, ekspor, dan grafik sebaiknya tiga tiket' }, wb);
    }
  } else if (s.status === 'in_progress') {
    dod();
    start();
    if (sit === 'rejected:1') {
      submit();
      sendR();
      verdict(false);
      sendW();
    } else if (sit === 'land-back') {
      submit();
      sendR();
      verdict(true);
      landBack('red');
    } else if (sit === 'amended') amend();
    else if (sit === 'amended:dod-proposed') {
      amend();
      sendW();
      propose({ amended: true });
    } else if (sit === 'owner:stopped') {
      timeout(wb);
      timeout(wb);
    } else if (sit === 'owner:dod') {
      amend();
      for (let i = 0; i < 2; i++) {
        sendW();
        propose({ amended: true });
        sendR();
        e('dod-verdict', { result: 'return', notes: ['Done when baru belum memeriksa satuan lusin'] }, rb);
      }
    }
  } else if (s.status === 'review') {
    dod();
    start();
    submit();
    if (sit === 'reviewing' || sit === 'owner:question') sendR();
    else if (sit === 'raised' || sit === 'owner:raised-dod') {
      raise();
      sendR();
      if (sit === 'owner:raised-dod') verdict(false, ['dod']);
    } else if (sit === 'land-back-review') {
      sendR();
      verdict(true);
      landBack('conflict');
      submit();
      sendR();
    } else if (sit === 'owner:rejections' || sit === 'passed:accepted') {
      sendR();
      verdict(false, ['done-when:1']);
      sendW();
      submit();
      sendR();
      verdict(false, ['done-when:2']);
      if (sit === 'passed:accepted') e('owner', { choice: 'accept', words: 'Terima dulu; batas jam menyusul', unmet: [2], commit: head });
    } else if (sit === 'owner:stopped') {
      sendR();
      timeout(rb);
      timeout(rb);
    } else if (sit === 'passed' || sit === 'landing:fulltests') {
      sendR();
      verdict(true);
    }
  } else if (s.status === 'done') {
    dod();
    start();
    if (!s.light) {
      for (let i = 0; i < s.rejects; i++) {
        submit();
        sendR();
        verdict(false);
        sendW();
      }
      for (let i = 0; i < s.landBacks; i++) {
        submit();
        sendR();
        verdict(true);
        landBack('red');
      }
    }
    submit();
    if (!s.light) {
      sendR();
      verdict(true);
    }
    testRun('land', 'foreman');
    e('land', { files });
  }
  // The open questions (an owner's question in work names its Gap).
  if (OPEN.includes(s.status)) {
    const q = derive(s, new Map()).questions;
    for (let i = 1; i <= q; i++) e('question', { n: s.answered + i, gap: s.gap && i === 1 ? s.gap : undefined }, s.status === 'review' ? rb : wb);
  }
  // The agent at work: the last line gives it the job (agt next's WAIT);
  // with none at work, a dispatch at the end is left out.
  if (OPEN.includes(s.status) && s.agent !== 'none') {
    const id = s.agent === 'worker' ? W : R;
    const last = out.at(-1);
    if (!(last.event === 'agent' && last.agent === id)) e('agent', { role: s.agent, agent: id });
  } else while (out.at(-1)?.event === 'agent') out.pop();
  // Times: spread from the ticket's birth to its last line.
  const born = ctx.T0 - s.born * H;
  const end = Math.max(born + MIN, ctx.T0 - s.last * MIN);
  out.forEach((x, i) => {
    const at = out.length > 1 ? Math.round(born + ((end - born) * i) / (out.length - 1)) : end;
    x.t = stampOf(new Date(Math.floor(at / 1000) * 1000));
  });
  return { log: out, files, worker: wSent ? W : null, reviewer: rSent ? R : null };
}

// ----- one board, computed whole -----
function boardOf(name, ov, T0) {
  const fx = FIXTURE[name];
  const specs = specsOf(name, ov);
  const byId = new Map(specs.map((s) => [s.id, s]));
  const pool = [0, 1, 2, 3, 4].map((i) => agentId(`${name}:worker:${i}`));
  const analysts = Array.from({ length: fx.analysts }, (_, i) => agentId(`${name}:analyst:${i}`));
  const ctx = { T0, pool, analyst: analysts.at(-1), retiredWorker: agentId(`${name}:worker:retired`) };
  const milestones = milestonesOf(fx, specs);
  const msById = new Map(milestones.map((m) => [m.id, m]));
  const tickets = specs.map((s) => {
    const d = derive(s, byId);
    const built = logOf(s, ctx);
    return { s, d, ...built };
  });
  const tById = new Map(tickets.map((x) => [x.s.id, x]));
  // The board log: analysts, milestones, the gate passed, full tests.
  const bl = [];
  const at = (h) => stampOf(new Date(Math.floor((T0 - h * H) / 1000) * 1000));
  analysts.forEach((a, i) => bl.push({ t: at(170 - i * 80), event: 'agent', role: 'analyst', agent: a, by: 'foreman' }));
  for (const m of fx.milestones) bl.push({ t: at(m.at), event: 'milestone', id: m.id, title: m.title, by: `analyst:${analysts[0]}` });
  const acceptedDebts = fx.labels.filter((l) => l.accepted);
  for (const m of fx.milestones.filter((x) => x.passed)) {
    bl.push({ t: at(m.at - 32), event: 'fulltest', milestone: m.id, commit: sha(`ft:${m.id}`).slice(0, 12), exit: 0, seconds: 212.4, log: `.agent-tickets/runs/fulltest-${m.id}.log`, by: 'foreman' });
    bl.push({ t: at(m.at - 33), event: 'gate-passed', id: m.id, words: 'Lanjut, fondasinya sudah cukup', accepted: acceptedDebts.filter((l) => l.milestone === m.id).map((l) => `${l.at} TechDebt Shortcut ${l.milestone}: ${l.body}`), by: 'foreman' });
  }
  for (const m of fx.milestones.filter((x) => !x.passed && x.green)) bl.push({ t: at(m.green), event: 'fulltest', milestone: m.id, commit: sha(`ft:${m.id}`).slice(0, 12), exit: 0, seconds: 64.2, log: `.agent-tickets/runs/fulltest-${m.id}.log`, by: 'foreman' });
  if (name === 'demo-shop') bl.push({ t: at(40), event: 'fulltest', milestone: M2, commit: sha('ft:fail').slice(0, 12), exit: 1, seconds: 198.7, log: '.agent-tickets/runs/fulltest-fail.log', by: 'foreman' });
  bl.sort((a, b) => a.t.localeCompare(b.t));
  return { name, fx, specs, byId, tickets, tById, milestones, msById, boardLog: bl, analysts, T0 };
}

// ----- the answers -----
const workingOf = (x) => {
  if (!OPEN.includes(x.s.status) || x.s.agent === 'none') return null;
  const e = x.log.at(-1);
  return { role: x.s.agent, agent: e.agent, since: ms(e.t), session: 'demo-session' };
};
function cardOf(b, x) {
  const { s, d } = x;
  const passed = s.status === 'review' && isPassed(s.situation);
  const met = s.status === 'done' || passed;
  const lines = hasDoD(s) ? DONE_WHEN.length : 0;
  const unmet = s.situation === 'passed:accepted' ? [2] : [];
  const land = x.log.filter((e) => e.event === 'land').at(-1);
  return {
    id: s.id, status: s.status, type: s.type, title: s.title, milestone: s.milestone, light: s.light,
    blockedBy: s.blocked_by, created: x.log[0].t.slice(0, 10), phase: d.phase, phaseText: d.phaseText, phaseTip: d.phase.startsWith('rejected:') ? rejectTip(x.log) : null,
    checks: Array.from({ length: lines }, (_, i) => met && !unmet.includes(i + 1)), met,
    questions: d.questions, ownerWait: d.ownerWait, paused: false, working: workingOf(x),
    lamp: s.status !== 'review' ? null : passed ? 'land' : d.ownerWait ? 'owner' : 'review',
    landed: land ? ms(land.t) : null, last: ms(x.log.at(-1).t),
  };
}
// The order of agt next: tickets that block more open tickets first, then milestone, then id.
function ranks(b) {
  const open = b.specs.filter((s) => OPEN.includes(s.status));
  const blocking = new Map(open.map((s) => [s.id, open.filter((o) => o.blocked_by.includes(s.id)).length]));
  const sorted = [...open].sort((a, c) => blocking.get(c.id) - blocking.get(a.id) || String(a.milestone).localeCompare(String(c.milestone)) || a.id.localeCompare(c.id));
  return new Map(sorted.map((s, i) => [s.id, i]));
}

const STEP_LINES = {
  worker: ['Read src/cart/index.js', 'Edit src/pay/qris.js', 'Grep "applyDiscount"', 'node --test test/pay.test.js', 'agt test {id}', 'Write test/qris.test.js'],
  reviewer: ['git diff main...agt/{id}', 'Read test/pay.test.js', 'agt test {id} --fast', 'Grep "TODO"', 'Read src/receipt/print.js'],
};
// What an agent at work is doing now; it changes every few seconds unless
// the owner typed a step in the demo settings.
function stepsOf(b, now) {
  const steps = {};
  const tick = Math.floor(now / 6000);
  for (const x of b.tickets) {
    const w = workingOf(x);
    if (!w) continue;
    const lines = STEP_LINES[w.role];
    const step = x.s.step || lines[(tick + hash(x.s.id)) % lines.length].replace('{id}', x.s.id);
    steps[x.s.id] = { step, tool: /^(Read|Edit|Grep|Write)/.test(step) ? step.split(' ')[0] : 'Bash', at: now - 2000 };
  }
  return steps;
}
function runningOf(b) {
  const landing = b.tickets.filter((x) => x.s.status === 'review' && x.s.situation === 'landing:fulltests')
    .map((x) => ({ name: `land-${x.s.id}-fulltest`, milestone: x.s.milestone, kind: 'fulltest', landing: x.s.id, command: 'npm run test:all', pid: 0, by: 'foreman', started: b.T0 - 2 * MIN, log: `.agent-tickets/runs/land-${x.s.id}-fulltest.log` }));
  return [...landing, ...b.tickets.filter((x) => x.s.tests && OPEN.includes(x.s.status)).map((x, i) => {
    const kind = x.s.status === 'review' ? 'test' : x.s.agent === 'worker' ? 'test' : 'submit';
    const by = x.s.status === 'review' ? `reviewer:${x.reviewer || reviewerOf(x.s)}` : x.worker ? `worker:${x.worker}` : 'foreman';
    return { name: `${x.s.id}-${kind}-fast`, ticket: x.s.id, kind, part: 'fast', command: 'npm test', pid: 0, by, started: b.T0 - (2 + i) * MIN, log: `.agent-tickets/runs/${x.s.id}-${kind}-fast.log` };
  })];
}

// demo-shop has one foreman over its soft limit; the other boards have two at once.
function foremenOf(b, now) {
  const settings = { foreman_context_soft: 150000, foreman_context_hard: 250000, context_window: 1000000 };
  const one = (i, tokens, ago, dispatches) => foremanRow({ session: hex(`foreman:${b.name}:${i}`, 32), tokens, model: MODELS[0], at: now - ago, dispatches }, settings);
  return b.name === 'demo-shop' ? [one(0, 163000, 20000, 41)] : [one(0, 82000, 45000, 12), one(1, 254000, 600000, 57)];
}
export function boardAnswer(b, now) {
  const rank = ranks(b);
  return {
    name: b.name, path: b.name, now, demo: true, paused: null,
    milestones: b.milestones,
    tickets: b.tickets.map((x) => ({ ...cardOf(b, x), rank: rank.has(x.s.id) ? rank.get(x.s.id) : null })),
    steps: stepsOf(b, now), running: runningOf(b), foremen: foremenOf(b, now),
  };
}

// The labels of the code, with their status as the label tabs derive it.
function labelRows(b) {
  const decided = new Set(b.fx.labels.filter((l) => l.kind === 'Decision').map((l) => l.id));
  const cur = b.milestones.find((m) => m.current);
  return b.fx.labels.map((l) => {
    const [file, line] = [l.at.slice(0, l.at.lastIndexOf(':')), Number(l.at.slice(l.at.lastIndexOf(':') + 1))];
    const row = { kind: l.kind, id: l.id || null, at: l.at, file, line, text: l.body, refs: l.refs || [], tickets: [...new Set(l.body.match(/(?<!MS-)\b\d{12}\b/g) || [])] };
    if (l.kind === 'TechDebt') {
      Object.assign(row, { debt: l.debt, layer: l.layer || null, milestone: l.milestone || null });
      if (l.debt === 'Shortcut') {
        const m = b.msById.get(l.milestone);
        row.milestoneTitle = m?.title || '';
        row.status = m && (m.passed || m.reached) ? (l.accepted ? 'accepted' : 'overdue') : l.milestone === cur?.id ? 'due' : 'later';
      } else row.status = 'planned';
    } else if (l.kind === 'Decision') {
      const i = l.body.indexOf(' => ');
      Object.assign(row, { origin: l.origin, question: l.body.slice(0, i), decision: l.body.slice(i + 4), status: 'decided' });
    } else {
      row.status = decided.has(l.id) ? 'decided' : l.answered ? 'answered' : 'queue';
      if (l.answered) row.words = l.answered;
    }
    return row;
  });
}
const labelText = (l) => (l.kind === 'Decision' ? `Decision ${l.id} (${l.origin}): ${l.body}` : `${l.kind} ${l.id}: ${l.body}`);

// The list agt questions shows (ownerItems), each row named by its id
// (copyId, §121): what was answered first (it was asked earlier), then
// what is open. A Gap asked in a ticket
// and its open label are one item (DPT39Y). Each row carries its columns:
// name, where, item (tabs.mjs questionRows).
function questionItems(b) {
  const open = [];
  const answered = [];
  const decided = new Set(b.fx.labels.filter((l) => l.kind === 'Decision').map((l) => l.id));
  const openLabel = new Map(b.fx.labels.filter((l) => ['Gap', 'Assumption', 'Recommendation'].includes(l.kind) && !decided.has(l.id) && !l.answered).map((l) => [l.id, l]));
  const merged = new Set();
  for (const x of b.tickets) {
    const { s, d } = x;
    const stage = s.status === 'todo' ? 'DoD stage' : s.status === 'review' ? 'review' : 'work stage';
    for (let i = 1; i <= s.answered; i++) {
      const q = QUESTION_TEXTS[(i - 1) % QUESTION_TEXTS.length];
      answered.push({ ref: `Q:${s.id}:${i}`, kind: 'question', ticket: s.id, title: s.title, label: null, text: `${s.id} Q${i} ${q}`, status: 'answered', answer: ANSWER_TEXTS[(i - 1) % ANSWER_TEXTS.length], q: i, gap: null, name: `${s.id} Q${i}`, where: null, item: q });
    }
    for (const e of x.log.filter((y) => y.event === 'owner')) {
      const item = `owner chose ${e.choice}${(e.unmet || []).length ? ` (unmet Done when ${e.unmet.join(',')})` : ''}`;
      answered.push({ ref: `O:${s.id}:${e.choice}`, kind: 'choice', ticket: s.id, title: s.title, label: null, at: ms(e.t), text: `${s.id} ${item}`, status: 'answered', answer: `"${e.words}"`, name: s.id, where: null, item });
    }
    if (!OPEN.includes(s.status) && s.status !== 'backlog') continue;
    for (let i = 1; i <= d.questions; i++) {
      const n = s.answered + i;
      const gap = s.gap && i === 1 ? s.gap : null;
      const ask = QUESTION_TEXTS[(n - 1) % QUESTION_TEXTS.length] + (gap ? ` (Gap ${gap})` : '');
      const head = `${s.id} Q${n} [${s.status === 'todo' ? 'DoD stage' : 'work stage'}] ${ask}`;
      const l = gap && openLabel.get(gap);
      if (l) merged.add(gap);
      open.push({ ref: `Q:${s.id}:${n}`, kind: 'question', group: 'holds', ticket: s.id, title: s.title, label: null, text: l ? `${head}; the Gap label stands at ${l.at}` : head, status: 'open', q: n, gap: l ? gap : null, name: `${s.id} Q${n}`, where: l ? l.at : null, item: ask });
    }
    const w = d.ownerWait;
    const why = w === 'stopped' ? 'its tests reached the time limit twice' : '';
    const choice = (text) => open.push({ ref: `O:${s.id}:${w}`, kind: 'choice', group: 'holds', ticket: s.id, title: s.title, label: null, text, status: 'open', on: w, name: s.id, where: null, item: choiceWords(w, { id: s.id, title: s.title, stage, why }), cmd: text.slice(s.id.length + 1) });
    if (w === 'dod') choice(`${s.id} DoD not agreed after two round trips (DOD-32): agt owner ${s.id} agree|retry --words "..." (or agt amend)`);
    if (w === 'rejections') choice(`${s.id} rejected twice (REV-4): agt owner ${s.id} retry-same|retry-new|accept --words "..."`);
    if (w === 'stopped') choice(`${s.id} stopped [${stage}]: its tests reached the time limit twice: agt owner ${s.id} retry-same|retry-new --words "..." (or agt amend)`);
    if (w === 'raised-dod') choice(`${s.id} the reviewer of this raised light ticket finds its DoD wrong: agt owner ${s.id} keep --words "..." or agt amend`);
  }
  for (const l of b.fx.labels.filter((x) => ['Gap', 'Assumption', 'Recommendation'].includes(x.kind))) {
    if (merged.has(l.id)) continue;
    const row = { ref: `L:${l.id}`, kind: 'label', ticket: null, label: l.id, text: `${l.kind} ${l.id} ${l.at} ${labelText(l)}`, name: `${l.kind} ${l.id}`, where: l.at, item: l.body };
    if (decided.has(l.id)) answered.push({ ...row, at: null, status: 'decided', answer: '"see the Decision"' });
    else if (l.answered) answered.push({ ...row, at: null, status: 'answered', answer: `"${l.answered}"` });
    else open.push({ ...row, group: 'review', status: 'open' });
  }
  // 23JXDZ: a milestone reached whose gate waits for the owner; a gate passed is answered.
  for (const m of b.milestones) {
    const name = `${m.title} (${m.id})`;
    const e = b.boardLog.find((x) => x.event === 'gate-passed' && x.id === m.id);
    if (e) answered.push({ ref: `G:${m.id}`, kind: 'gate', ticket: null, title: m.title, label: null, milestone: m.id, at: ms(e.t), text: `${name}: gate passed`, status: 'answered', answer: e.words ? `"${e.words}"` : '', name, where: null, item: 'gate passed' });
    if (!m.reached || m.passed) continue;
    const full = b.boardLog.filter((x) => x.event === 'fulltest' && x.milestone === m.id).at(-1);
    const cond = { tests: !full ? 'not run since the last landing' : full.exit === 0 ? 'green' : 'red', debts: b.fx.labels.filter((l) => l.kind === 'TechDebt' && l.milestone === m.id && !l.accepted).length, manual: 0 };
    const words = gateWords(m, cond);
    open.push({ ref: `G:${m.id}`, kind: 'gate', group: 'review', ticket: null, title: m.title, label: null, milestone: m.id, text: `${words} ${gateCmd(m.id, cond)}`, status: 'open', name, where: null, item: words, cmd: gateCmd(m.id, cond) });
  }
  for (const r of [...answered, ...open]) r.copyId = qCopyId(r);
  return { open, answered };
}
function questionRows(b) {
  const { open, answered } = questionItems(b);
  return [...open, ...answered.reverse()];
}

function projectCard(b) {
  return {
    name: b.name, path: b.name,
    counts: Object.fromEntries(STATUSES.map((st) => [st, b.specs.filter((s) => s.status === st).length])),
    atWork: b.tickets.filter((x) => workingOf(x)).length,
    needYou: questionItems(b).open.filter((r) => r.group === 'holds').length,
    toReview: questionItems(b).open.filter((r) => r.group === 'review').length,
  };
}

// The Tickets tab (snapshot.mjs ticketRows), from the demo logs.
function ticketsRows(b) {
  const rank = ranks(b);
  const cur = b.milestones.find((m) => m.current)?.id;
  return ticketOrder(b.tickets.map((x) => ticketRow({ ...cardOf(b, x), rank: rank.has(x.s.id) ? rank.get(x.s.id) : null }, ticketStats(x.log))), cur);
}

function finishedRuns(b) {
  const rows = [];
  for (const e of b.boardLog.filter((x) => x.event === 'fulltest')) rows.push({ at: ms(e.t), ticket: null, milestone: e.milestone, kind: 'fulltest', by: e.by, result: e.exit === 0 ? 'pass' : 'fail', seconds: e.seconds, failed: [], log: e.log, run: runName(e.log), commands: [], commit: e.commit });
  for (const x of b.tickets) {
    for (const e of x.log.filter((y) => y.event === 'test')) {
      const bad = e.parts.find((p) => p.exit !== 0);
      rows.push({
        at: ms(e.t), ticket: x.s.id, milestone: null, kind: e.kind, by: e.by, counts: !!e.counts,
        result: e.parts.some((p) => p.timedOut) ? 'timeout' : e.exit === 0 ? 'pass' : 'fail',
        seconds: Math.round(e.parts.reduce((n, p) => n + p.seconds, 0) * 10) / 10,
        failed: e.parts.flatMap((p) => p.failed), log: (bad || e.parts.at(-1)).log, run: runName((bad || e.parts.at(-1)).log),
        commands: e.parts.map((p) => ({ part: p.kind, command: p.command, exit: p.exit, seconds: p.seconds, run: runName(p.log) })),
      });
    }
  }
  return rows.sort((a, c) => c.at - a.at).slice(0, 50);
}

// ----- the test drawer -----
// Assumption FN7EJ3: a demo run going now writes a TAP log of twelve tests,
// one line about every 0.7 s from its start (the eleventh test fails), then
// starts again a few seconds after its last line, so its drawer always
// shows a log growing; a finished run shows a short log made from its row
// (its failing tests with an error line); an older finished run whose log
// name a later run (finished, or going now) used shows as overwritten.
const DEMO_TESTS = ['adds an item to the cart', 'removes an item', 'sums the total', 'applies a discount code', 'refuses an expired code', 'rounds to whole rupiah', 'keeps the cart after reload', 'empties the cart', 'counts the tax', 'formats the receipt', 'pays with QRIS', 'shows the order number'];
const tapTest = (i, name, ok, error) => [`# Subtest: ${name}`, `${ok ? 'ok' : 'not ok'} ${i} - ${name}`, '  ---', `  duration_ms: ${(12.5 + ((i * 37) % 90)).toFixed(3)}`, "  type: 'test'", ...(ok ? [] : [`  error: '${error}'`, "  code: 'ERR_ASSERTION'"]), '  ...'];
const tapEnd = (pass, fail) => [`1..${pass + fail}`, `# tests ${pass + fail}`, '# suites 0', `# pass ${pass}`, `# fail ${fail}`, '# cancelled 0', '# skipped 0', '# todo 0', `# duration_ms ${(pass + fail) * 61.7}`];
const LIVE_SCRIPT = ['TAP version 13', ...DEMO_TESTS.flatMap((n, i) => tapTest(i + 1, n, i !== 10, 'expected status 200, got 502'))];
function demoLogText(found, b, now) {
  if (found.state === 'running') {
    const tick = Math.floor((now - found.live.started) / 700) % (LIVE_SCRIPT.length + 8);
    return LIVE_SCRIPT.slice(0, Math.min(tick + 1, LIVE_SCRIPT.length)).join('\n') + '\n';
  }
  const r = found.row;
  if (r.result === 'timeout') return ['TAP version 13', ...DEMO_TESTS.slice(0, 3).flatMap((n, i) => tapTest(i + 1, n, true))].join('\n') + '\n';
  const fails = r.result === 'fail' ? (r.failed.length ? r.failed : ['the full suite ends green']) : [];
  const pass = DEMO_TESTS.slice(0, r.kind === 'fulltest' ? 8 : 4);
  return ['TAP version 13', ...pass.flatMap((n, i) => tapTest(i + 1, n, true)), ...fails.flatMap((n, i) => tapTest(pass.length + i + 1, n, false, 'expected true, got false')), ...tapEnd(pass.length, fails.length)].join('\n') + '\n';
}
function demoRun(b, q, now) {
  const running = runningOf(b);
  const finished = finishedRuns(b);
  const found = resolveRun(running, finished, q);
  if (!found || found.state === 'ended') return null;
  const head = runHead(found, q, now);
  const out = { ...head, log: `.agent-tickets/runs/${q.name}.log`, missing: false, overwritten: false, size: 0, offset: 0, text: '', truncated: false, reset: false, counts: null };
  if (found.state === 'finished' && (running.some((x) => x.name === q.name) || finished.some((x) => x.at > head.at && [x.run, ...x.commands.map((c) => c.run)].includes(q.name)))) return { ...out, overwritten: true };
  const buf = Buffer.from(demoLogText(found, b, now));
  const whole = found.state !== 'running';
  const sl = sliceLog((a, z) => buf.subarray(a, z), buf.length, q.from, whole);
  const done = buf.subarray(0, whole ? buf.length : sl.offset).toString('utf8').split('\n');
  if (done.at(-1) === '') done.pop();
  return { ...out, ...sl, counts: { ...countsOf(countLines(newCount(), done)), partial: false } };
}

// ----- agents -----
function collect(b) {
  const byId = new Map();
  const retired = new Set();
  const note = (e, ticket) => {
    if (e.retired) retired.add(e.retired);
    const a = byId.get(e.agent) || { agent: e.agent, role: e.role, tickets: [], first: ms(e.t), last: 0, dispatches: 0, events: [] };
    a.dispatches++;
    a.events.push({ at: ms(e.t), ticket });
    if (ms(e.t) >= a.last) Object.assign(a, { last: ms(e.t), ticket: ticket || a.ticket || null });
    if (ticket && !a.tickets.includes(ticket)) a.tickets.push(ticket);
    byId.set(e.agent, a);
  };
  for (const e of b.boardLog.filter((x) => x.event === 'agent')) note(e, null);
  for (const x of b.tickets) for (const e of x.log.filter((y) => y.event === 'agent')) note(e, x.s.id);
  for (const a of byId.values()) {
    a.events.sort((p, q) => p.at - q.at);
    const firstAt = (id) => Math.min(...a.events.filter((e) => e.ticket === id).map((e) => e.at));
    a.tickets.sort((p, q) => firstAt(p) - firstAt(q) || p.localeCompare(q));
    a.firstAt = Object.fromEntries(a.tickets.map((id) => [id, firstAt(id)]));
  }
  return { byId, retired };
}
function agentRows(b, now) {
  const { byId, retired } = collect(b);
  const working = new Map(b.tickets.map((x) => [workingOf(x)?.agent, x]).filter(([a]) => a));
  const steps = stepsOf(b, now);
  const titleOf = (id) => b.tById.get(id)?.s.title || null;
  const statusOf = (id) => b.tById.get(id)?.s.status || null;
  const analysts = [...byId.values()].filter((a) => a.role === 'analyst').sort((p, q) => q.last - p.last);
  // One idle worker of the pool is over the context limit (it is to be retired).
  const over = agentId(`${b.name}:worker:4`);
  return [...byId.values()].map((a) => {
    const w = working.get(a.agent);
    const closed = a.tickets.length && a.tickets.every((id) => CLOSED.includes(statusOf(id)));
    const st = w ? 'working' : retired.has(a.agent) || (a.role === 'reviewer' && closed) || (a.role === 'analyst' && analysts[0] !== a) ? 'retired' : 'idle';
    const ticket = w ? w.s.id : a.ticket;
    // tokens first: the worker maximum is 150k tokens of a 1M window (§125); the pool's one over it is 180k
    const tokens = a.agent === over && st !== 'working' ? 180000 : 20000 + (hash(a.agent) % 1000) * 100;
    const pct = tokens / 10000;
    const max = 150000;
    const idle = st === 'working' ? 0 : 5 + (hash(a.agent) % 60);
    const cold = idle > 55;
    const modelId = MODELS[a.role === 'analyst' ? 0 : hash(a.agent) % MODELS.length];
    const lastStep = STEP_LINES[a.role === 'reviewer' ? 'reviewer' : 'worker'][hash(a.agent) % 5].replace('{id}', ticket || '');
    return {
      agent: a.agent, role: a.role, ticket, ticketTitle: titleOf(ticket),
      tickets: a.tickets, served: a.tickets.map((id) => ({ id, title: titleOf(id), status: statusOf(id), first: a.firstAt[id] })),
      status: st, since: w ? workingOf(w).since : a.last, first: a.first, dispatches: a.dispatches,
      step: w ? steps[w.s.id] : st === 'retired' ? null : { step: lastStep, tool: 'Bash', at: a.last },
      context: st === 'retired' ? null : { pct, tokens, window: 1000000, max, limit: max / 10000, idle, cold, over: tokens > max, retire: tokens > max || (cold && tokens > 60000) },
      session: 'demo-session', model: modelName(modelId), modelId,
    };
  }).sort((p, q) => ({ working: 0, idle: 1, retired: 2 }[p.status] - { working: 0, idle: 1, retired: 2 }[q.status]) || q.since - p.since);
}
const AGT_OF = { propose: (id) => `agt propose ${id} --done-when "- [ ] ..." --out-of-scope "..."`, submit: (id) => `agt submit ${id}`, verdict: (id, e) => `agt verdict ${id} ${e.result} --note "..."`, 'dod-verdict': (id, e) => `agt dod-verdict ${id} ${e.result} --note "..."`, test: (id) => `agt test ${id}`, question: (id) => `agt question new "..." --ticket ${id}`, stop: (id, e) => `agt stop ${id} ${e.kind} --why "..."` };
function agentDetail(b, now, id) {
  const row = agentRows(b, now).find((a) => a.agent === id);
  if (!row) return null;
  const a = collect(b).byId.get(id);
  const agt = [];
  const latest = [];
  const per = {};
  const byMe = (e) => e.by === `${a.role}:${id}`;
  for (const tid of a.tickets) {
    const x = b.tById.get(tid);
    for (const e of x.log) {
      const at = ms(e.t);
      if (e.event === 'agent' && e.agent === id) {
        agt.push({ at: at + 5000, command: `agt brief ${tid} --role ${a.role}`, full: null, ticket: tid });
        for (const [k, tool, text] of [[20, 'Read', x.files[0]], [60, 'Grep', '"export function"'], [110, 'Edit', x.files[1] || x.files[0]]]) latest.push({ at: at + k * 1000, tool, text, full: null, ticket: tid });
        per[tid] = (per[tid] || 0) + 3;
      } else if (byMe(e) && AGT_OF[e.event] && !(e.event === 'test' && e.kind !== 'test')) {
        agt.push({ at, command: AGT_OF[e.event](tid, e), full: null, ticket: tid });
        latest.push({ at, tool: 'Bash', text: AGT_OF[e.event](tid, e), full: null, ticket: tid });
        per[tid] = (per[tid] || 0) + 1;
      }
    }
  }
  agt.sort((p, q) => p.at - q.at);
  latest.sort((p, q) => p.at - q.at);
  const files = new Map();
  for (const tid of a.tickets) {
    const x = b.tById.get(tid);
    if (!['done', 'in_progress', 'review'].includes(x.s.status)) continue;
    for (const f of x.files) {
      const r = files.get(f) || { path: f, tickets: [], landed: [] };
      r.tickets.push(tid);
      if (x.s.status === 'done') r.landed.push(tid);
      files.set(f, r);
    }
  }
  return {
    ...row, transcript: { file: `(demo: no transcript on disk)/agent-${id}.jsonl`, size: 40000 + (hash(id) % 900000), truncated: false, cap: 262144 },
    calls: latest.length, firstAt: latest[0]?.at || null, lastAt: latest.at(-1)?.at || null,
    files: [...files.values()].sort((p, q) => p.path.localeCompare(q.path)),
    agt: agt.slice(-100).reverse(), agtTotal: agt.length, latest: latest.slice(-30).reverse(), perTicket: per, now,
  };
}

// ----- one ticket's drawer -----
function ticketDetail(b, x, now) {
  const { s } = x;
  const card = cardOf(b, x);
  const ownN = s.answered;
  const qs = [];
  for (let i = 1; i <= ownN; i++) qs.push({ n: i, status: 'answered', text: QUESTION_TEXTS[(i - 1) % QUESTION_TEXTS.length], sub: [`Owner: ${ANSWER_TEXTS[(i - 1) % ANSWER_TEXTS.length]}`] });
  for (let i = 1; i <= card.questions; i++) qs.push({ n: ownN + i, status: 'open', text: QUESTION_TEXTS[(ownN + i - 1) % QUESTION_TEXTS.length] + (s.gap && i === 1 ? ` (Gap ${s.gap})` : ''), sub: [] });
  const review = x.log.filter((e) => ['dod-verdict', 'verdict', 'owner', 'cancelled', 'raise'].includes(e.event)).map((e) => {
    const t = e.t.slice(0, 16);
    if (e.event === 'dod-verdict') return `- ${t} DoD ${e.result === 'agree' ? 'agreed' : 'returned'}: ${e.notes.join(' ')}`;
    if (e.event === 'verdict') return `- ${t} Round ${e.round} at ${e.commit.slice(0, 7)}: ${e.result === 'pass' ? 'passed' : `rejected (${e.grounds.join(', ')})`}. ${e.notes.join(' ')}`;
    if (e.event === 'owner') return `- ${t} Owner chose ${e.choice}: "${e.words}"`;
    if (e.event === 'raise') return `- ${t} Raised at land: ${e.why}`;
    return `- ${t} Owner cancelled the ticket: "${e.words}"`;
  }).join('\n');
  const sealed = x.log.some((e) => e.event === 'seal');
  const sealAt = x.log.findLastIndex((e) => e.event === 'seal');
  const amendAt = x.log.findLastIndex((e) => e.event === 'amend');
  const sections = {
    Background: `Contoh untuk mode demo: tiket "${s.title}" di papan ${b.name}. Tidak ada berkas di disk; semua yang tampil dibuat dari keadaan yang dipilih.`,
    Request: `- ${s.title}.\n- Bekerja di layar kasir dan tercetak di struk bila relevan.`,
    'Done when': hasDoD(s) ? DONE_WHEN.map((l) => `- [ ] ${l}`).join('\n') : '',
    'Out of scope': hasDoD(s) ? 'Laporan dan ekspor; itu tiket lain.' : '',
    Questions: '',
    'Manual checks': ['done', 'review'].includes(s.status) ? '- Buka layar kasir, coba alurnya sekali, bandingkan dengan struk.' : '',
    Review: review,
    Handoff: x.log.some((e) => e.event === 'submit') ? `Berkas: ${x.files.join(', ')}. Tes: npm test.` : '',
    ...(s.type === 'bug' ? { 'How to reproduce': '1. Buka layar kasir\n2. Cetak struk\n3. Lihat baris judul' } : {}),
  };
  const labels = labelRows(b).filter((l) => l.tickets.includes(s.id));
  return {
    ...card, step: card.working ? stepsOf(b, now)[s.id] || null : null,
    fm: { type: s.type, milestone: s.milestone, light: s.light, blocked_by: s.blocked_by, related: [], ready: s.situation === 'ready', passed: s.status === 'review' && isPassed(s.situation), created: card.created },
    sections, extra: [], doneWhen: sections['Done when'] ? DONE_WHEN.map((text) => ({ checked: false, text })) : [], questionList: qs,
    sealed, sealOk: true, amendOpen: amendAt > sealAt,
    worker: x.worker, reviewer: x.reviewer,
    log: x.log.map((e) => ({ ...e, at: ms(e.t) })), labels,
  };
}

// The replay's whole history (snapshot.mjs boardHistory), from the demo logs.
function replayOf(b, now) {
  const events = [];
  let last = -Infinity;
  const slim = (e, ticket) => {
    const { session, parts, files, notes, log, ...rest } = e;
    return { ...rest, ticket, ...(files ? { nfiles: files.length } : {}) };
  };
  const tickets = b.tickets.map((x) => {
    const log = x.log.map((e) => ({ ...e, at: ms(e.t) }));
    const steps = [];
    let col = null;
    log.forEach((e, i) => {
      events.push(slim(e, x.s.id));
      last = Math.max(last, e.at);
      const next = statusAfter(e, log.slice(i + 1), x.s.status) || (col === null ? 'backlog' : null);
      if (next && next !== col) steps.push({ at: e.at, status: next, event: e.event });
      if (next) col = next;
    });
    return { id: x.s.id, title: x.s.title, type: x.s.type, light: x.s.light, milestone: x.s.milestone, status: x.s.status, steps };
  });
  for (const e of b.boardLog.filter((y) => ['milestone', 'gate-passed', 'fulltest'].includes(y.event))) {
    const at = ms(e.t);
    events.push(slim({ ...e, at }, null));
    last = Math.max(last, at);
  }
  for (const t of tickets) if (!t.steps.length || t.steps.at(-1).status !== t.status) t.steps.push({ at: last, status: t.status, event: 'untracked' });
  events.sort((p, q) => p.at - q.at);
  return { name: b.name, now, end: last, tickets, events };
}

// The Flow tab's path of one ticket (flow.mjs ticketFlow), from the demo logs.
function demoFlow(b, x, now) {
  const { s, d } = x;
  const blockers = s.blocked_by.map((id) => {
    const land = b.tById.get(id)?.log.filter((e) => e.event === 'land').at(-1);
    return { id, land: land ? ms(land.t) : null };
  });
  const gates = s.milestone ? b.boardLog.filter((e) => e.event === 'gate-passed' && e.id === s.milestone).map((e) => ms(e.t)) : [];
  const { steps, current } = flowSteps({ log: x.log, status: s.status, light: s.light, phase: d.phase, blockers, gates });
  return { id: s.id, title: s.title, status: s.status, light: s.light, milestone: s.milestone || null, phase: d.phase, phaseText: d.phaseText, steps, current, now };
}

// What the demo settings panel needs: each ticket as it is set, what its
// card says, and the choices.
function settingsOf(b, ov) {
  return {
    name: b.name, preset: ov.boards?.[b.name]?.preset || 'every', presets: PRESETS,
    situations: Object.fromEntries(STATUSES.map((st) => [st, SITUATIONS[st].map((k) => [k, phaseWords(k)])])),
    milestones: b.fx.milestones.map((m) => ({ id: m.id, title: m.title })),
    tickets: b.tickets.map((x) => ({
      id: x.s.id, title: x.s.title, status: x.s.status, situation: x.s.situation, agent: x.s.agent, step: x.s.step, tests: x.s.tests,
      questions: x.s.questions, light: x.s.light, milestone: x.s.milestone, blocked_by: x.s.blocked_by, phase: x.d.phase, phaseText: x.d.phaseText, added: !FIXTURE[b.name].tickets.some((t) => t.id === x.s.id),
    })),
  };
}

// The Dashboard tab (dashboard.mjs) from the demo logs; the demo's
// settings are the defaults of agt init.
function demoDashboard(b, now) {
  const st = boardAnswer(b, now);
  const logs = new Map(b.tickets.map((x) => [x.s.id, x.log]));
  return dashboardOf({ now, cards: st.tickets, milestones: st.milestones, logs, agents: agentRows(b, now), settings: { fast_test_threshold_seconds: 60 }, owner: questionRows(b) });
}

// Boards computed once per settings (and demo clock), a few kept.
const memo = new Map();
export function demoBoard(name, ov, T0) {
  const key = `${name}|${T0}|${JSON.stringify(ov.boards?.[name] || {})}`;
  if (memo.has(key)) return memo.get(key);
  const b = boardOf(name, ov, T0);
  if (memo.size > 40) memo.delete(memo.keys().next().value);
  memo.set(key, b);
  return b;
}

// The answer to /api/<parts...>: { code, body }.
export function demoAnswer(parts, query, { T0, now = Date.now(), info = {} } = {}) {
  const ov = decodeOverrides(query.get('demo'));
  const ok = (body) => ({ code: 200, body });
  const no = (error) => ({ code: 404, body: { error } });
  if (parts[1] === 'viewer' && parts.length === 2) return ok({ viewer: 'agent-tickets', demo: true, ...info });
  if (parts[1] === 'boards' && parts.length === 2) return ok({ root: '(demo: in memory, nothing on disk)', depth: 1, demo: true, boards: BOARD_NAMES.map((n) => projectCard(demoBoard(n, ov, T0))) });
  if (parts[1] !== 'b' || !parts[2]) return no('no such address');
  if (!Object.hasOwn(FIXTURE, parts[2])) return no(`no board named "${parts[2]}" in the demo`);
  const b = demoBoard(parts[2], ov, T0);
  const what = parts[3];
  if (parts.length === 4) {
    if (what === 'board') return ok(boardPage(boardAnswer(b, now), query));
    if (what === 'tickets') return ok(ticketsPage(ticketsRows(b), query));
    if (what === 'deps') return ok(depsPart(boardAnswer(b, now)));
    if (what === 'counts') return ok(countsPart(labelRows(b), questionRows(b)));
    if (what === 'replay') return ok(replayOf(b, now));
    if (what === 'labels') return ok(labelsPage(labelRows(b), query));
    if (what === 'questions') return ok(questionsPage(questionRows(b), query));
    if (what === 'tests') return ok({ running: runningOf(b), finished: finishedRuns(b), now });
    if (what === 'agents') return ok({ ...agentsPage(agentRows(b, now), query), now });
    if (what === 'dashboard') return ok(demoDashboard(b, now));
    if (what === 'demo') return ok(settingsOf(b, ov));
    if (what === 'run') {
      const q = runQuery(query);
      if (!RUN_NAME.test(q.name)) return { code: 400, body: { error: 'name a test run of this board (the name of its log in runs/)' } };
      const a = demoRun(b, q, now);
      return a ? ok(a) : no(`no test run ${q.name} on this board`);
    }
  }
  if (parts.length === 5 && what === 'ticket') {
    const x = b.tById.get(parts[4]);
    return x ? ok(ticketDetail(b, x, now)) : no(`no ticket ${parts[4]}`);
  }
  if (parts.length === 5 && what === 'flow') {
    const x = b.tById.get(parts[4]);
    return x ? ok(demoFlow(b, x, now)) : no(`no ticket ${parts[4]}`);
  }
  if (parts.length === 5 && what === 'agent') {
    const d = agentDetail(b, now, parts[4]);
    return d ? ok(d) : no(`no agent ${parts[4]} on this board`);
  }
  return no('no such address');
}

// The live stream's gentle simulation: the steps of the agents at work.
export const demoSteps = (name, ov, T0, now = Date.now()) => (Object.hasOwn(FIXTURE, name) ? stepsOf(demoBoard(name, ov, T0), now) : {});
// For the tests: a board's tickets with their logs.
export const demoLogs = (name, ov, T0) => demoBoard(name, ov, T0).tickets.map((x) => ({ spec: x.s, phase: x.d.phase, log: x.log }));
