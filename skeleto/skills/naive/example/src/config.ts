import { Pool, type QueryResult, type QueryResultRow } from "pg";
import type { Context } from "skeleto";

/** The connections to the database. Only the transaction wrapper uses them directly. */
export type Connection = Pool;

export type Queryable = { query<ROW extends QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<ROW>> };

/** What gateways receive: the transaction in the context when there is one, otherwise a plain connection. */
export type Database = (ctx: Context) => Queryable;

/** @Config */
export function implConnection(): Connection {
  return new Pool({ connectionString: process.env["DATABASE_URL"], connectionTimeoutMillis: 5000 });
}

// TechDebt Planned Concurrency: requests that read, decide and write the same row at the same moment are not kept apart; the later write wins
/** @Config */
export function implDatabase(connection: Connection): Database {
  return (ctx) => ctx.data.transaction ?? connection;
}
