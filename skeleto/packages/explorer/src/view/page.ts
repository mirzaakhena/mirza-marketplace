import type { TransitionResult } from "../result.js";
import type { App, UseCase } from "../type.js";
import { baseCss, aboutScript, themeHead, themeScript } from "./style.js";

export function esc(text: unknown): string {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** One page of the viewer. `file` is its name in the output folder; `body` goes inside `<main>`; `css` and `script` are what only this page needs. */
export type Page = { key: string; file: string; label: string; title: string; body: string; css?: string; script?: string };

/** One entry of the card list on the index (and of the top bar): what the page is called and a line about what it holds. */
export type Card = { href: string; label: string; summary: string; hot?: boolean };

/** A view reads the app and returns its pages. Tickets that add a view append it to `VIEWS` in `build.ts`; nothing else in the shell changes. */
export type View = { key: string; pages: (app: App, links: Links) => Page[]; cards: (app: App, unproven: Unproven[], results: Map<string, TransitionResult>) => Card[] };

/** A risky use case (`"risk": true`) without a passing transition test, and why it counts as unproven. Read from the result files by `build`; `check` never sees them. */
export type Unproven = { useCase: UseCase; reason: string };

/** The page's title with its About button beside it: what only explains the page (how to read it, its legend) goes behind the button, closed when the page opens. `inner` is HTML. */
export function pageHead(title: string, inner: string): string {
  return `<div class="pagehead"><h1>${title}</h1><details class="about-box"><summary>About</summary><div>${inner}</div></details></div>`;
}

/** What a page may link to: the pages that exist in this build (a link to a page that is not built would be dead), and the cards of all views. */
export type Links = { has: (key: string) => boolean; cards: Card[]; unproven: Unproven[]; results: Map<string, TransitionResult>; /** The use case files that have a test at their mirrored path. */ mirrored: ReadonlySet<string> };

const REFERENCE = /\(:([^()\s]+)\)/g;

/**
 * Escapes `text` and shows every `(:<id>)` as the bare id. The `(:` and `)` are for the machine in the code. The labels and their queue belong to
 * agent-tickets (`agt labels`), so the viewer has no page to link the id to.
 */
export function linkify(text: string): string {
  return esc(text).replace(REFERENCE, (_whole, id: string) => id);
}

/** The bar that stays at the top of every page. It links to every page, so moving between views never needs the Back button, and marks the open one. */
export function navBar(cards: Card[], current: string): string {
  const link = (card: Card): string => `<a href="${esc(card.href)}"${card.href === current ? ' class="on" aria-current="page"' : ""}>${esc(card.label)}</a>`;
  return `<nav class="top">${cards.map(link).join("")}<button type="button" class="theme" hidden>Theme</button></nav><script>${themeScript}${aboutScript}</script>`;
}

export function renderPage(page: Page, nav: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(page.title)}</title><script>${themeHead}</script><style>${baseCss}${page.css ?? ""}</style></head><body>${nav}<main>${page.body}</main>${page.script === undefined ? "" : `<script>${page.script}</script>`}</body></html>\n`;
}
