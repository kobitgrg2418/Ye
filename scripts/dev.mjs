// Starts the Django API (migrate + seed first) and Next.js together. `--prod` runs `next start` instead of `next dev`.
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { backendDir, python, root } from "./py.mjs";

const prod = process.argv.includes("--prod");
const apiPort = process.env.DJANGO_PORT ?? "8000";
const py = python();

const boot = spawnSync(py, ["manage.py", "bootstrap"], { cwd: backendDir, stdio: "inherit" });
if (boot.status !== 0) {
  console.error('\nThe backend could not start. Run "npm run setup:backend" once to install Python dependencies.');
  process.exit(boot.status ?? 1);
}

const env = { ...process.env, DJANGO_URL: process.env.DJANGO_URL ?? `http://127.0.0.1:${apiPort}` };
const api = spawn(py, ["manage.py", "runserver", `127.0.0.1:${apiPort}`, ...(prod ? ["--noreload"] : [])], { cwd: backendDir, stdio: "inherit", env });
const nextBin = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const web = spawn(process.execPath, [nextBin, prod ? "start" : "dev"], { cwd: root, stdio: "inherit", env });

const stop = () => {
  api.kill();
  web.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
for (const child of [api, web]) child.on("exit", (code) => { stop(); process.exit(code ?? 0); });
