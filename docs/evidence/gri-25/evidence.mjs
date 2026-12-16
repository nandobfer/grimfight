// GRI-25 evidence run: drives the real UI in headless Chromium against the Vite dev server.
// Same seeded scene for every run: boss floor, arena torches and Dranho channelling with allies.
//
// The same in-page instrument is used for the base build and for this branch: an init script
// exposes the running Phaser game, and the measurement window listens to the game loop
// (prerender/postrender) and samples, every drawn frame, whether Dranho is channelling and how
// many Graphics commands his channel draws. The combat window only starts once the channel is
// confirmed active, and its coverage (channelling frames / drawn frames) is recorded.
//
// GF_LABEL names the run, GF_PRESETS lists the presets (empty = build without presets, used for
// the base commit), GF_NO_WEBGL forces the Canvas renderer, GF_WINDOW_MS is the measurement window.
import { chromium } from "playwright"
import { mkdirSync, writeFileSync } from "node:fs"

const URL = process.env.GF_URL ?? "http://localhost:7155/"
const OUT = process.env.GF_OUT ?? "/pw/gri25"
const LABEL = process.env.GF_LABEL ?? "run"
const PRESETS = (process.env.GF_PRESETS ?? "low,normal,high").split(",").filter(Boolean)
const CANVAS = Boolean(process.env.GF_NO_WEBGL)
const WINDOW_MS = Number(process.env.GF_WINDOW_MS ?? (CANVAS ? 6000 : 40000))
const CHANNEL_TIMEOUT_MS = Number(process.env.GF_CHANNEL_TIMEOUT_MS ?? 10 * 60 * 1000)
const HYGIENE = process.env.GF_HYGIENE !== "0" && PRESETS.length > 0
mkdirSync(OUT, { recursive: true })

const log = (...args) => console.log(new Date().toISOString(), LABEL, ...args)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const browser = await chromium.launch({
    args: ["--enable-precise-memory-info", ...(CANVAS ? ["--disable-webgl", "--disable-3d-apis"] : ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])],
})
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
// Expose the running game to the measurement (same hook for every build).
await context.addInitScript(() => {
    const install = () => {
        const Game = window.Phaser?.Game
        if (!Game || Game.prototype.__gfHooked) return false
        const step = Game.prototype.step
        Game.prototype.step = function (...args) {
            window.__gfGame = this
            return step.apply(this, args)
        }
        Game.prototype.__gfHooked = true
        return true
    }
    if (!install()) {
        const timer = setInterval(() => install() && clearInterval(timer), 5)
    }
})
const page = await context.newPage()
// WebGL through SwiftShader runs at a few frames per second: UI actions need a longer timeout.
page.setDefaultTimeout(Number(process.env.GF_TIMEOUT_MS ?? (CANVAS ? 60000 : 600000)))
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
    await page.waitForFunction(() => window.__gfGame?.scene?.getScene("Game")?.playerTeam?.getChildren?.().length > 0)
    await sleep(2000)
}

/** Scene state and the counts that matter for graphics work, read from the live scene. */
const readScene = () =>
    page.evaluate(() => {
        const scene = window.__gfGame.scene.getScene("Game")
        const list = scene.children.list
        const dranho = scene.playerTeam.getChildren().find((creature) => creature.name === "dranho")
        let emitters = 0
        let particles = 0
        for (const child of list) {
            if (typeof child.getAliveParticleCount === "function") {
                emitters += 1
                particles += child.getAliveParticleCount()
            }
        }
        return {
            state: scene.state,
            preset: localStorage.getItem("graphics-preset"),
            renderer: window.__gfGame.renderer.type === 2 ? "WebGL" : "Canvas",
            boss: scene.enemyTeam.getChildren().some((monster) => monster.boss && monster.active),
            torches: list.filter((child) => /^(fire\d+|fx-torch)$/.test(child.texture?.key ?? "")).length,
            channelling: Boolean(dranho?.channeling && dranho?.channelGraphic?.active),
            lights: scene.lights.getLightCount(),
            dynamicLights: scene.graphicsQuality?.lightBudget?.inUse ?? null,
            postFxObjects: list.filter((child) => (child.postPipelines?.length ?? 0) > 0).length,
            emitters,
            particles,
            tweens: scene.tweens.getTweens().length,
            updateListeners: scene.sys.events.listenerCount("update"),
            displayObjects: list.length,
        }
    })

/**
 * Frames drawn by the game (postrender) and page rAF in the same window. Every drawn frame is
 * classified by the scene state and by the reference scene:
 * - `combat`: frames drawn while `scene.state === "fighting"`. An interval enters only when both
 *   frames of the pair are combat frames, so frames of the preparation after the fight never mix in.
 * - `reference`: combat frames with the boss alive, the four torches on stage and Dranho's beam
 *   active; intervals again only from consecutive reference pairs.
 * - `overall`: the whole window, whatever the phase (kept for completeness, mixed phases).
 */
