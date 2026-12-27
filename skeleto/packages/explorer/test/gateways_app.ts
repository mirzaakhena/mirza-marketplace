import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "..", "..", "..");
const EXAMPLE = join(import.meta.dirname, "..", "example");

/** What every application has before its gateways are generated: the config, the transaction wrapper and the business error. */
const BASE: Record<string, string> = {
  "src/entity/error.ts": readFileSync(join(EXAMPLE, "entity", "error.ts"), "utf8"),
  "src/config.ts": `import { Pool as PgPool } from "pg";
import type { Context } from "skeleto";

export type Pool = PgPool;
export type Database = (ctx: Context) => Pick<Pool, "query">;

/** @Config */
export function implPool(): Pool {
  return new PgPool({ connectionString: process.env.APP_DATABASE_URL });
}

/** @Config */
export function implDatabase(pool: Pool): Database {
  return (ctx) => ctx.data.transaction ?? pool;
}
`,
  "src/wrappers.ts": `import type { WrapperHandler } from "skeleto";
import type { Pool } from "./config.js";

export type TransactionWrapper = WrapperHandler;

/** @Wrapper */
export function implTransactionWrapper(pool: Pool): TransactionWrapper {
  return (handler, metadata) => {
    if (!metadata.additionalDecorators.some((marker) => marker.name === "Transaction")) return handler;
    return async (ctx, request) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        ctx.data.transaction = client;
        const response = await handler(ctx, request);
        await client.query("COMMIT");
        return response;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        delete ctx.data.transaction;
        client.release();
      }
    };
  };
}
`,
};

/** A made-up shop, with the awkward parts of real ones: reserved words, two refs to one entity, optional fields, nested values and numbers of every kind. */
const SHOP: Record<string, string> = {
  "src/entity/address.ts": `/**
 * Address
 *
 * @Entity
 */
export type Address = {
  readonly street: string;
  readonly postcode?: string;
  readonly point: { readonly latitude: number; readonly longitude: number };
};
`,
  "src/entity/user.ts": `import type { Address } from "./address.js";

/**
 * User
 *
 * @Entity
 */
export type User = {
  readonly id: string;
  readonly name: string;
  readonly active: boolean;
  readonly level: 1 | 2 | 3;
  readonly address?: Address;
  readonly tags: readonly string[];
  readonly settings: Record<string, string | boolean | null>;
};
`,
  "src/entity/order.ts": `/**
 * Order
 *
 * @Entity
 */
export type Order = {
  readonly total: number;
  readonly id: OrderId;
  /**
   * Who buys
   * @Ref {"entity": "User"}
   */
  readonly buyerId: string;
  /**
   * Who sells
   * @Ref {"entity": "User"}
   */
  readonly sellerId: string;
  /**
   * Who approved it
   * @Ref {"entity": "User"}
   */
  readonly approverId?: string;
  readonly status: OrderStatus;
  readonly lines: Line[];
  readonly limit?: number;
  readonly weight?: number;
  readonly gift?: boolean;
  readonly channel?: Channel;
  readonly select: string;
  readonly placedAt: Date;
  readonly closedAt?: Date;
};

export type OrderId = string;
export type Line = { readonly title: string; readonly price: number; readonly parts?: Line[] };

/** Order status */
export type OrderStatus =
  /** Open */
  | "Open"
  /** Closed */
  | "Closed";

/** Sales channel */
export type Channel =
  /** Web */
  | "Web"
  /** Shop */
  | "Shop";
`,
  "src/entity/wallet_movement.ts": `/**
 * Wallet movement
 *
 * @Entity
 */
export type WalletMovement = {
  readonly id: string;
  /**
   * Whose wallet
   * @Ref {"entity": "User"}
   */
  readonly userId: string;
  /**
   * The order it pays for
   * @Ref {"entity": "Order"}
   */
  readonly orderId?: string;
  readonly kind: MovementKind;
  readonly amount: number;
};

/** Kind of movement */
export type MovementKind =
  /** Payment */
  | "Payment"
  /** Top-up */
  | "TopUp";
`,
  "src/entity/category.ts": `/**
 * Category
 *
 * @Entity
 */
export type Category = { readonly id: string };
`,
};

