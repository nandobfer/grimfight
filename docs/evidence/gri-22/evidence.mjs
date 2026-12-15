// GRI-22 evidence run: drives the real UI in headless Chromium against the Vite dev server.
import { chromium } from "playwright"
import { mkdirSync, writeFileSync } from "node:fs"

const URL = process.env.GF_URL ?? "http://localhost:7155/"
const OUT = process.env.GF_OUT ?? "/tmp/opencode/pw/evidence"
const ROUNDS = Number(process.env.GF_ROUNDS ?? 100)
const SOAK_SPEED = process.env.GF_SPEED ?? "2"
mkdirSync(OUT, { recursive: true })

const log = (...args) => console.log(new Date().toISOString(), ...args)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const browser = await chromium.launch({ channel: process.env.GF_CHANNEL || undefined, args: ["--enable-precise-memory-info", ...(process.env.GF_NO_WEBGL ? ["--disable-webgl", "--disable-3d-apis"] : ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])] })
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
async function readPanel() {
    const text = await panel().innerText()
    const lines = text.split("\n").map((line) => line.trim()).filter(Boolean)
    const values = {}
    for (let index = 0; index < lines.length - 1; index++) values[lines[index]] = lines[index + 1]
    return { text, values }
}
async function openDebugMenu() {
    await page.getByRole("button", { name: "Open debug menu" }).click()
    await page.getByText("performance monitor").waitFor()
}
async function closeDebugMenu() {
    await page.keyboard.press("Escape").catch(() => {})
    // ClickAwayListener: click an inert area of the overlay (the version line is inside, so click the panel title or page corner)
    await page.mouse.click(5, 895)
    await sleep(200)
}
async function setMonitor(enabled) {
    await openDebugMenu()
    const toggle = page.getByRole("switch", { name: "performance monitor", exact: true })
    if ((await toggle.isChecked()) !== enabled) await toggle.click()
    await closeDebugMenu()
}
async function waitForState(state, timeoutMs) {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
        const { values } = await readPanel()
        if ((values["state / speed"] ?? "").startsWith(state)) return true
        await sleep(500)
    }
    return false
}

const evidence = { startedAt: new Date().toISOString(), url: URL, userAgent: "", notes: [] }

log("open", URL)
await page.goto(URL)
evidence.userAgent = await page.evaluate(() => navigator.userAgent)
await page.getByRole("button", { name: "Nova Masmorra" }).click()
await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 120000 })
await sleep(3000)
evidence.saveBefore = await readSave()

// 1) Monitor off by default: no panel.
evidence.panelVisibleByDefault = await panel().isVisible()

// 2) Idle baseline
await setMonitor(true)
await sleep(12000)
evidence.idleBaseline = await readPanel()
log("idle baseline captured")

// 3) Listener counts across open/close cycles
const listenerRows = (values) => ({
    sceneListeners: values["pre / update / post listeners"],
    eventBusListeners: values["EventBus listeners"],
    timers: values["timers"],
    tweens: values["tweens"],
    displayObjects: values["display objects"],
})
evidence.listeners = { firstEnable: listenerRows(evidence.idleBaseline.values) }
for (let cycle = 0; cycle < 10; cycle++) {
    await setMonitor(false)
    await setMonitor(true)
}
await sleep(1500)
evidence.listeners.afterTenToggleCycles = listenerRows((await readPanel()).values)
log("listener cycles done", evidence.listeners)

// 4) Combat baseline (same composition)
await page.keyboard.press("Space")
await sleep(6000)
evidence.combatBaseline = await readPanel()
log("combat baseline captured", evidence.combatBaseline.values["state / speed"])
const backToIdle = await waitForState("idle", 15 * 60 * 1000)
evidence.notes.push(`baseline round returned to idle: ${backToIdle}`); log("back to idle", backToIdle, (await readPanel()).values["state / speed"])
await sleep(2000)


// 5) 100-round soak at a recorded debug speed
await openDebugMenu()
const speed = page.getByLabel("speed")
await speed.fill(SOAK_SPEED)
await speed.press("Enter")
await sleep(500)
await page.mouse.click(5, 895)
log("before start", (await readPanel()).values["state / speed"]); await page.screenshot({ path: `${OUT}/before-start.png` }); await panel().getByLabel("rounds").fill(String(ROUNDS))
if (!(await waitForState("idle", 15 * 60 * 1000))) throw new Error("not idle before soak")
evidence.saveBeforeSoak = await readSave()
await panel().getByRole("button", { name: "start" }).click()
log("soak started", ROUNDS, "rounds at speed", SOAK_SPEED)
const soakStart = Date.now()
let lastProgress = ""
let midSoakSave = null
for (;;) {
    await sleep(10000)
    const visible = await panel().isVisible()
    if (!visible) break // scene restarted after finishing: monitor is off again
    const text = (await panel().innerText()).split("\n").find((line) => line.startsWith("round ")) ?? ""
    if (text !== lastProgress) {
        lastProgress = text
        log(text)
    }
    if (!midSoakSave && /wins [1-9]/.test(text)) { midSoakSave = await readSave(); evidence.hudTextDuringSoak = await page.locator("#app").innerText() }
    if (Date.now() - soakStart > 3 * 60 * 60 * 1000) {
        evidence.notes.push("soak timed out")
        break
    }
}
evidence.soakWallSeconds = Math.round((Date.now() - soakStart) / 1000)
evidence.saveDuringSoakEqualsOriginal = midSoakSave ? JSON.stringify(midSoakSave) === JSON.stringify(evidence.saveBeforeSoak) : null
await sleep(3000)
evidence.saveAfterSoak = await readSave()
evidence.saveRestored = JSON.stringify(evidence.saveAfterSoak) === JSON.stringify(evidence.saveBeforeSoak)

// Report download from the debug menu
await openDebugMenu()
const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "last report" }).click()])
const reportPath = `${OUT}/soak-report.json`
await download.saveAs(reportPath)
await closeDebugMenu()
log("report saved", reportPath)

// HUD after restart (gold/lives/floor shown by Counters) vs restored save
evidence.hudTextAfterSoak = await page.locator("#app").innerText()

// 6) Listener counts after the scene restart that ended the soak
await setMonitor(true)
await sleep(3000)
evidence.listeners.afterSoakRestart = listenerRows((await readPanel()).values)
await page.screenshot({ path: `${OUT}/after-soak.png` })

// 7) Page reload during a soak must not touch the real save
const saveBeforeShortSoak = await readSave()
await panel().getByLabel("rounds").fill("6")
await panel().getByRole("button", { name: "start" }).click()
for (let waited = 0; waited < 120000; waited += 2000) {
    await sleep(2000)
    const text = (await panel().innerText()).split("\n").find((line) => line.startsWith("round ")) ?? ""
    if (/round [2-9]\//.test(text)) break
}
await page.reload()
await sleep(2000)
evidence.reloadDuringSoak = { saveRestoredWithoutCleanup: JSON.stringify(await readSave()) === JSON.stringify(saveBeforeShortSoak) }
log("reload during soak", evidence.reloadDuringSoak)

evidence.consoleErrors = consoleErrors.slice(0, 50)
evidence.finishedAt = new Date().toISOString()
writeFileSync(`${OUT}/evidence.json`, JSON.stringify(evidence, null, 2))
log("done")
await browser.close()
