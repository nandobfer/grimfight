// GRI-67 evidence: Melo, the second LPC spellcaster migrated to the rig atlas (after Megumin, through
// the shared LpcSpellcasterCharacter class), in /preview and in real fights, next to the migrated
// creatures (Dranho, Iago, Megumin, Zombie, Skeleton) and to creatures that keep their legacy visuals
// (Banguela, an LPC spellcaster with the same rows that is not migrated, and Fandral).
//
//   GF_URL=http://127.0.0.1:7156/ GF_OUT=<dir> node melo-check.mjs
//
// Adapted from docs/evidence/gri-65/chichi-check.mjs (left untouched: it documents GRI-65). Runs
// against the Vite dev server of this branch and imports the game registries from it (/src/...).
//
// 1. Preview: /preview/creature-melo (legacy LPC | atlas) and /preview/creature-pilotos (every
//    rig atlas side by side). Captures, frame stepping, realign and impact, missing-frame check.
// 2. Load: Melo's legacy sheet and atlas N times in a probe scene of the running game.
// 3. Battle (atlas): Melo with migrated and legacy creatures. Texture, initial frame, size,
//    origin, body, depth, animations, repeats, a controlled attack of each variant, Melo's own
//    attack choice (alternating atlas variants, Holybolt from Melo on the impact frame) and the
//    Healing Prayer through the combat flow (the three lowest-share allies, a HolyHeal on each).
// 4. Battle cost: 6 Melos with the atlas and with the legacy sheet (debug menu switch).
// 5. Reversal: the debug menu switches Melo to his legacy sheet and back; the saved run
//    (localStorage run keys) and the hydrated run (floor, gold, lives, team) must not change, the
//    portrait follows the sprite, and the other migrated creatures keep their atlas.
import { chromium } from "playwright"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import os from "node:os"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const OUT = process.env.GF_OUT ?? dirname(fileURLToPath(import.meta.url))
const LOAD_RUNS = Number(process.env.GF_LOAD_RUNS ?? 7)
const COST_SECONDS = Number(process.env.GF_COST_SECONDS ?? 20)
const COPIES = Number(process.env.GF_COPIES ?? 6)
/** Minimum frames of one contiguous reference segment for a cost sample to count. */
const MIN_COST_FRAMES = Number(process.env.GF_MIN_COST_FRAMES ?? 60)
/** Arcade body of every creature at base scale: the full 64x64 frame, no offset. */
const EXPECTED_BODY = "64x64@0,0"
/** Committed assets of the checkout the dev server serves (run-in-docker.sh mounts it at /work). */
const ASSETS = process.env.GF_ASSETS ?? "/work/public/assets"
const ATLAS_FILES = { texture: "spritesheets/characters/melo-rig.png", json: "spritesheets/characters/melo-rig.json", legacy: "spritesheets/characters/melo.png", rigPortrait: "portraits/melo-rig.webp", legacyPortrait: "portraits/melo.webp" }
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")
/** The files this evidence measured, by hash: a later export with other bytes makes it stale. */
const ASSET_HASHES = Object.fromEntries(Object.entries(ATLAS_FILES).map(([key, file]) => [key, existsSync(join(ASSETS, file)) ? sha256(readFileSync(join(ASSETS, file))) : null]))
const ATLAS_PAGE = (() => {
    try {
        const { w, h } = JSON.parse(readFileSync(join(ASSETS, ATLAS_FILES.json), "utf8")).meta.size
        return `${w}x${h}`
    } catch {
        return null
    }
})()
/** Headless simulation step of the in-page checks (ms), for the timing tolerance checked here. */
const STEP_MS_NODE = 1000 / 60
mkdirSync(OUT, { recursive: true })

/** Migrated creatures the battle and shared-resource checks build (the pilots view reads its list from the served manifest). */
const MIGRATED = [
    { name: "dranho", kind: "character", legacy: { path: "spritesheets/characters/dranho.svg", layout: "svg" } },
    { name: "iago", kind: "character", legacy: { path: "spritesheets/characters/iago.svg", layout: "svg" } },
    { name: "zombie", kind: "monster", legacy: { path: "spritesheets/monsters/zombie.png", layout: "lpc" } },
    { name: "skeleton", kind: "monster", legacy: { path: "spritesheets/monsters/skeleton.png", layout: "lpc" } },
    { name: "megumin", kind: "character", legacy: { path: "spritesheets/characters/megumin.png", layout: "lpc" } },
    { name: "melo", kind: "character", legacy: { path: "spritesheets/characters/melo.png", layout: "lpc" } },
]
/** The creature this change migrates. */
const MELO = MIGRATED.find((creature) => creature.name === "melo")
const PILOTS = [MELO]
const LEGACY_KEY = "legacy-creature-visuals"
const RUN_KEYS = ["progress", "characters", "bench", "store", "runjournal"]

let stage = "start"
const log = (...args) => {
    stage = args.join(" ")
    console.log(new Date().toISOString(), ...args)
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b)
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null
}
const percentile = (values, p) => {
    const sorted = [...values].sort((a, b) => a - b)
    return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : null
}
const round = (value, digits = 2) => (value == null ? null : Math.round(value * 10 ** digits) / 10 ** digits)

const browser = await chromium.launch({ executablePath: process.env.GF_CHROME || undefined, args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
const problems = []
const evidence = {
    url: URL,
    checkedAt: new Date().toISOString(),
    assets: { files: ATLAS_FILES, sha256: ASSET_HASHES, atlasPage: ATLAS_PAGE },
    environment: { platform: `${os.type()} ${os.release()}`, cpus: os.cpus().length, cpu: os.cpus()[0]?.model, browser: `chromium ${browser.version()}`, viewport: "1600x1000", renderer: "WebGL (SwiftShader, headless)" },
}

/** The pilots view at 2x is wider than the game viewport: the preview gets a wider window. */
const previewContext = await browser.newContext({ viewport: { width: 2200, height: 1100 } })

async function openPage(target = context) {
    const page = await target.newPage()
    page.on("pageerror", (error) => problems.push(`pageerror (${stage}): ${error}${process.env.GF_STACK ? `\n${error.stack}` : ""}`))
    page.on("console", (message) => {
        const severe = message.type() === "error" || message.type() === "warning"
        if (severe && /Frame missing|already in use|Failed to process file|not found|__MISSING|texture|atlas|frame|Missing creature animation/i.test(message.text())) problems.push(`console ${message.type()}: ${message.text()}`)
    })
    page.on("response", (response) => {
        if (response.status() >= 400) problems.push(`HTTP ${response.status()} ${response.url()}`)
    })
    await page.addInitScript(() => {
        const games = []
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true, enumerable: true })
                if (this.textures && this.anims && this.scene) games.push(this)
            },
        })
        Object.defineProperty(window, "__gri67Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
    })
    return page
}

async function startNewRun(page) {
    await page.goto(URL)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await waitGame(page)
}

