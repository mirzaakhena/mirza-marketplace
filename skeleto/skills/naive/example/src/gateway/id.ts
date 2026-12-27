import type { ActionHandler } from "skeleto";

/** A new id, never given before. */
export type NewId = ActionHandler<void, string>;
