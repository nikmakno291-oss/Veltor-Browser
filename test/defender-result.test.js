import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { interpretDefenderExitCode } = require("../desktop/defender-result.cjs");

test("Defender exit code 0 means the scan process completed", () => {
  assert.equal(interpretDefenderExitCode(0), "completed");
});

test("Defender exit code 2 requires review rather than being treated as a clean result", () => {
  assert.equal(interpretDefenderExitCode(2), "review");
});

test("unknown and non-numeric Defender exit codes are failures", () => {
  assert.equal(interpretDefenderExitCode(1), "failed");
  assert.equal(interpretDefenderExitCode(null), "failed");
  assert.equal(interpretDefenderExitCode("ENOENT"), "failed");
});
