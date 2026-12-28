// Drives the packaged desktop app through Chromium's debugging port (Playwright's Electron launcher needs a fuse we disable).
const { spawn } = require("node:child_process")
const { mkdtempSync, readdirSync, readFileSync } = require("node:fs")
const { tmpdir } = require("node:os")
const { join } = require("node:path")
const { chromium } = require("playwright-core")

const platform = process.platform === "win32" ? "win32" : "linux"
/** Unpacked package folder. */
const packaged = process.env.DESKTOP_APP ?? join(__dirname, `../../desktop/build/grimfight-${platform}-x64`)
const newProfile = () => mkdtempSync(join(tmpdir(), "grimfight-"))

async function open(data, { folder = packaged, offline = true, args = [] } = {}) {
    const app = spawn(
        join(folder, platform === "win32" ? "grimfight.exe" : "grimfight"),
        [
            `--user-data-dir=${data}`,
            "--remote-debugging-port=0",
            // CI has no GPU: software WebGL, same renderer path as a real card.
            "--enable-unsafe-swiftshader",
            ...(offline ? ["--host-resolver-rules=MAP * ~NOTFOUND"] : []),
            ...(process.env.DESKTOP_ARGS?.split(" ") ?? []),
            ...args,
        ],
        { stdio: ["ignore", "pipe", "pipe"] },
    )
    let output = ""
    const exit = new Promise((resolve) => app.once("exit", resolve))
    const closed = (code) => `The app closed (${code}):\n${output}`
    const endpoint = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("The app did not start:\n" + output)), 60000)
        const read = (chunk) => {
            output += chunk
            const url = /DevTools listening on (ws:\S+)/.exec(output)?.[1]
            if (url) {
                clearTimeout(timer)
                resolve(url)
            }
        }
        app.stdout.on("data", read)
        app.stderr.on("data", read)
        void exit.then((code) => reject(Error(closed(code))))
    })
    // An app that closes right away may drop the debugging port, or its page, shortly before the exit is reported.
    const explain = async (error) => {
        const code = await Promise.race([exit, new Promise((resolve) => setTimeout(resolve, 5000))])
        throw Error(code === undefined ? error.message : closed(code))
    }
    const attach = async () => {
        const context = (await chromium.connectOverCDP(endpoint)).contexts()[0]
        return context.pages()[0] ?? (await context.waitForEvent("page"))
    }
    const page = await Promise.race([attach().catch(explain), exit.then((code) => Promise.reject(Error(closed(code))))])
    page.setDefaultTimeout(60000)
    return {
        app,
        page,
        exit,
        output: () => output,
        kill: () => {
            app.kill("SIGKILL")
            return exit
        },
    }
}

/** Saved value of a storage key, read straight from its file. */
function savedFile(data, folder, name) {
    const text = readFileSync(join(data, folder, name + ".save"), "utf8")
    return text.slice(text.indexOf("\n") + 1)
}
const savedNames = (data, folder = "saves") => readdirSync(join(data, folder)).filter((name) => name.endsWith(".save"))

module.exports = { open, newProfile, packaged, savedFile, savedNames }
