"use strict";

const fs = require("node:fs");
const path = require("node:path");

const LIMIT_BYTES = 800 * 1024 * 1024;
const releaseDirectory = path.resolve(process.cwd(), "release");

if (!fs.existsSync(releaseDirectory)) {
  console.error("The release directory was not created.");
  process.exit(1);
}

const installers = fs.readdirSync(releaseDirectory)
  .filter((name) => name.toLowerCase().endsWith(".exe"));

if (installers.length === 0) {
  console.error("No Windows installer (.exe) was found in release/.");
  process.exit(1);
}

let failed = false;
for (const name of installers) {
  const fullPath = path.join(releaseDirectory, name);
  const bytes = fs.statSync(fullPath).size;
  console.log(name + ": " + (bytes / (1024 * 1024)).toFixed(1) + " MB / 800 MB");
  if (bytes > LIMIT_BYTES) {
    console.error(name + " exceeds the 800 MB installer limit.");
    failed = true;
  }
}

if (failed) process.exit(1);
console.log("Installer size check passed.");
