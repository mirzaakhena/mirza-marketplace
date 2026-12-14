import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assertTransition } from "../src/transition.js";
import { bookAvailabilityOf } from "../example/entity/book.js";
import { fineStatusOf, type Fine } from "../example/entity/fine.js";
import { loanStageOf, type Loan } from "../example/entity/loan.js";
import { reservationStageOf, type Reservation } from "../example/entity/reservation.js";
import type { Context } from "skeleto";
import { memoryLibrary } from "./memory_library.js";
import { implCancelReservation } from "../example/usecase/reservation/cancel_reservation.js";
import { implPayFine } from "../example/usecase/fine/pay_fine.js";
import { implReturnBook } from "../example/usecase/loan/return_book.js";

// The library example is only read in production; here its use cases run on its own in-memory gateways, and every risky one
// (`"risk": true`) proves that the move it makes is the move its marker writes. `skeleto-explorer build` reads what these tests record.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "example");
const day = 24 * 3600 * 1000;
const now = new Date("2026-12-10T09:00:00Z");
const ctx: Context = { data: {}, traceId: "", date: now };

const loan = (id: string, dueInDays: number): Loan => ({ id, bookId: "B1", memberId: "M1", requestedAt: new Date(now.getTime() - 20 * day), approvedAt: new Date(now.getTime() - 10 * day), dueAt: new Date(now.getTime() + dueInDays * day) });
const fine = (id: string, extra: Partial<Fine> = {}): Fine => ({ id, loanId: "L1", memberId: "M1", amount: 5000, issuedAt: now, ...extra });
const reservation = (id: string, extra: Partial<Reservation> = {}): Reservation => ({ id, bookId: "B1", memberId: "M1", requestedAt: new Date(now.getTime() - day), ...extra });

for (const [name, dueInDays] of [["a loan that is borrowed", 4], ["a loan that is overdue", -3]] as const) {
  test(`ReturnBook moves LoanStage from ${name} to Returned`, async () => {
    const library = memoryLibrary();
    await library.saveLoan(ctx, loan("L1", dueInDays));
    const returnBook = implReturnBook(library.findLoan, library.saveLoan);
    await assertTransition({
      root, useCase: "implReturnBook", name, state: "LoanStage",
      observe: async () => loanStageOf((await library.findLoan(ctx, "L1")) as Loan, now),
      act: () => returnBook(ctx, { loanId: "L1", now: now.toISOString() }),
    });
  });
}

test("ReturnBook moves the availability of the book, which is derived from LoanStage, from OnLoan to Available", async () => {
  const library = memoryLibrary();
  await library.saveLoan(ctx, loan("L1", 4));
  const returnBook = implReturnBook(library.findLoan, library.saveLoan);
  const book = { id: "B1", title: "Title", categoryId: "C1", branchId: "R1" };
  await assertTransition({
    root, useCase: "implReturnBook", name: "the book of a returned loan", state: "BookAvailability",
    observe: async () => bookAvailabilityOf(book, await library.loansOfBook(ctx, "B1")),
    act: () => returnBook(ctx, { loanId: "L1", now: now.toISOString() }),
  });
});

test("PayFine moves FineStatus from Unpaid to Paid", async () => {
  const library = memoryLibrary();
  await library.saveFine(ctx, fine("F1"));
  const payFine = implPayFine(library.findFine, library.saveFine);
  await assertTransition({
    root, useCase: "implPayFine", name: "an unpaid fine", state: "FineStatus",
    observe: async () => fineStatusOf((await library.findFine(ctx, "F1")) as Fine),
    act: () => payFine(ctx, { fineId: "F1", now: now.toISOString() }),
  });
});

for (const [name, extra] of [["a waiting reservation", {}], ["a reservation that is ready", { readyAt: new Date(now.getTime() - 3600 * 1000) }]] as const) {
  test(`CancelReservation moves ReservationStage from ${name} to Cancelled`, async () => {
    const library = memoryLibrary();
    await library.saveReservation(ctx, reservation("R1", extra));
    const cancel = implCancelReservation(library.findReservation, library.saveReservation);
    await assertTransition({
      root, useCase: "implCancelReservation", name, state: "ReservationStage",
      observe: async () => reservationStageOf((await library.findReservation(ctx, "R1")) as Reservation, now),
      act: () => cancel(ctx, { reservationId: "R1", now: now.toISOString() }),
    });
  });
}
