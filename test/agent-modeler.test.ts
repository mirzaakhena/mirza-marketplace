import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// The agent itself cannot run here (it needs a model). What this file proves: the definition holds the method and the forms, and the proposal
// the definition asks for, written for two small prototypes in two languages, is accepted by the real `skeleto-explorer check`. It does not
// prove that the agent produces such a proposal; the owner judges that on a real prototype.

const repo = fileURLToPath(new URL("..", import.meta.url));
const definition = readFileSync(`${repo}agents/modeler.md`, "utf8");

type Row = { name: string; kind: "entity" | "use case"; evidence: string; needle: string; certainty: "dari repository" | "disimpulkan dari layar, mohon dikonfirmasi" };
type Case = { language: string; prototype: Record<string, string>; proposal: Record<string, string>; report: Row[] };

const error = `/** A rejection the business gives; \`gap\` is the id of the open question (only with \`tech_debt\`). */
export class BusinessError extends Error {
  readonly kind: string;
  readonly gap?: string;

  constructor(kind: string, message: string, gap?: string) {
    super(message);
    this.name = "BusinessError";
    this.kind = kind;
    if (gap !== undefined) this.gap = gap;
  }
}
`;

/** A skeleton use case in the form of UTG-5; `gap` adds an open question above it (UTG-1). */
function skeleton(name: string, title: string, actor: string, layer: string, gap?: { id: string; question: string }, transitions?: string): string {
  return `import type { ActionHandler } from "skeleto";
import { BusinessError } from "../../entity/error.js";

export type ${name}Request = { readonly id: string };
export type ${name}Response = { readonly id: string };
export type ${name} = ActionHandler<${name}Request, ${name}Response>;

/**
 * ${title}
 *
 * Proposed from the prototype.
 *
 * @UseCase {"actor": "${actor}"${transitions ? `, "transitions": [${transitions}]` : ""}}
 */
export function impl${name}(): ${name} {
${gap ? `  // TechDebt ${gap.id}: ${gap.question}\n` : ""}  // TechDebt Planned ${layer}: not built yet.
  return async () => {
    throw new BusinessError("tech_debt", "${title} is not built yet");
  };
}
`;
}

/** A controller skeleton in the form of DEV-17: one plain function per area, a route for each use case of the area, and an open HTTP question as a gap (UTG-1). */
function controller(areaName: string, routes: { name: string; method: "get" | "post"; gap?: { id: string; question: string } }[]): string {
  const snake = (name: string) => name.replace(/(?<!^)([A-Z])/g, "_$1").toLowerCase();
  const kebab = (name: string) => snake(name).replace(/_/g, "-");
  const camel = (name: string) => name[0]?.toLowerCase() + name.slice(1);
  const mounts = routes.map(({ name, method, gap }) => `
  mount(router, {
    method: "${method}",
    path: "/${areaName}/${kebab(name)}",
    useCase: ${camel(name)},
${gap ? `    // TechDebt ${gap.id}: ${gap.question}\n` : ""}    request: (http) => http.body,
  });`);
  return `import type { Router } from "express";
import { mount } from "skeleto-express";
${routes.map(({ name }) => `import type { ${name} } from "../usecase/${areaName}/${snake(name)}.js";`).join("\n")}

/**
 * Routes of ${areaName}
 *
 * A plain function: it carries no Skeleto marker and is no component.
 */
export function mount${areaName[0]?.toUpperCase()}${areaName.slice(1)}(router: Router, ${routes.map(({ name }) => `${camel(name)}: ${name}`).join(", ")}): void {${mounts.join("\n")}
}
`;
}

/** The area file of DEV-5: comments only, a title, a reason, the class, and the owner's decision still open as a recommendation (DEV-4). */
const area = (title: string, reason: string, kind: string, id: string) => `/**\n * ${title}\n *\n * ${reason}\n *\n * @Area {"class": "${kind}"}\n */\n\n// Recommendation ${id}: Class ${kind} proposed, waiting for the owner.\n`;