async function waitGame(page) {
    await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
    await page.waitForFunction(() => window.__gri67Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(1500)
}

// ---------------------------------------------------------------------------------------------
// 1. Preview
// ---------------------------------------------------------------------------------------------
/**
 * Captures the whole compare grid. The canvas only covers the visible region of the grid: the preview
 * container (`preview-compare-scroll`) scrolls the grid and the canvas follows it with its camera
 * (`PreviewPhaserCanvas`). Since the catalog grew past `PREVIEW_MAX_CANVAS_SIZE`, the grid is wider
 * than the canvas and the canvas wider/taller than the window, so the capture has two levels: the
 * container is scrolled over the grid one canvas at a time, and for each position the page is
 * scrolled over the canvas one window at a time. Each visible region is saved as
 * `<name>-part<n>.png` with its grid offset; the parts must cover every grid pixel, and
 * `docs/evidence/gri-67/stitch-captures.mjs` stitches them into `<name>.webp`.
 */
async function captureCanvas(page, name) {
    const canvas = page.locator("canvas").first()
    const container = page.getByTestId("preview-compare-scroll")
    // The parts are taken over several hundred ms: every sprite must stay paused on the same frame.
    const frames = () =>
        page.evaluate(() =>
            window.__gri67Game.scene
                .getScenes(true)[0]
                .children.list.filter((object) => object.type === "Sprite")
                .map((sprite) => `${sprite.anims.currentAnim?.key}:${sprite.anims.currentFrame?.index}:${sprite.anims.isPaused}`)
                .join("|")
        )
    const framesBefore = await frames()
    if (/:false(\||$)/.test(framesBefore)) problems.push(`capture ${name}: sprites still playing while the parts are captured`)
    const grid = await container.evaluate((element) => ({ width: element.scrollWidth, height: element.scrollHeight }))
    // The part of the canvas the window really shows: the canvas clipped by every overflow ancestor
    // (the preview page clips the scroll container) and by the window, in canvas pixels.
    const visibleRegion = () =>
        canvas.evaluate((element) => {
            const rect = element.getBoundingClientRect()
            let left = Math.max(rect.left, 0)
            let top = Math.max(rect.top, 0)
            let right = Math.min(rect.right, window.innerWidth)
            let bottom = Math.min(rect.bottom, window.innerHeight)
            for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
                const style = getComputedStyle(node)
                if (style.overflowX === "visible" && style.overflowY === "visible") continue
                const box = node.getBoundingClientRect()
                left = Math.max(left, box.left + node.clientLeft)
                top = Math.max(top, box.top + node.clientTop)
                right = Math.min(right, box.left + node.clientLeft + node.clientWidth)
                bottom = Math.min(bottom, box.top + node.clientTop + node.clientHeight)
            }
            const offsetX = Math.max(0, Math.ceil(left - rect.left))
            const offsetY = Math.max(0, Math.ceil(top - rect.top))
            return {
                clip: { x: rect.left + offsetX, y: rect.top + offsetY, width: Math.floor(right - rect.left - offsetX), height: Math.floor(bottom - rect.top - offsetY) },
                offset: { x: offsetX, y: offsetY },
            }
        })
    const scrollContainer = async (x, y) => {
        await container.evaluate((element, { x, y }) => {
            element.scrollLeft = x
            element.scrollTop = y
            element.dispatchEvent(new Event("scroll"))
        }, { x, y })
        await sleep(300)
        return container.evaluate((element) => ({ x: element.scrollLeft, y: element.scrollTop }))
    }
    const parts = []
    await scrollContainer(0, 0)
    // The page clips the scroll container (overflow hidden), so part of it is never on screen and
    // its scroll range cannot reach the grid's far edge. For the capture only, the container is sized
    // to the region the window shows; the preview resizes its canvas to it (ResizeObserver).
    const shown = await visibleRegion()
    await container.evaluate((element, { width, height }) => {
        element.dataset.captureStyle = element.getAttribute("style") ?? ""
        element.style.width = `${width}px`
        element.style.height = `${height}px`
        element.style.maxWidth = `${width}px`
        element.style.maxHeight = `${height}px`
    }, { width: shown.clip.width, height: shown.clip.height })
    await sleep(800)
    const sized = await container.evaluate((element) => ({ width: element.scrollWidth, height: element.scrollHeight }))
    grid.width = sized.width
    grid.height = sized.height
    const first = await visibleRegion()
    // Container steps of one visible region, so consecutive parts touch (the last one is clamped).
    const steps = (total, view) => {
        const result = []
        for (let at = 0; ; at += view) {
            result.push(Math.max(0, Math.min(at, total - view)))
            if (at + view >= total) break
        }
        return [...new Set(result)]
    }
    for (const y of steps(grid.height, first.clip.height)) {
        for (const x of steps(grid.width, first.clip.width)) {
            const scroll = await scrollContainer(x, y)
            const region = await visibleRegion()
            if (region.clip.width <= 0 || region.clip.height <= 0) throw new Error(`capture ${name}: empty region at grid ${x},${y}`)
            const file = `${name}-part${parts.length + 1}.png`
            await page.screenshot({ path: join(OUT, file), clip: region.clip, timeout: 120000 })
            parts.push({ file, x: scroll.x + region.offset.x, y: scroll.y + region.offset.y, width: region.clip.width, height: region.clip.height })
            if (process.env.GF_DEBUG_CAPTURE) console.log(name, JSON.stringify({ container: scroll, part: parts.at(-1) }))
        }
    }
    await container.evaluate((element) => {
        element.setAttribute("style", element.dataset.captureStyle ?? "")
        delete element.dataset.captureStyle
        element.scrollLeft = 0
        element.scrollTop = 0
        element.dispatchEvent(new Event("scroll"))
        window.scrollTo(0, 0)
    })
    if ((await frames()) !== framesBefore) problems.push(`capture ${name}: a sprite changed frame between the first and the last part`)
    // Every grid pixel lies in some part.
    const uncovered = []
    for (let y = 0; y < grid.height; y += 4) for (let x = 0; x < grid.width; x += 4) if (!parts.some((part) => x >= part.x && x < part.x + part.width && y >= part.y && y < part.y + part.height)) uncovered.push(`${x},${y}`)
    if (uncovered.length) problems.push(`capture ${name}: ${uncovered.length} sampled grid points outside every part (first ${uncovered[0]})`)
    return { name, canvas: { width: grid.width, height: grid.height }, parts, covered: uncovered.length === 0 }
}

