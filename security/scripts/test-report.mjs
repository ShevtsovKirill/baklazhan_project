// npm run test:report — прогон тестов с выводом в консоль и в results/test-run.txt (вместо tee, работает в Windows).
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = createWriteStream(join(root, "results", "test-run.txt"));
const child = spawn(
  process.execPath,
  ["--test", "--test-concurrency=1", "--test-reporter=spec", "tests/*.test.js"],
  { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
);
for (const stream of [child.stdout, child.stderr]) {
  stream.on("data", (chunk) => {
    process.stdout.write(chunk);
    file.write(chunk);
  });
}
child.on("close", (code) => file.end(() => process.exit(code ?? 1)));
