import { spawnSync } from "node:child_process";
import { backendDir, python } from "./py.mjs";

const r = spawnSync(python(), ["-m", "pytest", ...process.argv.slice(2)], { cwd: backendDir, stdio: "inherit" });
process.exit(r.status ?? 1);
