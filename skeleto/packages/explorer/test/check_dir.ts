import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** Writes the files to a temporary directory, runs `body` with its path, and removes the directory. */
export function withFixture(files: Record<string, string>, body: (directory: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), "explorer-queue-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    body(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