async function previewChecks() {
    const page = await openPage(previewContext)
    const result = {}
    const activeScene = () => page.waitForFunction(() => window.__gri67Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri67Game.scene.getScenes(true)[0]
            return scene.children.list
                .filter((object) => object.type === "Sprite")
                .map((sprite) => ({
                    texture: sprite.texture.key,
                    key: sprite.anims.currentAnim?.key,
                    frame: sprite.anims.currentFrame?.index,
                    total: sprite.anims.getTotalFrames(),
                    paused: sprite.anims.isPaused,
                    allPresent: !!sprite.anims.currentAnim && sprite.anims.currentAnim.frames.every((frame) => sprite.texture.has(frame.textureFrame)),
                }))
        })
    const impactLabels = () =>
        page.evaluate(() => {
            const scene = window.__gri67Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length
        })

    const views = [...PILOTS.map((pilot) => pilot.name), "pilotos"].filter((view) => !process.env.GF_PREVIEW_VIEWS || process.env.GF_PREVIEW_VIEWS.split(",").includes(view))
    for (const view of views) {
        log("preview", view)
        await page.goto(new globalThis.URL(`/preview/creature-${view}`, URL).href)
        await activeScene()
        await sleep(1200)
        const shots = []
        // The pilots view lists every atlas of the catalog: at 4x its canvas passes the framebuffer
        // size of the headless software renderer (SwiftShader), so it is captured at 1x and 2x.
        const zooms = view === "pilotos" ? ["1x (escala real)", "2x"] : ["1x (escala real)", "2x", "4x"]
        for (const zoom of zooms) {
            log("preview", view, zoom)
            await page.getByRole("button", { name: zoom, exact: true }).click()
            await activeScene()
            await sleep(1000)
            // One frame across all parts: realign (which pauses every sprite on frame 1), capture, resume.
            await page.getByRole("button", { name: "Alinhar no início" }).click()
            await sleep(300)
            shots.push(await captureCanvas(page, `preview-${view}-${zoom.split(" ")[0]}`))
            await page.getByRole("button", { name: "Tocar" }).click()
        }
        await page.getByRole("button", { name: "2x", exact: true }).click()
        await activeScene()
        await sleep(600)
        const all = await sprites()
        const legacy = all.filter((sprite) => sprite.texture.includes("preview-compare-legacy-"))
        const atlas = all.filter((sprite) => sprite.texture.includes("preview-compare-atlas-"))
        for (const sprite of all) if (!sprite.allPresent) problems.push(`preview ${view}: ${sprite.key} has missing frames`)

        log("preview", view, "stepping")
        await page.getByRole("button", { name: "Pausar" }).click()
        const stepped = []
        for (let step = 0; step < 6; step++) {
            stepped.push((await sprites()).filter((sprite) => sprite.key?.endsWith("-attacking1-down")).map((sprite) => `${sprite.frame}/${sprite.total}`))
            if (step === 3) {
                shots.push(await captureCanvas(page, `preview-${view}-stepped`))
            }
            await page.getByRole("button", { name: "Próximo quadro" }).click()
            await sleep(120)
        }
        if (new Set(stepped.map((frames) => frames.join())).size < 2) problems.push(`preview ${view}: stepping did not advance the paused animations`)

        await page.getByRole("button", { name: "Alinhar no início" }).click()
        await sleep(150)
        const aligned = await sprites()
        if (aligned.some((sprite) => sprite.frame !== 1 || !sprite.paused)) problems.push(`preview ${view}: not every sprite realigned (paused) on frame 1`)
        await page.getByRole("button", { name: "Ir ao impacto" }).click()
        await sleep(150)
        const attackSprites = (await sprites()).filter((sprite) => /-attacking[12]-/.test(sprite.key ?? "")).length
        const onImpact = await impactLabels()
        if (onImpact !== attackSprites) problems.push(`preview ${view}: ${onImpact} of ${attackSprites} attack sprites on their impact frame`)
        if (view !== "pilotos") {
            // Legacy side: both attacks play exactly the spellcast row the class plays (meta.legacy.attacks)
            // and casting exactly the shoot row it extracts (meta.legacy.casting), in every direction.
            // The expected frames come from the same helper the game uses (spritesheetDirectionFrames,
            // absolute sheet indices per direction column), the cadence from the LPC row rate.
            const legacyRows = await page.evaluate(async () => {
                const { LPC_SPELLCASTER_ATTACK, LPC_SPELLCASTER_CASTING } = await import("/src/game/creature/visual/LpcSpellcasterLayout.ts")
                const { spritesheetDirectionFrames } = await import("/src/game/creature/visual/LegacyAttackSheets.ts")
                const { LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW, lpcSpritesheetFrameRate } = await import("/src/game/creature/visual/LpcSpritesheetLayout.ts")
                const directions = ["up", "left", "down", "right"]
                const contracts = { attacking1: LPC_SPELLCASTER_ATTACK, attacking2: LPC_SPELLCASTER_ATTACK, casting: LPC_SPELLCASTER_CASTING }
                const scene = window.__gri67Game.scene.getScenes(true)[0]
                return scene.children.list
                    .filter((object) => object.type === "Sprite" && object.texture.key.includes("preview-compare-legacy-") && /-(attacking[12]|casting)-/.test(object.anims.currentAnim?.key ?? ""))
                    .map((sprite) => {
                        const animation = sprite.anims.currentAnim
                        const [, action, direction] = /-(attacking[12]|casting)-(up|left|down|right)$/.exec(animation.key)
                        const contract = contracts[action]
                        const { start, end } = spritesheetDirectionFrames(contract.startingFrame, contract.usedFramesPerRow, LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW, directions.indexOf(direction))
                        return {
                            key: animation.key,
                            action,
                            frames: animation.frames.map((frame) => Number(frame.textureFrame)),
                            expected: Array.from({ length: end - start + 1 }, (_, index) => start + index),
                            frame: sprite.anims.currentFrame?.index,
                            impactFrame: contract.impactFrame,
                            frameRate: animation.frameRate,
                            expectedFrameRate: action === "casting" ? lpcSpritesheetFrameRate(contract.usedFramesPerRow) : undefined,
                        }
                    })
            })
            for (const row of legacyRows) {
                if (JSON.stringify(row.frames) !== JSON.stringify(row.expected)) problems.push(`preview ${view}: legacy ${row.key} plays frames ${row.frames}, contract ${row.expected}`)
                if (row.action !== "casting" && row.frame !== row.impactFrame) problems.push(`preview ${view}: legacy ${row.key} on frame ${row.frame} at "Ir ao impacto", contract impact ${row.impactFrame}`)
                if (row.action === "casting" && Math.abs(row.frameRate - row.expectedFrameRate) > 1e-9) problems.push(`preview ${view}: legacy ${row.key} at ${row.frameRate} fps, the class extracts it at ${row.expectedFrameRate}`)
            }
            const count = (action) => legacyRows.filter((row) => row.action === action).length
            if (count("attacking1") !== 4 || count("attacking2") !== 4 || count("casting") !== 4) problems.push(`preview ${view}: legacy attack/casting sprites ${count("attacking1")}/${count("attacking2")}/${count("casting")}, expected 4 directions each`)
            result.legacyRows = legacyRows
        }
        shots.push(await captureCanvas(page, `preview-${view}-impact`))

        result[view] = { shots, animations: { legacy: legacy.length, atlas: atlas.length }, stepped, attackSpritesOnImpact: `${onImpact}/${attackSprites}` }
        if (view === "pilotos") {
            // The collective route lists every rig atlas of the served manifest (the catalog grows as
            // creatures migrate): each one must show the five actions in the four directions, and
            // Melo's column must be there.
            const byCreature = new Map()
            for (const sprite of atlas) {
                const match = /^preview-compare-atlas-(.+)-(idle|walking|attacking1|attacking2|casting)-(up|left|down|right)$/.exec(sprite.key ?? "")
                if (!match || sprite.texture !== `preview-compare-atlas-${match[1]}`) {
                    problems.push(`preview pilotos: unexpected atlas animation ${sprite.key} on ${sprite.texture}`)
                    continue
                }
                const cells = byCreature.get(match[1]) ?? new Set()
                cells.add(`${match[2]}-${match[3]}`)
                byCreature.set(match[1], cells)
            }
            // Expected list from the served manifest (the same module the preview route reads), not
            // from the sprites: a creature in the manifest that the route fails to draw is reported.
            const expected = await page.evaluate(async () => {
                const { findPreviewAsset } = await import("/src/preview/previewAssets.ts")
                return (findPreviewAsset("creature", "pilotos")?.pilots ?? []).map((pilot) => pilot.name).sort()
            })
            if (!expected.includes(MELO.name)) problems.push(`preview pilotos: ${MELO.name} is not in the served manifest`)
            for (const name of expected) {
                const cells = byCreature.get(name)?.size ?? 0
                if (cells !== 20) problems.push(`preview pilotos: ${name} shows ${cells} of 20 action/direction cells`)
            }
            for (const name of byCreature.keys()) if (!expected.includes(name)) problems.push(`preview pilotos: ${name} is drawn but not in the served manifest`)
            if (atlas.length !== expected.length * 20 || legacy.length !== 0) problems.push(`preview pilotos: expected 0 legacy + ${expected.length * 20} atlas animations, got ${legacy.length} + ${atlas.length}`)
            result.pilotosExpected = expected
            result.pilotosCreatures = [...byCreature.keys()].sort()
            result.pilotosMeloCells = byCreature.get(MELO.name)?.size ?? 0
        } else {
            // Melo's legacy side declares the shoot row as casting: 5 actions x 4 directions on both sides.
            if (atlas.length !== 20 || legacy.length !== 20) problems.push(`preview ${view}: expected 20 legacy + 20 atlas animations, got ${legacy.length} + ${atlas.length}`)
        }
    }
    await page.close()
    return result
}

