import fs from "node:fs";
import { DB_FILE, openDatabase } from "./client";
import { seedDatabase } from "./seed";

const cmd = process.argv[2];

function main() {
  if (cmd === "reset") {
    for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(`${DB_FILE}${suffix}`, { force: true });
    console.log(`Removed ${DB_FILE}`);
  }
  const db = openDatabase();
  if (cmd === "migrate") {
    console.log("Migrations applied.");
    return;
  }
  if (cmd === "seed" || cmd === "reset") {
    seedDatabase(db);
    console.log("Demo data ready.");
    return;
  }
  console.error("Usage: tsx lib/db/cli.ts <migrate|seed|reset>");
  process.exit(1);
}

main();
