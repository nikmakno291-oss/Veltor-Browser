"""Small, dependency-free benchmark runner for HTML fixture files."""
from __future__ import annotations
import argparse
import json
import statistics
import time
from pathlib import Path

def measure(path: Path, rounds: int) -> dict[str, object]:
    data = path.read_bytes()
    samples = []
    for _ in range(rounds):
        start = time.perf_counter()
        # Count lexical boundaries as a stable baseline, not a full HTML parse.
        _ = data.count(b"<"), data.count(b">"), len(data)
        samples.append(time.perf_counter() - start)
    median = statistics.median(samples)
    return {
        "file": str(path),
        "bytes": len(data),
        "rounds": rounds,
        "median_seconds": median,
        "throughput_mib_s": (len(data) / (1024 * 1024) / median) if median else None,
    }

def main() -> int:
    parser = argparse.ArgumentParser(description="Measure baseline HTML fixture scanning.")
    parser.add_argument("files", nargs="+", type=Path)
    parser.add_argument("--rounds", type=int, default=25)
    args = parser.parse_args()
    if args.rounds < 1:
        parser.error("--rounds must be positive")
    results = [measure(path, args.rounds) for path in args.files]
    print(json.dumps(results, ensure_ascii=False, indent=2))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