const typescript: Case = {
  language: "TypeScript",
  prototype: {
    "proto/src/repository.ts": [
      `export type OpenTicketRequest = { readonly subject: string; readonly requester: string };`,
      `export type OpenTicketResponse = { readonly ticketId: string };`,
      `export type CloseTicketRequest = { readonly ticketId: string };`,
      `export type CloseTicketResponse = { readonly ticketId: string; readonly closedAt: string };`,
      `export type TicketRow = { readonly id: string; readonly subject: string; readonly requester: string; readonly status: "open" | "closed" };`,
      ``,
      `export interface TicketRepository {`,
      `  openTicket(request: OpenTicketRequest): Promise<OpenTicketResponse>;`,
      `  closeTicket(request: CloseTicketRequest): Promise<CloseTicketResponse>;`,
      `}`,
      ``,
    ].join("\n"),
    "proto/src/screen.ts": [`export function onEscalateClick(ticketId: string): void {`, `  console.log("escalate", ticketId);`, `}`, ``].join("\n"),
  },
  proposal: {
    "src/entity/error.ts": error,
    "src/entity/ticket.ts": `/**
 * Ticket
 *
 * A request for help, from the moment it is opened until it is closed.
 *
 * @Entity
 */
export type Ticket = {
  readonly id: string;
  /** What the requester needs */
  readonly subject: string;
  /** Who asked */
  readonly requester: string;
};

/**
 * Ticket status
 *
 * @State {"entity": "Ticket", "phases": [{"title": "Open", "members": ["Open"]}, {"title": "Done", "members": ["Closed"]}]}
 */
export type TicketStatus =
  /** Open */
  | "Open"

  /** Closed */
  | "Closed";
`,
    "src/usecase/tickets/open_ticket.ts": skeleton("OpenTicket", "Requester opens a ticket", "Requester", "Tickets", undefined, `{"state": "TicketStatus", "from": [], "to": "Open", "main": true}`),
    "src/usecase/tickets/close_ticket.ts": skeleton("CloseTicket", "Agent closes a ticket", "Agent", "Tickets", undefined, `{"state": "TicketStatus", "from": "Open", "to": "Closed", "main": true}`),
    "src/usecase/tickets/escalate_ticket.ts": skeleton("EscalateTicket", "Agent escalates a ticket", "Agent", "Tickets", { id: "GX9ZZK", question: "When may a ticket be escalated, and to whom?" }),
    "src/usecase/tickets/tickets.ts": area("Tickets", "Help requests are the purpose of the application.", "Core", "4Q7WNB"),
    "src/controller/tickets.ts": controller("tickets", [
      { name: "OpenTicket", method: "post" },
      { name: "CloseTicket", method: "post" },
      { name: "EscalateTicket", method: "post", gap: { id: "6HV3QD", question: "Which status code answers an escalation that is refused, and what does the error body look like?" } },
    ]),
  },
  report: [
    { name: "Ticket", kind: "entity", evidence: "proto/src/repository.ts:5", needle: "TicketRow", certainty: "dari repository" },
    { name: "OpenTicket", kind: "use case", evidence: "proto/src/repository.ts:8", needle: "openTicket", certainty: "dari repository" },
    { name: "CloseTicket", kind: "use case", evidence: "proto/src/repository.ts:9", needle: "closeTicket", certainty: "dari repository" },
    { name: "EscalateTicket", kind: "use case", evidence: "proto/src/screen.ts:1", needle: "onEscalateClick", certainty: "disimpulkan dari layar, mohon dikonfirmasi" },
  ],
};

