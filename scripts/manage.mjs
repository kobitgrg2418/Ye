// npm run manage -- <django command>   (for example: npm run manage -- createsuperuser)
import { spawnSync } from "node:child_process";
import { backendDir, python } from "./py.mjs";

const r = spawnSync(python(), ["manage.py", ...process.argv.slice(2)], { cwd: backendDir, stdio: "inherit" });
process.exit(r.status ?? 1);
