# Veltor Engine Architecture

## Current state

Veltor 0.3.0 Preview is an experimental desktop shell with a limited HTML parser, a limited CSS parser and a safe DOM construction layer. It is not yet a general-purpose browser engine. Website JavaScript execution, standards-complete layout, a full networking stack and site isolation are not implemented.

## Language responsibilities

| Technology | Intended responsibility | Bundled now? |
| --- | --- | --- |
| JavaScript | Current UI, navigation logic and experimental engine modules | Yes, through Electron |
| TypeScript | Gradual typing for UI modules after boundaries stabilize | No |
| Rust | Candidate language for native engine core and memory-sensitive components | No |
| JavaScript engine | Website script execution after sandbox and compatibility review | No separate engine |
| Python | Developer tooling, test corpus preparation and performance analysis | No |
| WebAssembly | Optional sandboxed modules after the host API exists | No |

C++ remains an option for narrow platform integrations or third-party components. The project should not maintain parallel C++ and Rust implementations of the same engine modules. Select the first native-core language after benchmarks on supported Windows hardware.

Adding compilers and runtimes only to increase the language count would inflate installer size and memory. Each runtime needs a concrete feature, security boundary, tests and measured benefit before shipping.

## Engine milestones

1. **Foundation:** document, node, style, layout and paint data models; deterministic parser tests and malformed-input limits.
2. **Networking:** asynchronous requests, redirects, timeouts, cache policy, proxy integration and certificate validation.
3. **DOM and CSS:** tree model, CSS cascade, selector subset, computed styles and incremental layout.
4. **Rendering:** paint list, rasterization, compositing and image/resource budgets.
5. **JavaScript:** select a script engine only after API compatibility, sandboxing, process isolation, licensing and binary-size review.
6. **Compatibility:** run HTML/CSS/DOM test corpora and document unsupported standards.

## Performance gates

Every milestone must measure cold-start time, idle and active RAM, CPU time, page-load timing, parser throughput and installer size on both a modern reference machine and low-end Windows hardware. Keep benchmark results with each milestone to identify regressions.
