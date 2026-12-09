// Finds the Python to use: PYTHON env, then backend/.venv, then python3 / python.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const backendDir = path.join(root, "backend");

export function python() {
  if (process.env.PYTHON) return process.env.PYTHON;
  const win = process.platform === "win32";
  const venv = path.join(backendDir, ".venv", win ? "Scripts/python.exe" : "bin/python");
  if (existsSync(venv)) return venv;
  for (const cmd of win ? ["python", "py"] : ["python3", "python"]) {
    if (spawnSync(cmd, ["--version"], { stdio: "ignore" }).status === 0) return cmd;
  }
  console.error("Python 3.11+ was not found. Install it, then run: npm run setup:backend");
  process.exit(1);
}
