import "server-only";
import { HttpError } from "./access";

// Outcomes of one publish or send attempt the scheduler must treat differently
// from an ordinary failure (which it tries again a little later).

/** Another run is working on this item right now: not a failure. */
export class BusyError extends HttpError {
  constructor(message: string) {
    super(409, message);
  }
}
/** Trying again on its own could post twice: the owner has to look first. */
export class CheckFirstError extends HttpError {
  constructor(message: string) {
    super(409, message);
  }
}