const PLACE_ORDER = `import type { ActionHandler } from "skeleto";
import type { FindOrder, InsertOrder } from "../../gateway/order.js";
import type { InsertWalletMovement } from "../../gateway/wallet_movement.js";

export type PlaceOrderRequest = { readonly id: string; readonly total: number; readonly fail: boolean };
export type PlaceOrderResponse = { readonly id: string; readonly total: number };
export type PlaceOrder = ActionHandler<PlaceOrderRequest, PlaceOrderResponse>;

/**
 * Buyer places an order
 *
 * @UseCase {"actor": "Buyer"}
 * @Transaction
 */
export function implPlaceOrder(findOrder: FindOrder, insertOrder: InsertOrder, insertWalletMovement: InsertWalletMovement): PlaceOrder {
  return async (ctx, { id, total, fail }) => {
    const placedAt = new Date("2040-01-01T00:00:00.000Z");
    await insertOrder(ctx, { id, total, buyerId: "u1", sellerId: "u2", status: "Open", lines: [], select: "x", placedAt });
    await insertWalletMovement(ctx, { id: \`m-\${id}\`, userId: "u1", orderId: id, kind: "Payment", amount: -total });
    const order = await findOrder(ctx, id);
    if (order === undefined) throw new Error("the order is not seen inside its own transaction");
    if (fail) throw new Error("the use case failed");
    return { id, total: order.total };
  };
}
`;

const AREA = `/**
 * Sales
 *
 * What the shop lives from.
 *
 * @Area {"class": "Core"}
 */
export {};
`;

/** A project folder with the shop in \`src\`, and what a use case needs once the gateways are there. */
export function shopFiles(): Record<string, string> {
  return { ...BASE, ...SHOP };
}
export const SHOP_USE_CASE: Record<string, string> = { "src/usecase/sales/sales.ts": AREA, "src/usecase/sales/place_order.ts": PLACE_ORDER };

/** The options the shop is generated with everywhere. */
export const SHOP_OPTIONS = ["--unique", "WalletMovement:orderId,kind", "--fractional", "Order.weight,User.address", "--no-full-list", "Category"];

export function writeFiles(project: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    writeFileSync(join(project, path), text);
  }
}

/** A temporary project that finds `pg` and the types where this repository has them. */
export function makeProject(files: Record<string, string>): { project: string; src: string; remove: () => void } {
  const project = mkdtempSync(join(tmpdir(), "explorer-gateways-"));
  symlinkSync(join(root, "node_modules"), join(project, "node_modules"));
  writeFiles(project, { "package.json": '{"type": "module"}', ...files });
  return { project, src: join(project, "src"), remove: () => rmSync(project, { recursive: true, force: true }) };
}

/** The library example with its entities only, as an application is before its gateways are generated. */
export function makeLibrary(): ReturnType<typeof makeProject> {
  const made = makeProject(BASE);
  cpSync(join(EXAMPLE, "entity"), join(made.src, "entity"), { recursive: true });
  return made;
}

/** What `tsc` says of a project, stricter than the repository itself; empty when it says nothing. */
export function typeErrors(project: string): string {
  const compilerOptions = { noEmit: true, exactOptionalPropertyTypes: true, noUnusedLocals: true, noUnusedParameters: true, paths: { skeleto: [join(root, "src", "index.ts")] } };
  writeFileSync(join(project, "tsconfig.json"), JSON.stringify({ extends: join(root, "tsconfig.json"), compilerOptions, include: ["src"] }));
  const child = spawnSync(join(root, "node_modules", ".bin", "tsc"), ["-p", project], { encoding: "utf8" });
  return child.status === 0 ? "" : child.stdout + child.stderr;
}