const dart: Case = {
  language: "Dart",
  prototype: {
    "proto/lib/bike_repository.dart": [
      `class RentBikeRequest { final String bikeId; final String riderId; RentBikeRequest(this.bikeId, this.riderId); }`,
      `class RentBikeResponse { final String rentalId; RentBikeResponse(this.rentalId); }`,
      `class ReturnBikeRequest { final String rentalId; ReturnBikeRequest(this.rentalId); }`,
      `class ReturnBikeResponse { final String rentalId; final int minutes; ReturnBikeResponse(this.rentalId, this.minutes); }`,
      ``,
      `abstract class BikeRepository {`,
      `  Future<RentBikeResponse> rentBike(RentBikeRequest request);`,
      `  Future<ReturnBikeResponse> returnBike(ReturnBikeRequest request);`,
      `}`,
      ``,
    ].join("\n"),
    "proto/lib/pay_screen.dart": [
      `import 'package:flutter/material.dart';`,
      ``,
      `class PayScreen extends StatelessWidget {`,
      `  Widget build(BuildContext context) => ElevatedButton(onPressed: () {}, child: const Text('Pay for ride'));`,
      `}`,
      ``,
    ].join("\n"),
  },
  proposal: {
    "src/entity/error.ts": error,
    "src/entity/rental.ts": `/**
 * Rental
 *
 * One rider has one bike from pick-up until return.
 *
 * @Entity
 */
export type Rental = {
  readonly id: string;
  /** The bike taken */
  readonly bikeId: string;
  /** The rider who took it */
  readonly riderId: string;
};
`,
    "src/usecase/rentals/rent_bike.ts": skeleton("RentBike", "Rider rents a bike", "Rider", "Rentals"),
    "src/usecase/rentals/return_bike.ts": skeleton("ReturnBike", "Rider returns a bike", "Rider", "Rentals"),
    "src/usecase/payments/pay_rental.ts": skeleton("PayRental", "Rider pays for a ride", "Rider", "Payments", { id: "8C3ZXE", question: "How is the price of a ride worked out?" }),
    "src/usecase/rentals/rentals.ts": area("Rentals", "Renting bikes is the purpose of the application.", "Core", "7KD2XM"),
    "src/usecase/payments/payments.ts": area("Payments", "The ride price is needed but a fixed price can stand in.", "Supporting", "9TH5VC"),
    "src/usecase/identity/identity.ts": `/**\n * Identity\n *\n * Signing in is a solved problem the application only uses.\n *\n * @Area {"class": "Generic"}\n */\n\n// Recommendation 2PZ8RA: Class Generic proposed, waiting for the owner.\n`,
    "src/controller/rentals.ts": controller("rentals", [
      { name: "RentBike", method: "post" },
      { name: "ReturnBike", method: "post", gap: { id: "6HV3QE", question: "Who may return a bike: only the rider who rented it, and how does the controller know the rider?" } },
    ]),
    "src/controller/payments.ts": controller("payments", [{ name: "PayRental", method: "post" }]),
  },
  report: [
    { name: "Rental", kind: "entity", evidence: "proto/lib/bike_repository.dart:4", needle: "ReturnBikeResponse", certainty: "dari repository" },
    { name: "RentBike", kind: "use case", evidence: "proto/lib/bike_repository.dart:7", needle: "rentBike", certainty: "dari repository" },
    { name: "ReturnBike", kind: "use case", evidence: "proto/lib/bike_repository.dart:8", needle: "returnBike", certainty: "dari repository" },
    { name: "PayRental", kind: "use case", evidence: "proto/lib/pay_screen.dart:4", needle: "Pay for ride", certainty: "disimpulkan dari layar, mohon dikonfirmasi" },
  ],
};

