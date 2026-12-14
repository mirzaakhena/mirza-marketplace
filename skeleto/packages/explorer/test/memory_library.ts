import { implLibraryStore } from "../example/config/library_store.js";
import { implFindBook } from "../example/gateway/memory/book.js";
import { implFineOfLoan, implFindFine, implSaveFine } from "../example/gateway/memory/fine.js";
import { implFindLoan, implLoansOfBook, implReturnedLateLoans, implSaveLoan } from "../example/gateway/memory/loan.js";
import { implScheduleReminder } from "../example/gateway/memory/reminder.js";
import { implFindReservation, implSaveReservation } from "../example/gateway/memory/reservation.js";

/** Every gateway of the library example on one in-memory store: what one writes the others read, as in the example's own wiring. */
export function memoryLibrary() {
  const store = implLibraryStore();
  return {
    store,
    findBook: implFindBook(store),
    findLoan: implFindLoan(store),
    loansOfBook: implLoansOfBook(store),
    saveLoan: implSaveLoan(store),
    returnedLateLoans: implReturnedLateLoans(store),
    findFine: implFindFine(store),
    saveFine: implSaveFine(store),
    fineOfLoan: implFineOfLoan(store),
    findReservation: implFindReservation(store),
    saveReservation: implSaveReservation(store),
    scheduleReminder: implScheduleReminder(store),
  };
}
