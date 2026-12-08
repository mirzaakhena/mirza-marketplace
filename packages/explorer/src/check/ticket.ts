import type { Check } from "../check.js";

/** The markers of a debt, a decision, an assumption or a recommendation, and the ones of the wrong shape; `// Step:` is not one. */
const MARKERS = ["Gap", "Planned", "Shortcut", "Decision", "Assumption", "Recommendation", "Malformed"];

/** The three ways a ticket is named (UTG-1): the word `tiket`, `ticket` or `issue` followed by a number, a board id of 12 digits (yymmddhhmmss), and `#<number>`. */
const TICKET = [
  /\b(?:tiket|ticket|issue)s?(?:\s*(?:nomor|number|no\.))?[\s#/-]*\d+/i,
  /(?<![\w]|\d[.,])\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:[01]\d|2[0-3])[0-5]\d[0-5]\d(?!\w|[.,]\d)/,
  /(?<!&)#\d+(?!\w)/,
];

/** UTG-1: no marker names a ticket. Only the line of the marker is read, as everywhere: a marker is one line. */
export const checkTickets: Check = (app) =>
  app.markers
    .filter((marker) => MARKERS.includes(marker.kind))
    .flatMap((marker) => {
      // The parts are joined by a mark no pattern crosses, so a layer named `Ticket` and a text starting with a number stay apart.
      const text = [marker.id, marker.layer, marker.origin, marker.text, marker.decision].filter((part) => part !== undefined).join(" | ");
      const named = TICKET.map((pattern) => pattern.exec(text)?.[0]).find((found) => found !== undefined);
      if (named === undefined) return [];
      return [{ severity: "error", file: marker.file, message: `${marker.file}:${marker.line}${marker.owner === undefined ? "" : ` (${marker.owner})`}: the marker names a ticket ("${named}"); a marker names nothing outside the repository (UTG-1)` }];
    });
