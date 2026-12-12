"use strict";

function interpretDefenderExitCode(exitCode) {
  if (exitCode === 0) return "completed";
  if (exitCode === 2) return "review";
  return "failed";
}

module.exports = { interpretDefenderExitCode };