const measureWindow = (ms) =>
    page.evaluate(async (ms) => {
        const game = window.__gfGame
        const scene = game.scene.getScene("Game")
        const dranho = scene.playerTeam.getChildren().find((creature) => creature.name === "dranho")
        const boss = scene.enemyTeam.getChildren().find((monster) => monster.boss)
        const torches = scene.children.list.filter((child) => /^(fire\d+|fx-torch)$/.test(child.texture?.key ?? ""))
        const all = { intervals: [], renderCpu: [] }
        const combat = { intervals: [], renderCpu: [] }
        const reference = { intervals: [], renderCpu: [], commands: [] }
        let lastPost = 0
        let lastWasCombat = false
        let lastWasReference = false
        let renderStart = 0
        let drawn = 0
        let channelFrames = 0
        let idleFrames = 0
        let rafFrames = 0
        let done = false
        const onPre = () => (renderStart = performance.now())
        const onPost = () => {
            const now = performance.now()
            const interval = lastPost ? now - lastPost : null
            const cpu = now - renderStart
            lastPost = now
            drawn += 1
            if (interval !== null) all.intervals.push(interval)
            all.renderCpu.push(cpu)

            const fighting = scene.state === "fighting"
            const previousWasCombat = lastWasCombat
            lastWasCombat = fighting
            if (!fighting) idleFrames += 1
            if (fighting) {
                if (interval !== null && previousWasCombat) combat.intervals.push(interval)
                combat.renderCpu.push(cpu)
            }

            const channelling = Boolean(dranho?.channeling && dranho.channelGraphic?.active)
            if (channelling) channelFrames += 1
            const full = fighting && channelling && Boolean(boss?.active) && torches.length === 4 && torches.every((torch) => torch.active)
            const previousWasReference = lastWasReference
            lastWasReference = full
            if (!full) return
            if (interval !== null && previousWasReference) reference.intervals.push(interval)
            reference.renderCpu.push(cpu)
            reference.commands.push((dranho.channelGraphic.commandBuffer?.length ?? 0) + (dranho.channelDecorGraphic?.commandBuffer?.length ?? 0))
        }
        const raf = () => {
            rafFrames += 1
            if (!done) requestAnimationFrame(raf)
        }
        game.events.on("prerender", onPre)
        game.events.on("postrender", onPost)
        requestAnimationFrame(raf)
        const start = performance.now()
        await new Promise((resolve) => setTimeout(resolve, ms))
        done = true
        game.events.off("prerender", onPre)
        game.events.off("postrender", onPost)
        const seconds = (performance.now() - start) / 1000
        const round = (value) => (value === null ? null : Math.round(value * 100) / 100)
        const avg = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null)
        const pct = (values, p) => {
            if (!values.length) return null
            const sorted = [...values].sort((a, b) => a - b)
            return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]
        }
        const frameStats = (set) => ({
            frames: set.renderCpu.length,
            intervals: set.intervals.length,
            fpsFromIntervals: set.intervals.length ? round(1000 / avg(set.intervals)) : null,
            frameAvgMs: round(avg(set.intervals)),
            frameP95Ms: round(pct(set.intervals, 95)),
            frameP99Ms: round(pct(set.intervals, 99)),
            renderCpuAvgMs: round(avg(set.renderCpu)),
        })
        return {
            windowMs: Math.round(seconds * 1000),
            overall: { ...frameStats(all), canvasFps: round(drawn / seconds), pageRafFps: round(rafFrames / seconds), notFightingFrames: idleFrames },
            combat: frameStats(combat),
            reference: { ...frameStats(reference), channelCommandsPerFrame: round(avg(reference.commands)) },
            channelFrames,
            channelCoverage: drawn ? round(channelFrames / drawn) : 0,
        }
    }, ms)

async function waitForChannel() {
    const start = Date.now()
    while (Date.now() - start < CHANNEL_TIMEOUT_MS) {
        const scene = await readScene()
        if (scene.state !== "fighting") return { ok: false, waitedMs: Date.now() - start, reason: `state ${scene.state}` }
        if (scene.channelling) return { ok: true, waitedMs: Date.now() - start }
        await sleep(250)
    }
    return { ok: false, waitedMs: Date.now() - start, reason: "timeout" }
}

const save = () => writeFileSync(`${OUT}/${LABEL}.json`, JSON.stringify(evidence, null, 2))
const labels = { low: "Econômico", normal: "Normal", high: "Alto" }
const evidence = {
    label: LABEL,
    startedAt: new Date().toISOString(),
    url: URL,
    renderer: CANVAS ? "Canvas (--disable-webgl)" : "WebGL (SwiftShader, no GPU)",
    scenario: { floor: BOSS_FLOOR, team, windowMs: WINDOW_MS },
    runs: [],
}

