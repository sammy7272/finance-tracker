// Gets Silt ready if it needs it, then starts it. Used by start.bat and by "npm start".
import { execSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

process.chdir(import.meta.dirname);

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.log(`\n  Silt needs Node.js 22.13 or newer, and this computer has ${process.versions.node}.\n  Get it from https://nodejs.org, then start Silt again.\n`);
  process.exit(1);
}

function run(command, message) {
  console.log(`\n  ${message}`);
  try {
    execSync(command, { stdio: ["ignore", "ignore", "inherit"] });
  } catch {
    console.log(`\n  That didn't work. The reason is above. The command was: ${command}\n`);
    process.exit(1);
  }
}

const changedAt = (path) => {
  const { mtimeMs } = statSync(path);
  return statSync(path).isDirectory() ? Math.max(mtimeMs, ...readdirSync(path, { recursive: true }).map((file) => statSync(join(path, file)).mtimeMs)) : mtimeMs;
};

if (!existsSync("node_modules")) run("npm install --no-fund --no-audit", "Installing what Silt needs. This happens once and needs the internet.");

const built = "dist/server/index.js";
const sources = ["src", "server", "shared", "public", "index.html", "vite.config.ts", "package.json"];
if (!existsSync(built) || Math.max(...sources.map(changedAt)) > changedAt(built)) run("npm run build", "Building Silt. This takes a few seconds and only happens after a change.");

await import("./dist/server/index.js");
