#!/usr/bin/env node
import { run } from "./command.js";

// Progress goes to stderr, line by line while the command works, so stdout still holds only the result.
const outcome = run(process.argv.slice(2), (line) => process.stderr.write(`skeleto-explorer: ${line}\n`));
process.stdout.write(outcome.out);
process.stderr.write(outcome.err);
process.exitCode = outcome.code;