// ---------------------------------------------------------------------------------------------
// 2. Load time and texture page per visual
// ---------------------------------------------------------------------------------------------
/**
 * Each sample runs the game's own visual definition (`migratedCreatureVisual`, atlas or legacy):
 * its `preload` issues every loader call the game makes (the atlas also loads its JSON a second
 * time as animation data). Keys get a probe prefix and URLs a cache-busting query, so every run
 * downloads again and never touches the game's textures. A sample ends on the loader `complete`
 * (every file of the definition loaded and processed) and only counts when the creature could
 * animate: the texture is there and, for an atlas, its animation data is in the JSON cache.
 */
async function loadChecks() {
    log("load")
    const page = await openPage()
    await startNewRun(page)
    const result = await page.evaluate(
        async ({ pilots, runs }) => {
            const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
            const game = window.__gri67Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri67-probe-${pilot.name}-${kind}-${run}`
                    const scene = game.scene.add(probe, {}, true)
                    // Same loader path as the Preloader: the definitions use paths relative to /assets.
                    scene.load.setPath("assets")
                    const bust = `gri67probe=${run}-${Date.now()}`
                    const probeKey = (key) => `${probe}:${key}`
                    const busted = (value) => (typeof value === "string" && value.includes("spritesheets/") ? `${value}${value.includes("?") ? "&" : "?"}${bust}` : value)
                    const calls = []
                    const urls = []
                    const load = new Proxy(scene.load, {
                        get(target, property) {
                            const value = Reflect.get(target, property)
                            if (typeof value !== "function") return value
                            return (key, ...rest) => {
                                calls.push(String(property))
                                for (const argument of rest) if (typeof argument === "string" && argument.includes("spritesheets/")) urls.push(argument)
                                return value.call(target, probeKey(key), ...rest.map(busted))
                            }
                        },
                    })
                    const visual = migratedCreatureVisual(pilot.name, kind === "legacy" ? new Set([pilot.name]) : new Set())
                    scene.load.once("complete", () => {
                        const elapsed = performance.now() - started
                        const texture = game.textures.exists(probeKey(visual.textureKey)) ? game.textures.get(probeKey(visual.textureKey)) : null
                        const source = texture?.source?.[0]
                        const animationData = kind === "atlas" ? scene.cache.json.get(probeKey(`${visual.textureKey}-atlas-data`)) : null
                        const ready = Boolean(source) && (kind !== "atlas" || Boolean(animationData?.animations && Object.keys(animationData.animations).length))
                        game.scene.stop(probe)
                        resolve({ ms: elapsed, page: source ? { width: source.width, height: source.height } : null, ready, calls, urls })
                    })
                    visual.preload({ load })
                    const started = performance.now()
                    scene.load.start()
                })
            const rows = []
            for (const pilot of pilots) {
                for (const kind of ["legacy", "atlas"]) {
                    const samples = []
                    let last = null
                    let notReady = 0
                    for (let run = 0; run < runs; run++) {
                        last = await loadOnce(pilot, kind, run)
                        if (last.ready) samples.push(last.ms)
                        else notReady += 1
                    }
                    // The bytes the dev server served for those files, hashed like the committed ones.
                    const files = {}
                    for (const url of new Set(last.urls)) {
                        const bytes = await (await fetch(`/assets/${url}`, { cache: "no-store" })).arrayBuffer()
                        const digest = await crypto.subtle.digest("SHA-256", bytes)
                        files[url.split("?")[0]] = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
                    }
                    rows.push({ creature: pilot.name, visual: kind, layout: kind === "legacy" ? pilot.legacy.layout : "atlas", loaderCalls: last.calls, samples, notReady, page: last.page, files })
                }
            }
            return rows
        },
        { pilots: PILOTS, runs: LOAD_RUNS }
    )
    await page.close()
    for (const row of result) {
        if (row.notReady > 0 || row.samples.length !== LOAD_RUNS) problems.push(`load ${row.creature} ${row.visual}: ${row.notReady} of ${LOAD_RUNS} loads ended without the data to animate`)
        const expected = row.visual === "atlas" ? { [ATLAS_FILES.texture]: ASSET_HASHES.texture, [ATLAS_FILES.json]: ASSET_HASHES.json } : { [ATLAS_FILES.legacy]: ASSET_HASHES.legacy }
        if (JSON.stringify(row.files) !== JSON.stringify(expected)) problems.push(`load ${row.creature} ${row.visual}: measured files ${JSON.stringify(row.files)}, committed ${JSON.stringify(expected)}`)
        if (row.visual === "atlas" && row.page && `${row.page.width}x${row.page.height}` !== ATLAS_PAGE) problems.push(`load ${row.creature} atlas: page ${row.page.width}x${row.page.height}, committed atlas ${ATLAS_PAGE}`)
        if (row.visual === "atlas" && !(row.loaderCalls.includes("atlas") && row.loaderCalls.includes("json"))) problems.push(`load ${row.creature} atlas: the game definition did not load the atlas and its animation data (${row.loaderCalls})`)
    }
    return result.map((row) => ({
        ...row,
        samples: row.samples.map((value) => round(value, 1)),
        medianMs: round(median(row.samples), 1),
        rgbaBytes: row.page ? row.page.width * row.page.height * 4 : null,
    }))
}

// ---------------------------------------------------------------------------------------------
// 3. Battle with pilots and legacy creatures (atlas)
// ---------------------------------------------------------------------------------------------
/** Installs in the page a helper that builds a fixed roster from the game registries. */
async function installRoster(page) {
    await page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        window.__gri67Roster = (players, enemies) => {
            const scene = window.__gri67Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) {
                scene.playerTeam.remove(creature, true, true)
            }
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri67-${name}-${index}`)
                // At most two copies per level: three equal units would merge into a higher level.
                copies[name] = (copies[name] ?? 0) + 1
                character.levelUpTo(Math.ceil(copies[name] / 2))
                scene.playerTeam.add(character)
                character.refreshStats()
                character.body.reset(width * (0.2 + 0.6 * ((index % 6) / 5)), height * (0.72 + 0.08 * Math.floor(index / 6)))
            })
            enemies.forEach((name, index) => {
                const monster = MonsterRegistry.create(name, scene)
                scene.enemyTeam.add(monster)
                monster.refreshStats()
                monster.body.reset(width * (0.2 + 0.6 * ((index % 6) / 5)), height * (0.25 - 0.08 * Math.floor(index / 6)))
            })
            return { players: scene.playerTeam.getChildren().length, enemies: scene.enemyTeam.getChildren().length }
        }
    })
}

const describeUnits = () => {
    const game = window.__gri67Game
    const scene = game.scene.getScene("Game")
    return [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].map((creature) => ({
        name: creature.name,
        texture: creature.texture.key,
        frame: creature.frame.name,
        size: `${creature.width}x${creature.height}`,
        origin: `${creature.originX},${creature.originY}`,
        body: creature.body ? `${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}` : null,
    }))
}

