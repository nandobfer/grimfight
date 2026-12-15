// GRI-30 browser evidence: drives the debug crowd scenario in headless Chromium against the
// Vite dev server (same flow a person follows in the debug panel) and stores every report.
// GF_SIZES, GF_LAYOUTS and GF_STRATEGIES select the matrix; GF_NO_WEBGL forces Canvas.
import { chromium } from "playwright"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"

const URL = process.env.GF_URL ?? "http://localhost:7155/"
const OUT = process.env.GF_OUT ?? "/tmp/opencode/pw/gri30"
const SIZES = (process.env.GF_SIZES ?? "10,25,50").split(",").filter(Boolean)
const LAYOUTS = (process.env.GF_LAYOUTS ?? "dispersed,dense").split(",").filter(Boolean)
const STRATEGIES = (process.env.GF_STRATEGIES ?? "legacy,indexed").split(",").filter(Boolean)
mkdirSync(OUT, { recursive: true })

const log = (...args) => console.log(new Date().toISOString(), ...args)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const browser = await chromium.launch({
    args: ["--enable-precise-memory-info", ...(process.env.GF_NO_WEBGL ? ["--disable-webgl", "--disable-3d-apis"] : ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])],
})
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true })
const page = await context.newPage()
const consoleErrors = []
page.on("pageerror", (error) => consoleErrors.push(String(error)))
page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text())
})

const runKeys = ["progress", "characters", "bench", "store"]
const readSave = () => page.evaluate((keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])), runKeys)
const panel = () => page.locator('[data-testid="performance-panel"]')

async function setMonitor(enabled) {
    await page.getByRole("button", { name: "Open debug menu" }).click()
    const toggle = page.getByRole("switch", { name: "performance monitor", exact: true })
    await toggle.waitFor()
    if ((await toggle.isChecked()) !== enabled) await toggle.click()
    await page.keyboard.press("Escape").catch(() => {})
    await page.mouse.click(5, 895)
    await sleep(300)
}

async function choose(label, value) {
    await panel().getByLabel(label).click()
    await page.getByRole("option", { name: value, exact: true }).click()
    await sleep(150)
}

const evidence = { startedAt: new Date().toISOString(), url: URL, userAgent: "", runs: [], notes: [] }

log("open", URL)
await page.goto(URL)
evidence.userAgent = await page.evaluate(() => navigator.userAgent)
evidence.screen = await page.evaluate(() => ({ width: screen.width, height: screen.height, devicePixelRatio: window.devicePixelRatio }))
await page.getByRole("button", { name: "Nova Masmorra" }).click()
await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 120000 })
await sleep(3000)
evidence.saveBefore = await readSave()

for (const layout of LAYOUTS) {
    for (const units of SIZES) {
        for (const strategy of STRATEGIES) {
            await setMonitor(true)
            await panel().waitFor()
            await choose("units", units)
            await choose("layout", layout)
            await choose("strategy", strategy)
            await panel().getByRole("button", { name: "start crowd" }).click()
            log("started", units, layout, strategy)

            // the session ends with a scene restart, which turns the monitor off
            const started = Date.now()
            await sleep(2000)
            while ((await panel().isVisible()) && Date.now() - started < 10 * 60 * 1000) await sleep(1000)
            await sleep(2000)

            await setMonitor(true)
            const exportButton = panel().getByRole("button", { name: /^export report \(/ }).last()
            const [download] = await Promise.all([page.waitForEvent("download"), exportButton.click()])
            const file = `${OUT}/crowd-${units}-${layout}-${strategy}.json`
            await download.saveAs(file)
            const report = JSON.parse(readFileSync(file, "utf8"))
            const frame = report.snapshot?.frame ?? {}
            const movement = report.snapshot?.movement ?? {}
            const value = (metric) => (metric && metric.status !== "unavailable" ? metric.value : null)
            const run = {
                units: Number(units),
                layout,
                strategy,
                status: report.status,
                endedEarly: report.endedEarly,
                alive: report.alive,
                samples: frame.samples,
                fps: value(frame.fps),
                frameAvgMs: value(frame.average),
                frameP95Ms: value(frame.p95),
                frameP99Ms: value(frame.p99),
                logicAvgMs: value(report.snapshot?.phases?.logic?.average),
                logicP95Ms: value(report.snapshot?.phases?.logic?.p95),
                physicsAvgMs: value(report.snapshot?.phases?.physics?.average),
                pairsPerFrameAvg: value(movement.pairs?.average),
                pairsPerFrameP95: value(movement.pairs?.p95),
                queriesPerFrameAvg: value(movement.queries?.average),
                allocationsPerFrameAvg: value(movement.allocations?.average),
                windowTotals: report.movement,
                gameSpeed: report.snapshot?.gameSpeed,
                environment: report.environment,
            }
            evidence.runs.push(run)
            log("done", JSON.stringify(run))
            await setMonitor(false)
        }
    }
}

evidence.saveAfter = await readSave()
evidence.saveUntouched = JSON.stringify(evidence.saveAfter) === JSON.stringify(evidence.saveBefore)
evidence.consoleErrors = consoleErrors.slice(0, 50)
evidence.finishedAt = new Date().toISOString()
writeFileSync(`${OUT}/browser.json`, JSON.stringify(evidence, null, 2))
log("saved", `${OUT}/browser.json`, "save untouched:", evidence.saveUntouched)
await browser.close()
