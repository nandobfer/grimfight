import electron from "electron"
import { spawn } from "node:child_process"
import { join } from "node:path"
import { desktop, stage } from "./stage.ts"

// Opens the current `dist/` without packaging. Extra arguments go to Electron (e.g. --user-data-dir=/tmp/x).
const { app } = await stage(join(desktop, "build/dev"), "direct")
spawn(electron as unknown as string, [app, ...process.argv.slice(2)], { stdio: "inherit" }).on("exit", (code) => process.exit(code ?? 1))