/** Starts the round like the player (Space on the canvas); falls back to the same scene request. */
async function startFight(page) {
    await page.mouse.click(5, 995)
    await page.keyboard.press("Space")
    const started = await page
        .waitForFunction(() => window.__gri67Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri67Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri67Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    // Melo and the other migrated creatures (Megumin shares his class contract) with legacy ones
    // (Banguela: LPC spellcaster with the same rows; Fandral: SVG; LPC skeleton variants).
    const players = ["melo", "megumin", "dranho", "iago", "banguela", "fandral"]
    const enemies = ["skeleton", "skeleton", "skeleton", "zombie", "armored_skeleton", "skeleton_necromancer"]
    await page.evaluate(({ players, enemies }) => window.__gri67Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resources = await page.evaluate((names) => {
        const game = window.__gri67Game
        return Object.fromEntries(
            names.map((name) => {
                const texture = game.textures.get(name)
                const source = texture?.source?.[0]
                return [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, page: source ? `${source.width}x${source.height}` : null, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]
            })
        )
    }, MIGRATED.map((pilot) => pilot.name))

    // More copies of every migrated creature must not add textures or animation definitions.
    log("battle", "repeats")
    await page.evaluate(({ players, enemies }) => window.__gri67Roster([...players, "melo", "megumin", "iago", "dranho"], [...enemies, "skeleton", "skeleton", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await page.evaluate((names) => {
        const game = window.__gri67Game
        return Object.fromEntries(names.map((name) => [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]))
    }, MIGRATED.map((pilot) => pilot.name))
    for (const pilot of MIGRATED) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify({ textures: resources[pilot.name].textures, animations: resources[pilot.name].animations })) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    await page.evaluate(({ players, enemies }) => window.__gri67Roster(players, enemies), { players, enemies })

    // Controlled attacks: both variants of Melo (and of the skeleton against her) through the game's own attack path.
    log("battle", "attacks")
    const attacks = await page.evaluate(() => {
        const game = window.__gri67Game
        const scene = game.scene.getScene("Game")
        const melo = scene.playerTeam.getChildren().find((creature) => creature.name === "melo")
        const skeleton = scene.enemyTeam.getChildren().find((creature) => creature.name === "skeleton")
        const results = []
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const [attacker, target] of [[melo, skeleton], [skeleton, melo]]) {
                const original = { getAttackingAnimation: attacker.getAttackingAnimation, landAttack: attacker.landAttack, target: attacker.target }
                for (const variant of ["attacking1", "attacking2"]) {
                    let elapsed = 0
                    let landed = null
                    let lands = 0
                    attacker.getAttackingAnimation = () => variant
                    attacker.landAttack = function () {
                        lands += 1
                        landed ??= { ms: Math.round(elapsed), frame: this.anims.currentFrame?.index, frames: this.anims.getTotalFrames(), key: this.anims.currentAnim?.key }
                    }
                    attacker.target = target
                    attacker.attacking = false
                    attacker.startAttack()
                    const started = attacker.attacking
                    while (attacker.attacking && elapsed < 10000) {
                        time += 1000 / 60
                        elapsed += 1000 / 60
                        game.headlessStep(time, 1000 / 60)
                    }
                    results.push({
                        creature: attacker.name,
                        variant,
                        started,
                        configuredImpact: attacker.getAttackAnimationImpactFrame(variant),
                        landed,
                        lands,
                        durationMs: Math.round(elapsed),
                        expectedMs: Math.round(1000 / attacker.getAttackingSpeed()),
                    })
                }
                Object.assign(attacker, original)
                attacker.attacking = false
                attacker.idle?.()
            }
        } finally {
            game.loop.wake()
        }
        return results
    })
    for (const attack of attacks) {
        if (!attack.started || attack.lands !== 1) problems.push(`attack ${attack.creature} ${attack.variant}: impact callback did not fire exactly once`)
        else if (attack.landed.frame !== attack.configuredImpact) problems.push(`attack ${attack.creature} ${attack.variant}: landed on frame ${attack.landed.frame}, configured ${attack.configuredImpact}`)
        if (Math.abs(attack.durationMs - attack.expectedMs) > 2 * (1000 / 60)) problems.push(`attack ${attack.creature} ${attack.variant}: lasted ${attack.durationMs} ms, expected ${attack.expectedMs}`)
    }

    // Melo's own attack choice (no override): the atlas variants alternate per unit, and each
    // Holybolt leaves from Melo on the impact frame the atlas declares, without Phaser.Math.RND.
    log("battle", "attack choice")
    const choice = await page.evaluate(async () => {
        const { Holybolt } = await import("/src/game/objects/Projectile/Holybolt.ts")
        const game = window.__gri67Game
        const scene = game.scene.getScene("Game")
        const melo = scene.playerTeam.getChildren().find((creature) => creature.name === "melo" && creature.active)
        const target = scene.enemyTeam.getChildren().find((creature) => creature.active)
        const fired = []
        const originalFire = Holybolt.prototype.fire
        Holybolt.prototype.fire = function (...args) {
            fired.push({ at: { x: this.x, y: this.y }, from: { x: melo.x, y: melo.y }, frame: melo.anims.currentFrame?.index, key: melo.anims.currentAnim?.key })
            return originalFire.apply(this, args)
        }
        const rnd = { pick: Phaser.Math.RND.pick, weightedPick: Phaser.Math.RND.weightedPick }
        let draws = 0
        Phaser.Math.RND.pick = function (...args) { draws += 1; return rnd.pick.apply(this, args) }
        Phaser.Math.RND.weightedPick = function (...args) { draws += 1; return rnd.weightedPick.apply(this, args) }
        const attacks = []
        game.loop.sleep()
        let time = performance.now()
        try {
            for (let attack = 0; attack < 4; attack++) {
                melo.target = target
                melo.attacking = false
                const before = draws
                melo.startAttack()
                const key = melo.anims.currentAnim?.key
                let guard = 0
                while (melo.attacking && guard++ < 600) {
                    time += 1000 / 60
                    game.headlessStep(time, 1000 / 60)
                }
                attacks.push({ key, impact: melo.getAttackAnimationImpactFrame(key?.split("-")[1]), drawsDuringAttack: draws - before })
            }
        } finally {
            game.loop.wake()
            Holybolt.prototype.fire = originalFire
            Object.assign(Phaser.Math.RND, rnd)
        }
        return { attacks, fired, state: scene.state, meloActive: melo.active, targetActive: target?.active ?? false }
    })
    const variants = choice.attacks.map((attack) => attack.key?.split("-")[1])
    // The variant alternates per unit: the phase depends on how many attacks this Melo already made.
    const alternating = variants.every((variant, index) => (variant === "attacking1" || variant === "attacking2") && (index === 0 || variant !== variants[index - 1]))
    if (!alternating) problems.push(`attack choice: played ${JSON.stringify(variants)}, expected the two atlas variants alternating`)
    // Melo's attack draws nothing; the game itself may draw (other units, crits) while the steps run.
    if (choice.fired.length !== choice.attacks.length) problems.push(`attack choice: ${choice.fired.length} Holybolts for ${choice.attacks.length} attacks`)
    choice.fired.forEach((bolt, index) => {
        const attack = choice.attacks[index]
        if (!attack || bolt.frame !== attack.impact || bolt.key !== attack.key) problems.push(`attack choice: Holybolt ${index} on ${bolt.key} frame ${bolt.frame}, impact ${attack?.impact}`)
        if (Math.hypot(bolt.at.x - bolt.from.x, bolt.at.y - bolt.from.y) > 0.5) problems.push(`attack choice: Holybolt ${index} left from ${JSON.stringify(bolt.at)}, Melo at ${JSON.stringify(bolt.from)}`)
    })

    // The fight itself, stepped deterministically.
    log("battle", "fight")
    await startFight(page)
    // Combat capture: a real frame while the round is still being fought, with atlas and legacy units on the field.
    await sleep(2500)
    const captureState = await page.evaluate(() => {
        const scene = window.__gri67Game.scene.getScene("Game")
        const alive = (name) => [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].filter((creature) => creature.active && creature.name === name).length
        // The Healing Prayer light on the field for the capture.
        const melo = scene.playerTeam.getChildren().find((creature) => creature.name === "melo" && creature.active)
        if (melo?.target) melo.castAbility()
        return { state: scene.state, melo: alive("melo"), prayerCast: Boolean(melo?.target), skeleton: alive("skeleton"), zombie: alive("zombie"), armored_skeleton: alive("armored_skeleton"), banguela: alive("banguela"), fandral: alive("fandral") }
    })
    await sleep(300)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-melo.png"), timeout: 120000 })
    const stillFighting = await page.evaluate(() => window.__gri67Game.scene.getScene("Game").state === "fighting")
    if (captureState.state !== "fighting" || !stillFighting) problems.push(`battle capture: taken in state ${captureState.state}, not while fighting`)
    if (!captureState.melo || !captureState.prayerCast || !(captureState.armored_skeleton || captureState.banguela || captureState.fandral)) problems.push(`battle capture: atlas and legacy units not both on the field ${JSON.stringify(captureState)}`)
    // Healing Prayer through the normal combat flow: Melo fills his mana and the game casts. The
    // allies are wounded to distinct health shares first; the probe snapshots, on the cast, the
    // three allies with the lowest share (the same team query the class uses), then records every
    // heal and every HolyHeal (wrapped on the game's own classes) where and when it happens.
    log("battle", "healing prayer")
    const prayer = await page.evaluate(async () => {
        const { HolyHeal } = await import("/src/game/fx/HolyHeal.ts")
        const game = window.__gri67Game
        const scene = game.scene.getScene("Game")
        const resources = () => ({
            textures: game.textures.getTextureKeys().filter((key) => key === "melo" || key.startsWith("melo-")).length,
            animations: game.anims.anims.keys().filter((key) => key.startsWith("melo-")).length,
        })
        const before = resources()
        const melo = scene.playerTeam.getChildren().find((creature) => creature.name === "melo" && creature.active)
        const events = []
        let step = 0
        const originals = { init: HolyHeal.prototype.initAnimation }
        HolyHeal.prototype.initAnimation = function (...args) {
            events.push({ kind: "fx", step, at: { x: this.x, y: this.y } })
            return originals.init.apply(this, args)
        }
        const allies = [...melo.team.getChildren(true, true)]
        // Distinct shares; Melo stays at full health. Nobody takes damage while the cast is measured.
        const shares = [0.35, 0.8, 0.2, 0.6, 0.5, 0.9, 0.7]
        const restore = []
        allies.forEach((ally, index) => {
            const takeDamage = ally.takeDamage
            ally.takeDamage = () => 0
            const heal = ally.heal
            ally.heal = function (value, options) {
                events.push({ kind: "heal", step, id: this.id, name: this.name, at: { x: this.x, y: this.y }, byMelo: options?.healer === melo, source: options?.source, value })
                return heal.call(this, value, options)
            }
            restore.push(() => Object.assign(ally, { takeDamage, heal }))
            if (ally !== melo) ally.health = ally.maxHealth * shares[index % shares.length]
        })
        let cast = null
        const castAbility = melo.castAbility
        melo.castAbility = function (...args) {
            const ranked = [...this.team.getChildren(true, true)].sort((a, b) => a.health / a.maxHealth - b.health / b.maxHealth)
            cast ??= { step, expected: ranked.slice(0, 3).map((unit) => ({ id: unit.id, name: unit.name, share: Math.round((unit.health / unit.maxHealth) * 100) / 100 })) }
            return castAbility.apply(this, args)
        }
        game.loop.sleep()
        let time = performance.now()
        try {
            melo.gainMana(melo.maxMana)
            for (; step < 600 && !cast; step++) {
                time += 1000 / 60
                game.headlessStep(time, 1000 / 60)
            }
        } finally {
            game.loop.wake()
            delete melo.castAbility
            HolyHeal.prototype.initAnimation = originals.init
            for (const undo of restore) undo()
        }
        return { cast, events, before, after: resources(), state: scene.state }
    })
    if (!prayer.cast) problems.push("healing prayer: the game did not cast when Melo's mana filled")
    else {
        const castEvents = prayer.events.filter((event) => event.step === prayer.cast.step)
        const heals = castEvents.filter((event) => event.kind === "heal")
        const fx = castEvents.filter((event) => event.kind === "fx")
        const healedIds = heals.map((event) => event.id)
        if (JSON.stringify(healedIds) !== JSON.stringify(prayer.cast.expected.map((unit) => unit.id))) problems.push(`healing prayer: healed ${JSON.stringify(heals.map((event) => event.name))}, expected the lowest shares ${JSON.stringify(prayer.cast.expected)}`)
        if (heals.some((event) => !event.byMelo || event.source !== "Healing Prayer")) problems.push(`healing prayer: heal not credited to Melo's Healing Prayer ${JSON.stringify(heals)}`)
        if (fx.length !== heals.length) problems.push(`healing prayer: ${fx.length} HolyHeal for ${heals.length} heals on the cast step`)
        fx.forEach((event, index) => {
            const heal = heals[index]
            if (heal && Math.hypot(event.at.x - heal.at.x, event.at.y - heal.at.y) > 0.5) problems.push(`healing prayer: HolyHeal ${index} drawn ${JSON.stringify(event.at)}, healed ally at ${JSON.stringify(heal.at)}`)
        })
        if (prayer.events.some((event) => event.step < prayer.cast.step)) problems.push("healing prayer: heal or FX before the cast")
        prayer.summary = {
            castStep: prayer.cast.step,
            healed: heals.map((event) => event.name),
            fxOffsetPx: fx.map((event, index) => (heals[index] ? Math.round(Math.hypot(event.at.x - heals[index].at.x, event.at.y - heals[index].at.y) * 100) / 100 : null)),
        }
    }
    if (JSON.stringify(prayer.before) !== JSON.stringify(prayer.after)) problems.push(`healing prayer: changed resources ${JSON.stringify(prayer.before)} -> ${JSON.stringify(prayer.after)}`)

    const combat = await page.evaluate(() => {
        const game = window.__gri67Game
        const scene = game.scene.getScene("Game")
        const played = {}
        const bodies = {}
        const depthChecks = {}
        game.loop.sleep()
        let time = performance.now()
        let steps = 0
        try {
            while (steps < 60 * 25 && scene.state === "fighting") {
                time += 1000 / 60
                steps += 1
                // Grid row of each creature when the step starts: `updateDepth` runs during the step,
                // so a creature crossing a row boundary in that step may still carry the row it left.
                const rowsBefore = new Map()
                if (steps % 30 === 0) {
                    for (const creature of [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]) rowsBefore.set(creature, scene.grid.worldToCell(creature.x, creature.y)?.row)
                }
                game.headlessStep(time, 1000 / 60)
                for (const creature of [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]) {
                    if (!creature.active) continue
                    const key = creature.anims.currentAnim?.key
                    if (key) played[key] = (played[key] ?? 0) + 1
                    // Base scale only: a creature growing during a scale tween (the skeleton's Slam) grows its body with it.
                    if (!creature.__gri67Boss && creature.scaleY === creature.baseScale) (bodies[creature.name] ??= new Set()).add(`${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}`)
                    if (steps % 30 === 0) {
                        // Every creature, pilot or legacy, is drawn at the depth of its grid row.
                        // `Creature.updateDepth` keeps the last depth on row 0 or off the grid: those
                        // points are counted apart, not checked.
                        const check = (depthChecks[creature.name] ??= { samples: 0, gridRow: 0, notUpdatedByGame: 0, mismatches: [] })
                        const row = scene.grid.worldToCell(creature.x, creature.y)?.row
                        const rowBefore = rowsBefore.get(creature)
                        if (!row) check.notUpdatedByGame += 1
                        else {
                            check.samples += 1
                            // The row at the end of the step, or the one it started on while crossing.
                            if (creature.depth === row || (rowBefore && rowBefore !== row && creature.depth === rowBefore)) check.gridRow += 1
                            else check.mismatches.push({ step: steps, row, rowBefore, depth: creature.depth, y: Math.round(creature.y) })
                        }
                    }
                }
            }
        } finally {
            game.loop.wake()
        }
        return {
            steps,
            gameSeconds: Math.round((steps / 60) * 10) / 10,
            state: scene.state,
            played,
            bodies: Object.fromEntries(Object.entries(bodies).map(([name, set]) => [name, [...set]])),
            depthChecks,
        }
    })
    for (const pilot of MIGRATED) {
        if (!Object.keys(combat.played).some((key) => key.startsWith(`${pilot.name}-`))) problems.push(`battle: ${pilot.name} played no animation`)
        // The Arcade body keeps the geometry of the legacy creatures: the full 64x64 frame, no offset.
        if (JSON.stringify(combat.bodies[pilot.name] ?? []) !== JSON.stringify([EXPECTED_BODY])) problems.push(`battle: ${pilot.name} body ${JSON.stringify(combat.bodies[pilot.name])}, expected only ${EXPECTED_BODY}`)
        // Every sampled point: drawn at the depth of its grid row, like the legacy creatures.
        const depth = combat.depthChecks[pilot.name]
        if (!depth || depth.samples === 0) problems.push(`battle: ${pilot.name} has no depth sample`)
        else if (depth.gridRow !== depth.samples) problems.push(`battle: ${pilot.name} drawn off its grid row depth in ${depth.samples - depth.gridRow} of ${depth.samples} samples`)
    }
    for (const unit of units) {
        if (unit.size !== "64x64" || unit.origin !== "0.5,0.75") problems.push(`battle: ${unit.name} sprite ${unit.size} origin ${unit.origin}`)
        if (MIGRATED.some((pilot) => pilot.name === unit.name) && unit.body !== EXPECTED_BODY) problems.push(`battle: ${unit.name} created with body ${unit.body}, expected ${EXPECTED_BODY}`)
        if (MIGRATED.some((pilot) => pilot.name === unit.name) && unit.frame !== "idle_down_0") problems.push(`battle: ${unit.name} created with frame ${unit.frame}`)
    }
    await page.close()
    return { units, resources, resourcesAfterRepeats, attacks, prayer, attackChoice: choice, capture: { ...captureState, stillFightingAfterCapture: stillFighting }, combat }
}

// ---------------------------------------------------------------------------------------------
// 4. Battle cost (atlas vs legacy, per pilot) and 5. reversal through the debug menu
// ---------------------------------------------------------------------------------------------
/** Switches the pilots in the debug menu (it saves the run and reloads), then continues the run. */
async function switchVisuals(page, legacyNames) {
    await page.getByRole("button", { name: "Open debug menu" }).click()
    for (const pilot of PILOTS) {
        const label = `${pilot.name} (${pilot.legacy.layout.toUpperCase()})`
        const toggle = page.getByLabel(label, { exact: true })
        if ((await toggle.isChecked()) !== legacyNames.includes(pilot.name)) await toggle.click()
    }
    await Promise.all([page.waitForEvent("load", { timeout: 120000 }), page.getByRole("button", { name: "aplicar e recarregar" }).click()])
    const avatar = await historyAvatar(page, legacyNames.includes("melo") ? "legacy" : "atlas")
    await page.getByRole("button", { name: "Continuar" }).click({ timeout: 180000 })
    await waitGame(page)
    return avatar
}

/**
 * Melo's avatar as the run history renders it (`RecordItem`: `CharacterAvatar` in a level badge),
 * opened from the main menu of the reloaded page: the image file it loaded, whether it decoded, and
 * a capture of the circular avatar.
 */
async function historyAvatar(page, label) {
    await page.getByRole("button", { name: "Histórico" }).click({ timeout: 180000 })
    await page.getByRole("tab", { name: /^Runs/ }).click()
    const avatar = page.locator("#history-runs-panel article").first().locator("div", { has: page.locator('[title="melo"]') }).last()
    const image = avatar.locator("img").first()
    await image.waitFor({ timeout: 60000 })
    await page.waitForFunction((element) => element.complete && element.naturalWidth > 0, await image.elementHandle(), { timeout: 60000 }).catch(() => undefined)
    const shown = await image.evaluate((element) => ({ src: new URL(element.currentSrc || element.src).pathname, complete: element.complete, naturalWidth: element.naturalWidth, naturalHeight: element.naturalHeight, rendered: `${Math.round(element.getBoundingClientRect().width)}x${Math.round(element.getBoundingClientRect().height)}` }))
    const bytes = await page.evaluate(async (src) => {
        const digest = await crypto.subtle.digest("SHA-256", await (await fetch(src, { cache: "no-store" })).arrayBuffer())
        return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
    }, shown.src)
    await avatar.screenshot({ path: join(OUT, `history-avatar-${label}.png`) })
    await page.keyboard.press("Escape")
    await page.getByRole("dialog").waitFor({ state: "hidden", timeout: 30000 }).catch(() => undefined)
    return { ...shown, sha256: bytes }
}

const readRun = async () => {
    // The portrait the avatars show, from the same module instance (and page-load choice) as the game.
    const { characterPortraitPath } = await import("/src/game/creature/visual/CreatureVisualMigration.ts")
    const game = window.__gri67Game
    const scene = game.scene.getScene("Game")
    const keys = ["progress", "characters", "bench", "store", "runjournal"]
    const stored = Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)]))
    const progress = JSON.parse(stored.progress ?? "{}")
    return {
        stored,
        hydrated: {
            floor: scene.floor,
            gold: scene.playerGold,
            lives: scene.playerLives,
            team: scene.playerTeam.getChildren().map((creature) => `${creature.name}#${creature.id}@${creature.level}`).sort(),
            items: progress.availableItems,
        },
        portrait: characterPortraitPath("melo"),
        textures: Object.fromEntries(["dranho", "iago", "zombie", "skeleton", "maximus", "mordred", "megumin", "chichi", "melo"].map((name) => {
            const source = game.textures.get(name)?.source?.[0]
            return [name, source ? `${source.width}x${source.height}` : null]
        })),
        legacyChoice: localStorage.getItem("legacy-creature-visuals"),
    }
}

