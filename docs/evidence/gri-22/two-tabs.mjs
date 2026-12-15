// GRI-22 evidence: soak in tab A while tab B (same origin, shared localStorage) keeps playing.
import { chromium } from "playwright"
import { mkdirSync, writeFileSync } from "node:fs"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7155/"
const OUT = process.env.GF_OUT ?? "/pw/two-tabs"
const log = (...args) => console.log(new Date().toISOString(), ...args)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Every failed check as "scenario.check"; the run exits non-zero when this is not empty. */
function failedChecks(result) {
    return ["complete", "cancel"].flatMap((scenario) => {
        const checks = result[scenario]?.checks
        if (!checks) return [`${scenario}: scenario did not produce checks`]
        return Object.entries(checks)
            .filter(([, passed]) => passed !== true)
            .map(([check]) => `${scenario}.${check}`)
    })
}

function exitOnFailures(result) {
    const failures = failedChecks(result)
    if (failures.length) {
        console.error(`two-tabs evidence FAILED: ${failures.join(", ")}`)
        process.exit(1)
    }
    log("all two-tabs checks passed")
}

// GF_VERIFY_ONLY=<two-tabs.json>: re-check a saved result without a browser.
if (process.env.GF_VERIFY_ONLY) {
    const { readFileSync } = await import("node:fs")
    exitOnFailures(JSON.parse(readFileSync(process.env.GF_VERIFY_ONLY, "utf8")))
    process.exit(0)
}

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ args: ["--disable-webgl", "--disable-3d-apis"] })
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })

const readProgress = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("progress") ?? "null"))
const progressSummary = (progress) => (progress ? { floor: progress.floor, gold: progress.playerGold, lives: progress.playerLives } : null)
/** Floor, lives and gold as shown by the HUD counters (the three numbers right before the "fight" button). */
async function readHud(page) {
    const lines = (await page.locator("#app").innerText()).split("\n").map((line) => line.trim())
    const fight = lines.lastIndexOf("fight")
    const [floor, lives, gold] = lines.slice(fight - 3, fight).map(Number)
    return { floor, gold, lives }
}
const panel = (page) => page.locator('[data-testid="performance-panel"]')
async function panelState(page) {
    const lines = (await panel(page).innerText()).split("\n").map((line) => line.trim())
    const index = lines.indexOf("state / speed")
    return lines[index + 1] ?? ""
}
async function enableMonitor(page) {
    await page.getByRole("button", { name: "Open debug menu" }).click()
    const toggle = page.getByRole("switch", { name: "performance monitor", exact: true })
    if (!(await toggle.isChecked())) await toggle.click()
    await page.mouse.click(5, 895)
    await panel(page).waitFor()
}
async function waitIdle(page, timeoutMs = 10 * 60 * 1000) {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
        if ((await panelState(page)).startsWith("idle")) return
        await sleep(500)
    }
    throw new Error("not idle")
}
/** Play one normal round in a tab and wait until its result was saved. */
async function playRound(page) {
    const before = JSON.stringify(await readProgress(page))
    await page.bringToFront()
    await page.keyboard.press("Space")
    for (let waited = 0; waited < 10 * 60 * 1000; waited += 1000) {
        await sleep(1000)
        const now = JSON.stringify(await readProgress(page))
        if (now !== before && (await panelState(page)).startsWith("idle")) return JSON.parse(now)
    }
    throw new Error("round did not save")
}

async function scenario(name, finishBy) {
    log("scenario", name)
    const tabA = await context.newPage()
    await tabA.goto(URL)
    await tabA.getByRole("button", { name: "Continuar" }).click()
    await tabA.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 120000 })
    await enableMonitor(tabA)
    await waitIdle(tabA)
    const atSoakStart = progressSummary(await readProgress(tabA))

    await panel(tabA).getByLabel("rounds").fill(finishBy === "complete" ? "8" : "40")
    await panel(tabA).getByRole("button", { name: "start" }).click()
    log("soak started in tab A", atSoakStart)

    const tabB = await context.newPage()
    await tabB.goto(URL)
    await tabB.getByRole("button", { name: "Continuar" }).click()
    await tabB.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 120000 })
    await enableMonitor(tabB)
    await waitIdle(tabB)
    const tabBSaved = progressSummary(await playRound(tabB))
    log("tab B saved", tabBSaved)

    await tabA.bringToFront()
    if (finishBy === "cancel") {
        await panel(tabA).getByRole("button", { name: "cancel and reload save" }).click()
    }
    // The soak ends with a scene restart: the monitor (and panel) turn off.
    for (let waited = 0; waited < 20 * 60 * 1000 && (await panel(tabA).isVisible()); waited += 2000) await sleep(2000)
    await sleep(2000)
    const storageAfterSoak = progressSummary(await readProgress(tabA))
    const hudAfterSoak = await readHud(tabA)
    log("after soak", { storageAfterSoak, hudAfterSoak })

    // Tab A plays a normal round: its writes work again and start from tab B's progress.
    await enableMonitor(tabA)
    await waitIdle(tabA)
    const tabAAfterRound = progressSummary(await playRound(tabA))
    log("tab A saved after the soak", tabAAfterRound)

    await tabB.close()
    await tabA.close()
    return {
        atSoakStart,
        tabBSaved,
        storageAfterSoak,
        hudAfterSoak,
        tabAAfterRound,
        checks: {
            storageKeepsTabBProgress: JSON.stringify(storageAfterSoak) === JSON.stringify(tabBSaved),
            hudShowsTabBProgress: JSON.stringify(hudAfterSoak) === JSON.stringify(tabBSaved),
            tabAWritesAgain: JSON.stringify(tabAAfterRound) !== JSON.stringify(tabBSaved),
            tabAContinuesFromTabB: tabAAfterRound.floor >= tabBSaved.floor && tabAAfterRound.gold >= tabBSaved.gold,
        },
    }
}

// Seed a run first.
const setup = await context.newPage()
await setup.goto(URL)
await setup.getByRole("button", { name: "Nova Masmorra" }).click()
await setup.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 120000 })
await enableMonitor(setup)
await waitIdle(setup)
await playRound(setup)
await setup.close()

const result = { startedAt: new Date().toISOString(), complete: await scenario("complete", "complete"), cancel: await scenario("cancel", "cancel") }
result.finishedAt = new Date().toISOString()
// The JSON is always written first, so a failing run keeps its diagnostics.
writeFileSync(`${OUT}/two-tabs.json`, JSON.stringify(result, null, 2))
log(JSON.stringify(result, null, 2))
await browser.close()
exitOnFailures(result)
