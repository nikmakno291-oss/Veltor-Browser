# Native and developer modules

- `cpp/`: C++20 tokenizer and URL policy primitives, built with CMake.
- `rust/`: dependency-free Rust safety/resource-policy library, tested with Cargo.
- `../tools/python/`: Python developer benchmark utility; it is not loaded into the browser process.
- `../src/engine/contracts.d.ts`: TypeScript contracts for future adapters.

These are real source modules with independent tests. They are not yet wired into page rendering: the current renderer remains JavaScript. Do not describe them as a complete native browser engine until a process boundary, build artifacts, integration tests and measured performance are added.