/** Frame cost of a fixed fight: only consecutive frames in `fighting` with the whole roster alive. */
async function measureCost(page, pilot, label) {
    await installRoster(page)
    const players = pilot.kind === "character" ? Array.from({ length: COPIES }, () => pilot.name) : ["arthas", "arthas", "fandral"]
    const enemies = pilot.kind === "monster" ? Array.from({ length: COPIES }, () => pilot.name) : ["skeleton", "skeleton", "skeleton"]
    await page.evaluate(({ players, enemies }) => window.__gri67Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri67Game
        const scene = game.scene.getScene("Game")
        const roster = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
        // Nobody dies while measuring: the roster stays the reference composition.
        for (const creature of roster) creature.takeDamage = () => 0
        const isReference = () => scene.state === "fighting" && roster.every((creature) => creature.active)
        const frames = []
        let stepStart = 0
        const onPreStep = () => (stepStart = performance.now())
        const onPostRender = () => frames.push({ at: performance.now(), cost: performance.now() - stepStart, reference: isReference() })
        game.events.on("prestep", onPreStep)
        game.events.on("postrender", onPostRender)
        await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
        game.events.off("prestep", onPreStep)
        game.events.off("postrender", onPostRender)
        // Consecutive reference frames form a segment; a frame outside the reference ends it.
        const segments = []
        let current = null
        for (const frame of frames) {
            if (frame.reference) {
                current ??= []
                current.push(frame)
            } else if (current) {
                segments.push(current)
                current = null
            }
        }
        if (current) segments.push(current)
        // The metrics come from one contiguous segment (the longest), never from frames of different segments.
        const longest = segments.reduce((best, segment) => (segment.length > best.length ? segment : best), [])
        scene.resetFloor?.()
        return {
            totalFrames: frames.length,
            referenceFrames: segments.reduce((total, segment) => total + segment.length, 0),
            segments: segments.length,
            measuredFrames: longest.length,
            costs: longest.map((frame) => frame.cost),
            intervals: longest.slice(1).map((frame, index) => frame.at - longest[index].at),
        }
    }, COST_SECONDS)
    await page.waitForFunction(() => window.__gri67Game.scene.getScene("Game").state === "idle", null, { timeout: 60000 }).catch(() => undefined)
    if (sample.measuredFrames < MIN_COST_FRAMES) {
        problems.push(`cost ${pilot.name} (${label}): the longest contiguous reference segment has ${sample.measuredFrames} frames, at least ${MIN_COST_FRAMES} needed (${sample.segments} segments, ${sample.totalFrames} frames)`)
    }
    return {
        condition: `state === "fighting" and the whole roster (${players.join(", ")} vs ${enemies.join(", ")}) alive; metrics over the longest contiguous segment`,
        totalFrames: sample.totalFrames,
        referenceFrames: sample.referenceFrames,
        segments: sample.segments,
        discardedSegments: Math.max(0, sample.segments - 1),
        measuredFrames: sample.measuredFrames,
        stepMedianMs: round(median(sample.costs)),
        stepP95Ms: round(percentile(sample.costs, 0.95)),
        frameIntervalMedianMs: round(median(sample.intervals)),
        frameIntervalP95Ms: round(percentile(sample.intervals, 0.95)),
    }
}