function write(root: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

for (const prototype of [typescript, dart]) {
  test(`the proposal for a ${prototype.language} prototype passes skeleto-explorer check with no error`, () => {
    const root = mkdtempSync(join(tmpdir(), "modeler-"));
    try {
      write(root, prototype.proposal);
      // The child must not inherit the context of this test run, or a nested run would print nothing.
      const env = { ...process.env };
      delete env["NODE_TEST_CONTEXT"];
      const run = spawnSync("npx", ["tsx", `${repo}packages/explorer/src/cli.ts`, "check", join(root, "src")], { encoding: "utf8", env, cwd: repo });
      assert.equal(run.status, 0, run.stdout + run.stderr);
      assert.match(run.stdout, /\b0 error\(s\)/);
      // Planned skeletons are read as such, and the open gaps are read from the code (UTG-5); the owner queue itself is agent-tickets' (agt labels).
      const read = spawnSync("npx", ["tsx", `${repo}packages/explorer/src/cli.ts`, "read", join(root, "src"), "--json"], { encoding: "utf8", env, cwd: repo });
      assert.equal(read.status, 0, read.stdout + read.stderr);
      const markers = (JSON.parse(read.stdout) as { markers: { kind: string }[] }).markers;
      assert.equal(markers.filter((marker) => marker.kind === "Planned").length, 3);
      assert.equal(markers.filter((marker) => marker.kind === "Gap").length, 2);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test(`every entity and use case proposed for the ${prototype.language} prototype has evidence that points at a real line`, () => {
    for (const row of prototype.report) {
      const [path = "", line = ""] = row.evidence.split(":");
      const text = prototype.prototype[path];
      assert.ok(text !== undefined, `${row.name}: ${path} is not a file of the prototype`);
      assert.ok((text.split("\n")[Number(line) - 1] ?? "").includes(row.needle), `${row.name}: line ${line} of ${path} must mention ${row.needle}`);
    }
    // Every skeleton file and every route is accounted for in the report, and the other way around.
    const proposed = Object.values(prototype.proposal).join("\n");
    const controllers = Object.entries(prototype.proposal).filter(([path]) => path.startsWith("src/controller/")).map(([, text]) => text).join("\n");
    for (const row of prototype.report) {
      assert.ok(proposed.includes(row.kind === "entity" ? `export type ${row.name} = {` : `export function impl${row.name}(`), `${row.name} is in the report but not in the proposal`);
      if (row.kind === "use case") assert.ok(controllers.includes(`useCase: ${row.name[0]?.toLowerCase()}${row.name.slice(1)},`), `${row.name} has no route in a controller skeleton`);
    }
  });

  test(`the classification of the ${prototype.language} proposal follows DEV-5: an area file per area folder, with a class, a reason, and a decision that waits for the owner`, () => {
    const files = Object.entries(prototype.proposal).filter(([path]) => /^src\/usecase\/[^/]+\/[^/]+\.ts$/.test(path));
    const folders = new Set(files.map(([path]) => path.split("/")[2]));
    assert.ok(folders.size > 0);
    for (const folder of folders) {
      const text = prototype.proposal[`src/usecase/${folder}/${folder}.ts`];
      assert.ok(text !== undefined, `${folder} has no area file`);
      assert.match(text, /@Area \{"class": "(Core|Supporting|Generic)"\}/);
      assert.match(text, /^\/\*\*\n \* \S.*\n \*\n \* \S/);
      assert.match(text, /\/\/ Recommendation \w{6}: .*waiting for the owner\.\n$/);
      assert.ok(!/^(export|import|const|function)\b/m.test(text), `${folder}: an area file holds comments only`);
    }
    assert.equal(prototype.proposal["docs/AREAS.md"], undefined, "there is no separate classification document");
  });
}

test("the two prototypes are in different languages, and both have a lapis repository plus a screen-only item", () => {
  assert.ok(Object.keys(typescript.prototype).every((path) => path.endsWith(".ts")));
  assert.ok(Object.keys(dart.prototype).every((path) => path.endsWith(".dart")));
  for (const prototype of [typescript, dart]) {
    assert.ok(prototype.report.some((row) => row.certainty === "dari repository"));
    assert.ok(prototype.report.some((row) => row.certainty === "disimpulkan dari layar, mohon dikonfirmasi"));
  }
});

test("the definition names the agent and is where a plugin finds it", () => {
  const front = /^---\nname: modeler\ndescription: (.+)\ntools: (.+)\n---\n/.exec(definition);
  assert.ok(front, "agents/modeler.md must start with front matter: name: modeler, a description, and tools");
  assert.ok((front[1] ?? "").length > 0);
  // It must write the proposal and run the explorer, and must not be able to change a prototype by any other route than the files it is told to write.
  for (const tool of ["Read", "Write", "Bash"]) assert.ok((front[2] ?? "").split(", ").includes(tool), `tools must include ${tool}`);
});

test("the definition states the method: repository first, evidence on every item, the two certainty marks, any language, no change to the prototype", () => {
  for (const phrase of ["DEV-16", "satu metode repository sama dengan satu use case", "berkas dan baris", "dari repository", "disimpulkan dari layar, mohon dikonfirmasi", "bahasa dan kerangka", "tidak mengubah prototipe"]) {
    assert.ok(definition.includes(phrase), `the definition must contain: ${phrase}`);
  }
  assert.ok(/apa adanya/.test(definition), "the prototype is read as it is, in any language");
});

test("the definition states the forms that apply, and refers to rules by number instead of copying them", () => {
  for (const form of ["@UseCase", "@Entity", "@State", "@Ref", "baris pertama", "Planned", `throw new BusinessError("tech_debt"`, "// TechDebt Planned <layer>", "(:<id>)", "agt label-id", "agt labels", "agent-tickets", "skeleto-explorer check", "@Area", "src/usecase/<area>/<area>.ts", "src/controller/<area>.ts", "// TechDebt Planned Controller", "skeleto-express"]) {
    assert.ok(definition.includes(form), `the definition must contain: ${form}`);
  }
  for (const rule of ["UTG-1", "UTG-5", "UC-17", "ENT-10", "ENT-14", "KOM-13", "DEV-5", "DEV-17"]) assert.ok(definition.includes(rule), `the definition must cite ${rule}`);
  // Every rule number it cites exists in docs/.
  const docs = ["konsep/entity.md", "konsep/use-case.md", "konsep/gateway.md", "teknis/komponen.md", "proses/tahap-depan.md", "proses/pengembangan.md", "proses/utang-teknis.md"].map((name) => readFileSync(`${repo}docs/${name}`, "utf8")).join("\n");
  for (const rule of new Set(definition.match(/\b(?:DEV|UTG|UC|ENT|KOM|GW)-\d+\b/g))) {
    assert.ok(docs.includes(`### ${rule}.`), `${rule} is cited by the definition but is not a rule in docs/`);
  }
});

test("the definition's links lead to files", () => {
  for (const [, target] of definition.matchAll(/\]\(([^)#]+)\)/g)) {
    const file = readFileSync(`${repo}agents/${target}`, "utf8");
    assert.ok(file.length > 0);
  }
});
