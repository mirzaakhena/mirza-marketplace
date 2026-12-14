import type { ActionHandler } from "skeleto";
import type { Book } from "../entity/book.js";

/** Mencari buku menurut id; tidak ada buku itu berarti `undefined`. */
export type FindBook = ActionHandler<string, Book | undefined>;
