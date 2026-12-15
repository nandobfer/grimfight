// GRI-25 evidence run: drives the real UI in headless Chromium against the Vite dev server.
// Same seeded scene for every run: boss floor, arena torches and Dranho channelling with allies.
// GF_LABEL names the run, GF_PRESETS lists the presets to measure (empty = the build has no presets,
// used for the "before" run on the base commit), GF_NO_WEBGL forces the Canvas renderer.
import { chromium } from "playwright"
import { mkdirSync, writeFileSync } from "node:fs"

const URL = process.env.GF_URL ?? "http://localhost:7155/"
const OUT = process.env.GF_OUT ?? "/tmp/opencode/pw/gri25"
const LABEL = process.env.GF_LABEL ?? "run"
const PRESETS = (process.env.GF_PRESETS ?? "low,normal,high").split(",").filter(Boolean)
const IDLE_MS = Number(process.env.GF_IDLE_MS ?? 8000)
const COMBAT_MS = Number(process.env.GF_COMBAT_MS ?? 6000)
const HYGIENE = process.env.GF_HYGIENE !== "0" && PRESETS.length > 0
mkdirSync(OUT, { recursive: true })

const log = (...args) => console.log(new Date().toISOString(), LABEL, ...args)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const browser = await chromium.launch({
    args: ["--enable-precise-memory-info", ...(process.env.GF_NO_WEBGL ? ["--disable-webgl", "--disable-3d-apis"] : ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])],
})
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
const page = await context.newPage()
// WebGL through SwiftShader runs at a few frames per second: UI actions need a longer timeout.
page.setDefaultTimeout(Number(process.env.GF_TIMEOUT_MS ?? (process.env.GF_NO_WEBGL ? 30000 : 180000)))
const consoleErrors = []
page.on("pageerror", (error) => consoleErrors.push(String(error)))
page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text())
})

const BOSS_FLOOR = 10
const progress = {
    floor: BOSS_FLOOR,
    playerGold: 0,
    playerLives: 10,
    version: "v1.1.0",
    playerAugments: [],
    enemyAugments: [],
    availableItems: [],
    // the boss floor would otherwise open the artifact choice
    claimedItemChoiceFloors: [BOSS_FLOOR],
}
const team = ["dranho", "arthas", "fandral", "yue", "vania"]
const characters = team.map((name, index) => ({
    level: 2,
    name,
    id: `gri25-${name}`,
    boardX: index + 1,
    boardY: 6,
    abilityDescription: "",
    baseCritDamageMultiplier: 1.5,
    items: [],
}))

async function seed(preset) {
    await page.goto(URL)
    await page.evaluate(
        ({ progress, characters, preset }) => {
            localStorage.clear()
            localStorage.setItem("progress", JSON.stringify(progress))
            localStorage.setItem("characters", JSON.stringify(characters))
            if (preset) localStorage.setItem("graphics-preset", preset)
        },
        { progress, characters, preset }
    )
    await page.reload()
    await page.getByRole("button", { name: "Continuar" }).click()
    await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
    await sleep(3000)
}

const panel = () => page.locator('[data-testid="performance-panel"]')
async function readPanel() {
    const text = await panel().innerText()
    const lines = text
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
    const values = {}
    for (let index = 0; index < lines.length - 1; index++) values[lines[index]] = lines[index + 1]
    return values
}
const pick = (values) => ({
    state: values["state / speed"],
    preset: values["graphics preset"],
    fps: values["fps"],
    avg: values["avg"],
    p95: values["p95"],
    p99: values["p99"],
    renderCpu: values["render cpu"],
    logic: values["logic + physics"],
    displayObjects: values["display objects"],
    tweens: values["tweens"],
    timers: values["timers"],
    listeners: values["pre / update / post listeners"],
    lights: values["lights / dynamic"] ?? values["lights"],
    postFx: values["post FX objects"],
    particles: values["emitters / particles"],
})
async function setMonitor(enabled) {
    await page.getByRole("button", { name: "Open debug menu" }).click()
    await page.getByText("performance monitor").waitFor()
    const toggle = page.getByRole("switch", { name: "performance monitor", exact: true })
    if ((await toggle.isChecked()) !== enabled) await toggle.click()
    await page.keyboard.press("Escape").catch(() => {})
    await page.mouse.click(5, 895)
    await sleep(300)
}
async function waitForState(state, timeoutMs) {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
        if ((pick(await readPanel()).state ?? "").startsWith(state)) return true
        await sleep(500)
    }
    return false
}
async function openMenu() {
    await page.keyboard.press("Escape")
    await page.getByRole("group", { name: "Qualidade gráfica" }).waitFor()
    await sleep(400) // dialog enter transition
}
async function closeMenu() {
    await page.getByRole("button", { name: "Fechar Menu" }).click()
    await page.getByRole("dialog").waitFor({ state: "hidden" })
    await sleep(200)
}
async function choosePresetInMenu(label) {
    await openMenu()
    await page.getByRole("button", { name: label, exact: true }).click()
    await sleep(150)
    await closeMenu()
}
const save = () => writeFileSync(`${OUT}/${LABEL}.json`, JSON.stringify(evidence, null, 2))
const labels = { low: "Econômico", normal: "Normal", high: "Alto" }