async function costAndReversalChecks() {
    log("cost and reversal")
    const page = await openPage()
    await startNewRun(page)
    // A run with some state to carry over: Iago and Dranho on the team, then saved.
    await installRoster(page)
    await page.evaluate(() => {
        const scene = window.__gri67Game.scene.getScene("Game")
        window.__gri67Roster(["iago", "dranho", "melo"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const start = await page.evaluate(readRun)

    const cost = {}
    for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    // Reversal: every pilot back to its legacy visual.
    await page.evaluate(() => {
        const scene = window.__gri67Game.scene.getScene("Game")
        window.__gri67Roster(["iago", "dranho", "melo"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    // A finished run in the history with this composition: its avatars are rendered after each reload.
    await page.evaluate(() => {
        const comp = JSON.parse(localStorage.getItem("characters") ?? "[]")
        const records = JSON.parse(localStorage.getItem("gamerecords") ?? "[]")
        records.unshift({ finishedAt: Date.now(), floor: 1, comp, augments: [], traits: [], runId: "gri67-history-avatar" })
        localStorage.setItem("gamerecords", JSON.stringify(records))
    })
    const beforeSwitch = await page.evaluate(readRun)
    const legacyAvatar = await switchVisuals(page, PILOTS.map((pilot) => pilot.name))
    const asLegacy = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")

    await page.evaluate(() => {
        const scene = window.__gri67Game.scene.getScene("Game")
        window.__gri67Roster(["iago", "dranho", "melo"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const beforeBack = await page.evaluate(readRun)
    const atlasAvatar = await switchVisuals(page, [])
    const backToAtlas = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-atlas.png"), timeout: 120000 })

    const sameRun = (left, right, label) => {
        for (const key of RUN_KEYS) if (left.stored[key] !== right.stored[key]) problems.push(`reversal ${label}: run key "${key}" changed`)
        if (JSON.stringify(left.hydrated) !== JSON.stringify(right.hydrated)) problems.push(`reversal ${label}: hydrated run differs ${JSON.stringify(left.hydrated)} vs ${JSON.stringify(right.hydrated)}`)
    }
    sameRun(beforeSwitch, asLegacy, "to legacy")
    sameRun(beforeBack, backToAtlas, "back to atlas")
    // Only Melo goes back to his LPC sheet (and portrait); the other migrated creatures keep their atlas.
    if (!/^832x/.test(asLegacy.textures.melo ?? "")) problems.push(`reversal: legacy Melo sheet not loaded ${JSON.stringify(asLegacy.textures)}`)
    for (const name of ["dranho", "iago", "zombie", "skeleton", "maximus", "mordred", "megumin", "chichi"]) if (asLegacy.textures[name] !== start.textures[name]) problems.push(`reversal: ${name} changed visual with Melo (${asLegacy.textures[name]} vs ${start.textures[name]})`)
    if (start.portrait !== "portraits/melo-rig.webp" || asLegacy.portrait !== "portraits/melo.webp" || backToAtlas.portrait !== "portraits/melo-rig.webp") problems.push(`reversal: portrait ${start.portrait} -> ${asLegacy.portrait} -> ${backToAtlas.portrait}`)
    if (backToAtlas.textures.melo !== ATLAS_PAGE || start.textures.melo !== ATLAS_PAGE) problems.push(`reversal: Melo atlas ${start.textures.melo} -> ${backToAtlas.textures.melo}, committed atlas ${ATLAS_PAGE}`)
    const avatarProblems = (avatar, file, hash, label) => {
        if (avatar.src !== `/assets/${file}`) problems.push(`history avatar ${label}: shows ${avatar.src}, expected /assets/${file}`)
        if (!avatar.complete || !(avatar.naturalWidth > 0)) problems.push(`history avatar ${label}: image did not load (${JSON.stringify(avatar)})`)
        if (avatar.sha256 !== hash) problems.push(`history avatar ${label}: served bytes differ from the committed ${file}`)
    }
    avatarProblems(legacyAvatar, ATLAS_FILES.legacyPortrait, ASSET_HASHES.legacyPortrait, "legacy")
    avatarProblems(atlasAvatar, ATLAS_FILES.rigPortrait, ASSET_HASHES.rigPortrait, "atlas")
    if (JSON.stringify(backToAtlas.textures) !== JSON.stringify(start.textures)) problems.push(`reversal: atlas textures not restored ${JSON.stringify(backToAtlas.textures)}`)
    if (backToAtlas.legacyChoice !== null) problems.push("reversal: the legacy choice was not cleared")
    await page.close()
    const summary = (run) => ({ hydrated: run.hydrated, textures: run.textures, portrait: run.portrait, legacyChoice: run.legacyChoice })
    return { cost, reversal: { start: summary(start), beforeSwitch: summary(beforeSwitch), asLegacy: summary(asLegacy), beforeBack: summary(beforeBack), backToAtlas: summary(backToAtlas), historyAvatar: { legacy: legacyAvatar, atlas: atlasAvatar } } }
}

try {
    // GF_ONLY=preview,load,battle,cost runs a subset (debugging); the evidence run runs everything.
    const only = process.env.GF_ONLY ? process.env.GF_ONLY.split(",") : undefined
    const runs = (section) => !only || only.includes(section)
    if (runs("preview")) evidence.preview = await previewChecks()
    if (runs("load")) evidence.load = await loadChecks()
    if (runs("battle")) evidence.battle = await battleChecks()
    if (runs("cost")) Object.assign(evidence, await costAndReversalChecks())
} catch (error) {
    problems.push(`script: ${error?.stack ?? error}`)
}

evidence.problems = problems
evidence.ok = problems.length === 0
writeFileSync(join(OUT, "melo-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
