import type { Router } from "express";
import { mount } from "skeleto-express";
import { BusinessError } from "../entity/error.js";
import type { GetShelfCount } from "../usecase/shelf_count.js";

/**
 * The routes of the shelf area. A plain function: it carries no Skeleto marker and is no component.
 * The use cases are taken from the container once, at startup, by main.ts (CTL-5).
 */
export function mountShelf(router: Router, getShelfCount: GetShelfCount): void {
  // Query, so GET; the path is /<area>/<use case kebab>.
  mount(router, {
    method: "get",
    path: "/shelf/get-shelf-count",
    useCase: getShelfCount,
    request: (http) => {
      // The controller checks the shape of the input (CTL-2); whether the shelf exists is the business's question.
      if (typeof http.query.shelf !== "string" || http.query.shelf === "") throw new BusinessError("validation", "query parameter shelf is required", undefined, "shelf_required", "shelf");
      return { shelf: http.query.shelf };
    },
  });
}
