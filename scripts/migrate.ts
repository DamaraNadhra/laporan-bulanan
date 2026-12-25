import "./env";
import { runMigrations } from "@/lib/db/migrate";

await runMigrations();
console.log("Migrations applied.");