const evidence = { label: LABEL, startedAt: new Date().toISOString(), url: URL, renderer: process.env.GF_NO_WEBGL ? "Canvas (--disable-webgl)" : "WebGL (SwiftShader, no GPU)", scenario: { floor: BOSS_FLOOR, team }, runs: [] }

for (const preset of PRESETS.length ? PRESETS : [null]) {
    log("measure", preset ?? "base build")
    await seed(preset)
    evidence.userAgent = await page.evaluate(() => navigator.userAgent)
    evidence.devicePixelRatio = await page.evaluate(() => window.devicePixelRatio)
    await setMonitor(true)
    await sleep(IDLE_MS)
    const idle = pick(await readPanel())
    await page.keyboard.press("Space")
    await sleep(COMBAT_MS)
    const combat = pick(await readPanel())
    await sleep(COMBAT_MS / 2)
    const combatLate = pick(await readPanel())
    evidence.runs.push({ preset: preset ?? "base", idle, combat, combatLate })
    log(JSON.stringify({ preset, idle, combat }))
    save()
}

if (HYGIENE) {
    log("hygiene: switch presets in the same run, then reload")
    await seed("normal")
    await setMonitor(true)
    await sleep(3000)
    const fresh = pick(await readPanel())
    for (let cycle = 0; cycle < 5; cycle++) {
        for (const preset of ["low", "high", "normal"]) await choosePresetInMenu(labels[preset])
    }
    await sleep(3000)
    const afterCycles = pick(await readPanel())

    await choosePresetInMenu(labels.low)
    await page.reload()
    await page.getByRole("button", { name: "Continuar" }).click()
    await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
    await sleep(3000)
    const storedAfterReload = await page.evaluate(() => localStorage.getItem("graphics-preset"))
    await openMenu()
    const pressed = await page.getByRole("button", { name: labels.low, exact: true }).getAttribute("aria-pressed")
    const canvasNote = await page.getByText("Efeitos de luz e brilho indisponíveis neste dispositivo").isVisible()
    await closeMenu()

    // Repeated fights: the shared particle emitters do not grow between rounds.
    await setMonitor(true)
    const rounds = []
    for (let round = 0; round < Number(process.env.GF_ROUNDS ?? 3); round++) {
        await page.keyboard.press("Space")
        await sleep(COMBAT_MS)
        const mid = pick(await readPanel())
        const ended = await waitForState("idle", 5 * 60 * 1000)
        await sleep(1500)
        rounds.push({ round: round + 1, mid, ended, idle: pick(await readPanel()) })
        log("round", round + 1, JSON.stringify(rounds.at(-1).idle))
    }

    evidence.hygiene = {
        fresh,
        afterFifteenSwitches: afterCycles,
        sameAsFresh: ["lights", "postFx", "particles", "tweens", "timers", "listeners"].every((key) => fresh[key] === afterCycles[key]),
        reload: { storedAfterReload, lowPressedInMenu: pressed === "true", canvasNoteVisible: canvasNote },
        rounds,
    }
}

evidence.consoleErrors = consoleErrors.slice(0, 50)
evidence.finishedAt = new Date().toISOString()
save()
log("done")
await browser.close()
