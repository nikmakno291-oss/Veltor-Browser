import tempfile
import unittest
from pathlib import Path
from veltor_tools.benchmark import measure

class BenchmarkTests(unittest.TestCase):
    def test_reports_input_size_and_rounds(self):
        with tempfile.TemporaryDirectory() as folder:
            fixture = Path(folder) / "sample.html"
            fixture.write_text("<p>Veltor</p>", encoding="utf-8")
            result = measure(fixture, 2)
            self.assertEqual(result["bytes"], len("<p>Veltor</p>".encode()))
            self.assertEqual(result["rounds"], 2)
            self.assertGreaterEqual(result["median_seconds"], 0)

if __name__ == "__main__":
    unittest.main()
