import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { guest } from "./guest.mjs";
import { run } from "./child.mjs";

// #42 recorded up to 9.65s on Windows and 4.84s on Ubuntu for the
// original tests. Local runs of these children took up to 8.7s on
// Windows and 7.1s on Linux under WSL. Keep the original 90s limit
// per child (>9x the slowest historical run) for slower CI hosts.
const allowance = 90_000;
for (const scenario of ["transcripts", "aborted-preparation", "pending-write"]) {
  test("real oh-my-pi lifecycle: " + scenario, async t => {
    const home = guest(t);
    const { stdout, stderr } = await run("SDK lifecycle " + scenario, [
      "bun", "--no-install", join(import.meta.dirname, "lifecycle-runner.ts"),
      home.cwd, home.agent, scenario,
    ], home, allowance);
    assert.ok(stdout.includes(`LIFECYCLE-PASS ${scenario}`), stdout + stderr);
    const trace = JSON.parse(readFileSync(join(home.agent, "lifecycle.json"), "utf8"));
    assert.equal(trace.filter((x) => x === "session_shutdown").length, 1);
  });
}
