// Проверка зависимостей на известные уязвимости (npm audit) — работает и в Windows, и в Linux/macOS.
//   npm run audit                          — бэкенд и фронтенд этого репозитория
//   set APP_DIR=C:\путь\к\app && npm run audit   — другая папка с backend/ и frontend/
import { execSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "results", "npm-audit.txt");

const parts = [];
// по умолчанию — бэкенд и фронтенд этого репозитория; APP_DIR — другая папка с backend/ и frontend/
const appDir = process.env.APP_DIR ? resolve(process.env.APP_DIR) : resolve(here, "..", "..");
for (const part of ["backend", "frontend"]) parts.push([part, join(appDir, part)]);

let report = "";
for (const [name, dir] of parts) {
  report += `===== ${name} =====\n`;
  if (!existsSync(join(dir, "package.json"))) {
    report += `пропущено: нет package.json в ${dir}\n\n`;
    continue;
  }
  try {
    report += execSync("npm audit --omit=dev", { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    report += (error.stdout ?? "") + (error.stderr ?? ""); // npm audit возвращает код 1, если нашёл уязвимости
  }
  report += "\n";
}
process.stdout.write(report);
writeFileSync(out, report);
console.log("Результат сохранён в results/npm-audit.txt");
