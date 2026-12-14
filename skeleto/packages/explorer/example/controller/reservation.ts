import type { Router } from "express";
import { mount } from "skeleto-express";
import type { ReserveBook } from "../usecase/reservation/reserve_book.js";

/**
 * Reservation routes
 *
 * The routes of the reservation area. A plain function: it carries no Skeleto marker and is no component.
 * The use cases are taken from the container once, at startup, by main.ts.
 */
export function mountReservation(router: Router, reserveBook: ReserveBook): void {
  mount(router, {
    method: "post",
    path: "/reservation/reserve-book",
    useCase: reserveBook,
    // TechDebt QY9YCD: What does the body of an error answer look like for the screens: only a message, or also a code the screen can word itself?
    request: (http) => http.body,
  });
}
