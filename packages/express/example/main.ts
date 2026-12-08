import express from "express";
import { Skeleto } from "skeleto";
import { mountFallback } from "skeleto-express";
import { mountShelf } from "./src/controller/shelf.js";
import type { GetShelfCount } from "./src/usecase/shelf_count.js";

/** Starts Skeleto on the application folder and returns the Express app that serves its use cases. */
export async function createApp(directory: string): Promise<express.Express> {
  const skeleto = await Skeleto.start(directory);
  const container = skeleto.getContainer();
  const app = express();
  mountShelf(app, container.get("GetShelfCount")!.getInstance() as GetShelfCount);
  // After every route: an unknown path and any error outside a route answer without error text, and the unexpected ones are logged.
  mountFallback(app);
  return app;
}
