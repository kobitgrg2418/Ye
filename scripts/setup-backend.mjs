// Creates backend/.venv and installs the Python requirements.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { backendDir } from "./py.mjs";

const win = process.platform === "win32";
const sys = win ? "python" : "python3";
const venv = path.join(backendDir, ".venv");
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run(sys, ["-m", "venv", venv]);
run(path.join(venv, win ? "Scripts/python.exe" : "bin/python"), ["-m", "pip", "install", "-r", path.join(backendDir, "requirements.txt")]);
console.log("Backend dependencies installed.");
