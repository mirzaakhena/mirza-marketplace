import type { WrapperHandler } from "skeleto";
import type { Connection } from "./config.js";

export type TransactionWrapper = WrapperHandler;

/** @Wrapper */
export function implTransactionWrapper(connection: Connection): TransactionWrapper {
  return (handler, metadata) => {
    if (!metadata.additionalDecorators.some((decorator) => decorator.name === "Transaction")) return handler;
    return async (ctx, input) => {
      // Already inside a transaction: join it rather than open a second one.
      if (ctx.data.transaction) return handler(ctx, input);
      const client = await connection.connect();
      const afterCommit: (() => void | Promise<void>)[] = [];
      ctx.data.transaction = client;
      ctx.data.afterCommit = afterCommit;
      let result;
      let broken: Error | undefined;
      try {
        await client.query("BEGIN");
        result = await handler(ctx, input);
        await client.query("COMMIT");
      } catch (error) {
        // A connection that cannot even roll back is thrown away instead of going back to the pool.
        await client.query("ROLLBACK").catch((failure: Error) => (broken = failure));
        throw error;
      } finally {
        delete ctx.data.transaction;
        delete ctx.data.afterCommit;
        client.release(broken);
      }
      // What happens outside the database waits for the commit; a failure there no longer undoes what is stored.
      for (const effect of afterCommit) {
        try {
          await effect();
        } catch (error) {
          console.error("effect failed", error);
        }
      }
      return result;
    };
  };
}