for (const preset of process.env.GF_ONLY_FLASH ? [] : PRESETS.length ? PRESETS : [null]) {
    log("measure", preset ?? "base build")
    await seed(preset)
    evidence.userAgent = await page.evaluate(() => navigator.userAgent)
    evidence.display = await page.evaluate(() => ({ devicePixelRatio: window.devicePixelRatio, screen: `${screen.width}x${screen.height}`, canvases: document.querySelectorAll("canvas").length, canvasSize: (() => { const c = document.querySelector("#game-container canvas"); return c ? `${c.width}x${c.height} (css ${c.clientWidth}x${c.clientHeight})` : null })() }))

    const idleScene = await readScene()
    const idle = await measureWindow(WINDOW_MS)
    await page.keyboard.press("Space")
    const channel = await waitForChannel()
    const combatScene = await readScene()
    const combat = channel.ok ? await measureWindow(WINDOW_MS) : null
    const combatSceneAfter = await readScene()
    evidence.runs.push({ preset: preset ?? "base", idle: { scene: idleScene, frames: idle }, channel, combat: { scene: combatScene, frames: combat, sceneAfter: combatSceneAfter } })
    log(JSON.stringify(evidence.runs.at(-1)))
    save()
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

if (HYGIENE) {
    log("hygiene: switch presets in the same run, then reload")
    await seed("normal")
    const fresh = await readScene()
    for (let cycle = 0; cycle < 5; cycle++) {
        for (const preset of ["low", "high", "normal"]) await choosePresetInMenu(labels[preset])
    }
    await sleep(1500)
    const afterCycles = await readScene()

    await choosePresetInMenu(labels.low)
    await page.reload()
    await page.getByRole("button", { name: "Continuar" }).click()
    await page.waitForFunction(() => window.__gfGame?.scene?.getScene("Game")?.playerTeam?.getChildren?.().length > 0)
    await sleep(2000)
    const storedAfterReload = await page.evaluate(() => localStorage.getItem("graphics-preset"))
    await openMenu()
    const pressed = await page.getByRole("button", { name: labels.low, exact: true }).getAttribute("aria-pressed")
    const canvasNote = await page.getByText("Efeitos de luz e brilho indisponíveis neste dispositivo").isVisible()
    await closeMenu()

    // Repeated fights: the shared particle emitters do not grow between rounds.
    const rounds = []
    for (let round = 0; round < Number(process.env.GF_ROUNDS ?? 3); round++) {
        await page.keyboard.press("Space")
        await sleep(3000)
        const mid = await readScene()
        await page.waitForFunction(() => window.__gfGame.scene.getScene("Game").state === "idle", undefined, { timeout: 5 * 60 * 1000 })
        await sleep(1500)
        rounds.push({ round: round + 1, mid, idle: await readScene() })
        log("round", round + 1, JSON.stringify(rounds.at(-1).idle))
    }

    const keys = ["lights", "dynamicLights", "postFxObjects", "emitters", "particles", "tweens", "updateListeners", "displayObjects"]
    evidence.hygiene = {
        fresh,
        afterFifteenSwitches: afterCycles,
        sameAsFresh: keys.every((key) => fresh[key] === afterCycles[key]),
        reload: { storedAfterReload, lowPressedInMenu: pressed === "true", canvasNoteVisible: canvasNote },
        rounds,
    }
}

// Flash fallback (Econômico or Canvas): the white ring must actually be drawn on the canvas.
// Compares the pixels around the unit before and during the flash: a pixel counts when it became
// light (all channels high) and gained brightness. Software WebGL blends a little below pure white.
if (PRESETS.includes("low")) {
    await seed("low")
    evidence.flashCheck = await page.evaluate(async () => {
        const game = window.__gfGame
        const scene = game.scene.getScene("Game")
        const unit = scene.playerTeam.getChildren()[0]
        const box = { x: Math.round(unit.x - 48), y: Math.round(unit.y - 72), w: 96, h: 112 }
        const pixels = () =>
            new Promise((resolve) =>
                game.renderer.snapshotArea(box.x, box.y, box.w, box.h, (image) => {
                    const canvas = document.createElement("canvas")
                    canvas.width = box.w
                    canvas.height = box.h
                    const context = canvas.getContext("2d")
                    context.drawImage(image, 0, 0)
                    resolve(context.getImageData(0, 0, box.w, box.h).data)
                })
            )
        const before = await pixels()
        unit.glowTemporarily(0xffffff, 2, 4000)
        await new Promise((resolve) => setTimeout(resolve, 300))
        const during = await pixels()
        let lit = 0
        for (let index = 0; index < during.length; index += 4) {
            const now = Math.min(during[index], during[index + 1], during[index + 2])
            const was = Math.min(before[index], before[index + 1], before[index + 2])
            if (now >= 200 && now - was >= 60) lit += 1
        }
        return {
            unit: unit.name,
            renderer: game.renderer.type === 2 ? "WebGL" : "Canvas",
            pixelsLitByFlash: lit,
            visible: lit >= 40,
            postFxAttached: (unit.postPipelines?.length ?? 0) > 0,
        }
    })
    log("flash check", JSON.stringify(evidence.flashCheck))
    await page.screenshot({ path: `${OUT}/${LABEL}-flash.png` })
}

evidence.consoleErrors = consoleErrors.slice(0, 50)
evidence.finishedAt = new Date().toISOString()
save()
log("done")
await browser.close()
