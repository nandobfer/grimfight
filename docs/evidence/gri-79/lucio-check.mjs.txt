// GRI-79 evidence: Lucio migrated to his rig atlas (a character replacing a standard SVG sheet), in
// /preview and in real fights, next to the other migrated creatures (Dranho, Iago, Zombie, Skeleton)
// and to creatures that keep their legacy visuals.
//
//   GF_URL=http://127.0.0.1:7156/ GF_OUT=<dir> node lucio-check.mjs
//
// Adapted from docs/evidence/gri-74/melisandre-check.mjs (left untouched: it documents GRI-74). Runs
// against the Vite dev server of this branch and imports the game registries from it (/src/...).
//
// 1. Preview: /preview/creature-lucio (legacy SVG | atlas, five actions) and /preview/creature-pilotos.
//    Captures, frame stepping, realign and impact.
// 2. Load: Lucio's legacy SVG and atlas N times in a probe scene of the running game.
// 3. Battle (atlas): Lucio with migrated and legacy creatures. Texture, initial frame, size, origin,
//    body, depth, animations, repeats; his attacks through the game's own attack path (one poison
//    bubble leaves (x, y - 16) on the impact frame of the attack, attacks alternating) and the Poison
//    Nova in a real round (the bubbles leave together when the cast starts, the casting clip of his
//    facing is played by name and lasts on screen its frames at the class rate).
// 4. Battle cost: 6 Lucios with the atlas and with the legacy SVG (debug menu switch).
// 5. Reversal: the debug menu switches Lucio to his legacy SVG and portrait and back; the saved run
//    and the hydrated run must not change, and the other migrated creatures keep their atlas.
import { chromium } from "playwright"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { createHash } from "node:crypto"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import os from "node:os"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const OUT = process.env.GF_OUT ?? dirname(fileURLToPath(import.meta.url))
const LOAD_RUNS = Number(process.env.GF_LOAD_RUNS ?? 7)
const COST_SECONDS = Number(process.env.GF_COST_SECONDS ?? 20)
const COPIES = Number(process.env.GF_COPIES ?? 6)
/** Minimum frames of one contiguous reference segment for a cost sample to count. */
const MIN_COST_FRAMES = 60
/** Arcade body of every creature at base scale: the full 64x64 frame, no offset. */
const EXPECTED_BODY = "64x64@0,0"
/** Committed public assets of the checkout (mounted at /work in Docker), to compare with the served bytes. */
const ASSETS = process.env.GF_ASSETS ?? "/work/public/assets"
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")
mkdirSync(OUT, { recursive: true })

/** The migrated creatures the battle and reversal checks follow (the pilots view shows every atlas). */
const MIGRATED = [
    { name: "dranho", kind: "character", legacy: { path: "spritesheets/characters/dranho.svg", layout: "svg" } },
    { name: "iago", kind: "character", legacy: { path: "spritesheets/characters/iago.svg", layout: "svg" } },
    { name: "zombie", kind: "monster", legacy: { path: "spritesheets/monsters/zombie.png", layout: "lpc" } },
    { name: "skeleton", kind: "monster", legacy: { path: "spritesheets/monsters/skeleton.png", layout: "lpc" } },
    { name: "lucio", kind: "character", legacy: { path: "spritesheets/characters/lucio.svg", layout: "svg" } },
]
/** The creature this change migrates. */
const LUCIO = MIGRATED.find((creature) => creature.name === "lucio")
const PILOTS = [LUCIO]
const RUN_KEYS = ["progress", "characters", "bench", "store", "runjournal"]

let stage = "start"
const log = (...args) => {
    stage = args.join(" ")
    console.log(new Date().toISOString(), ...args)
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** `showDamageText` places the number at the victim's x (±2 px jitter) and 18 px above it. */
const DAMAGE_TEXT_JITTER = 2
const DAMAGE_TEXT_LIFT = 18
const MARK_TOLERANCE = 0.5

/**
 * Problems of the marks of one damage row: exactly one damage text with the health it took (rounded) on
 * the creature that took it, and exactly one hit FX on that same creature, at its position.
 */
function damageMarkProblems(label, row) {
    const problems = []
    const lost = row.healthBefore - row.healthAfter
    if (row.texts.length !== 1) problems.push(`${label}: ${row.texts.length} damage texts ${JSON.stringify(row.texts)}`)
    for (const text of row.texts) {
        if (!(Math.abs(Number(text.text) - lost) <= 1)) problems.push(`${label}: damage text "${text.text}", ${row.target} lost ${lost}`)
        if (Math.abs(text.x - row.victimAt.x) > DAMAGE_TEXT_JITTER + MARK_TOLERANCE || Math.abs(text.y - (row.victimAt.y - DAMAGE_TEXT_LIFT)) > MARK_TOLERANCE) problems.push(`${label}: damage text at ${JSON.stringify(text)}, ${row.target} at ${JSON.stringify(row.victimAt)}`)
    }
    const fx = row.fx.filter((entry) => entry.onVictim)
    if (fx.length !== 1 || row.fx.length !== 1) problems.push(`${label}: hit FX ${JSON.stringify(row.fx)}, expected one on ${row.target}`)
    for (const entry of fx) if (Math.abs(entry.x - row.victimAt.x) > MARK_TOLERANCE || Math.abs(entry.y - row.victimAt.y) > MARK_TOLERANCE) problems.push(`${label}: hit FX at ${JSON.stringify(entry)}, ${row.target} at ${JSON.stringify(row.victimAt)}`)
    return problems
}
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
        Object.defineProperty(window, "__gri79Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
    })
    return page
}

async function startNewRun(page) {
    await page.goto(URL, { timeout: 300000 })
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await waitGame(page)
}

async function waitGame(page) {
    await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
    await page.waitForFunction(() => window.__gri79Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(1500)
}

// ---------------------------------------------------------------------------------------------
// 1. Preview
// ---------------------------------------------------------------------------------------------
/**
 * Scrolls grid point (x, y) to the top-left of the visible area and returns the visible region
 * (locator.evaluate callback on the grid spacer). Copied from docs/evidence/gri-69/fandral-check.mjs:
 * the compare canvas only covers the visible part of the scroll container and its camera follows the
 * scroll, so grid (spacer) coordinates are the world coordinates of the scene.
 */
function placeCanvasPoint(element, { x, y }) {
    const clippers = []
    for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
        const style = getComputedStyle(node)
        if (style.overflowX !== "visible" || style.overflowY !== "visible") clippers.push(node)
    }
    const page = document.scrollingElement
    const scrollerX = clippers.find((node) => node.scrollWidth > node.clientWidth) ?? page
    const scrollerY = clippers.find((node) => node.scrollHeight > node.clientHeight) ?? page
    const origin = (node) => (node === page ? { left: 0, top: 0 } : node.getBoundingClientRect())
    for (let pass = 0; pass < 2; pass++) {
        const rect = element.getBoundingClientRect()
        scrollerX.scrollLeft += rect.left + x - origin(scrollerX).left - (scrollerX === page ? 0 : scrollerX.clientLeft)
        const after = element.getBoundingClientRect()
        scrollerY.scrollTop += after.top + y - origin(scrollerY).top - (scrollerY === page ? 0 : scrollerY.clientTop)
    }
    if (scrollerY !== page) {
        const pointTop = element.getBoundingClientRect().top + y
        if (pointTop < 0 || pointTop >= window.innerHeight) page.scrollTop += pointTop
    }
    const canvasRect = element.getBoundingClientRect()
    let left = Math.max(canvasRect.left, 0)
    let top = Math.max(canvasRect.top, 0)
    let right = Math.min(canvasRect.right, window.innerWidth)
    let bottom = Math.min(canvasRect.bottom, window.innerHeight)
    const drawn = element.querySelector("canvas")?.getBoundingClientRect()
    if (drawn) {
        left = Math.max(left, drawn.left)
        top = Math.max(top, drawn.top)
        right = Math.min(right, drawn.right)
        bottom = Math.min(bottom, drawn.bottom)
    }
    for (const node of clippers) {
        const box = node.getBoundingClientRect()
        left = Math.max(left, box.left + node.clientLeft)
        top = Math.max(top, box.top + node.clientTop)
        right = Math.min(right, box.left + node.clientLeft + node.clientWidth)
        bottom = Math.min(bottom, box.top + node.clientTop + node.clientHeight)
    }
    const offsetX = Math.max(0, Math.round(left - canvasRect.left))
    const offsetY = Math.max(0, Math.round(top - canvasRect.top))
    const clipX = canvasRect.left + offsetX
    const clipY = canvasRect.top + offsetY
    return {
        clip: { x: clipX, y: clipY, width: Math.floor(right - clipX), height: Math.floor(bottom - clipY) },
        offset: { x: offsetX, y: offsetY },
    }
}

/** Share of a sprite box that must differ from its background for the cell to count as drawn (GRI-69). */
const MIN_DRAWN_FRACTION = 0.08
/** Grid pixels kept around each of Lucio's cells in his capture (his counter sits below the sprite). */
const CELL_PADDING = { side: 12, top: 12, bottom: 44 }
const TILE_ACTIONS = ["idle", "walking", "attacking1", "attacking2", "casting"]
const TILE_DIRECTIONS = ["up", "left", "down", "right"]

/**
 * Captures Lucio's own cells in the pilots view. The pilots grid is far wider than the window and
 * its canvas only paints the visible part, with his column inside each action/direction box. So the
 * preview is scrolled to each of his 20 atlas cells and that cell (with its counter) is taken as it is
 * painted there; the 20 crops are joined into `<name>.png` (rows: actions; columns: directions). Every
 * cell must be fully visible after scrolling and drawn in its crop (enough pixels differ from the cell
 * background).
 */
async function captureCreatureCells(page, name, creature) {
    const sharp = createRequire(process.env.GF_SHARP_FROM ?? "/work/package.json")("sharp")
    const spacer = page.getByTestId("preview-compare-viewport").locator("xpath=..")
    const size = await spacer.evaluate((element) => ({ width: element.offsetWidth, height: element.offsetHeight }))
    const cells = await page.evaluate((key) => {
        const scene = window.__gri79Game.scene.getScenes(true)[0]
        return scene.children.list
            .filter((object) => object.type === "Sprite" && object.texture.key === key)
            .map((sprite) => {
                const bounds = sprite.getBounds()
                const [action, direction] = (sprite.anims.currentAnim?.key ?? "").split("-").slice(-2)
                return { action, direction, frame: sprite.anims.currentFrame?.index, x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) }
            })
    }, `preview-compare-atlas-${creature}`)
    if (cells.length !== 20) problems.push(`capture ${name}: ${cells.length} of 20 ${creature} atlas cells in the scene`)
    const tileWidth = Math.max(...cells.map((cell) => cell.width)) + 2 * CELL_PADDING.side
    const tileHeight = Math.max(...cells.map((cell) => cell.height)) + CELL_PADDING.top + CELL_PADDING.bottom
    const composites = []
    const crops = []
    for (const cell of cells) {
        const x = Math.max(0, cell.x - CELL_PADDING.side)
        const y = Math.max(0, cell.y - CELL_PADDING.top)
        const width = Math.min(size.width, cell.x + cell.width + CELL_PADDING.side) - x
        const height = Math.min(size.height, cell.y + cell.height + CELL_PADDING.bottom) - y
        await spacer.evaluate(placeCanvasPoint, { x, y })
        await sleep(400)
        const region = await spacer.evaluate(placeCanvasPoint, { x, y })
        await sleep(100)
        // The whole crop must be visible after scrolling: inside the painted canvas region.
        const visible = x >= region.offset.x && y >= region.offset.y && x + width <= region.offset.x + region.clip.width && y + height <= region.offset.y + region.clip.height
        if (!visible) {
            problems.push(`capture ${name}: ${cell.action}-${cell.direction} not fully visible after scrolling (${JSON.stringify(region)})`)
            continue
        }
        const buffer = await page.screenshot({ clip: { x: region.clip.x + (x - region.offset.x), y: region.clip.y + (y - region.offset.y), width, height }, timeout: 120000 })
        const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        const counts = new Map()
        let total = 0
        for (let py = cell.y - y; py < cell.y - y + cell.height; py++) {
            for (let px = cell.x - x; px < cell.x - x + cell.width; px++) {
                if (px < 0 || py < 0 || px >= info.width || py >= info.height) continue
                const index = (py * info.width + px) * info.channels
                counts.set((data[index] << 16) | (data[index + 1] << 8) | data[index + 2], (counts.get((data[index] << 16) | (data[index + 1] << 8) | data[index + 2]) ?? 0) + 1)
                total++
            }
        }
        const background = Math.max(0, ...counts.values())
        const drawn = total === cell.width * cell.height && (total - background) / total >= MIN_DRAWN_FRACTION
        crops.push({ action: cell.action, direction: cell.direction, frame: cell.frame, grid: { x, y }, drawn })
        const row = TILE_ACTIONS.indexOf(cell.action)
        const column = TILE_DIRECTIONS.indexOf(cell.direction)
        if (row < 0 || column < 0) problems.push(`capture ${name}: unexpected cell ${cell.action}-${cell.direction}`)
        else composites.push({ input: buffer, left: column * tileWidth, top: row * tileHeight })
    }
    await spacer.evaluate((element) => {
        for (let node = element.parentElement; node; node = node.parentElement) {
            node.scrollLeft = 0
            node.scrollTop = 0
        }
        window.scrollTo(0, 0)
    })
    await sharp({ create: { width: tileWidth * TILE_DIRECTIONS.length, height: tileHeight * TILE_ACTIONS.length, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } })
        .composite(composites)
        .png()
        .toFile(join(OUT, `${name}.png`))
    const drawnCells = crops.filter((crop) => crop.drawn).length
    const placed = new Set(crops.map((crop) => `${crop.action}-${crop.direction}`))
    if (drawnCells !== 20 || placed.size !== 20) problems.push(`capture ${name}: ${drawnCells} of 20 ${creature} atlas cells drawn, ${placed.size} distinct cells captured`)
    return { file: `${name}.png`, grid: `${size.width}x${size.height}`, tile: `${tileWidth}x${tileHeight}`, layout: "rows idle, walking, attacking1, attacking2, casting; columns up, left, down, right", cellsDrawn: `${drawnCells}/${cells.length}`, crops }
}

async function previewChecks() {
    const page = await openPage(previewContext)
    const result = {}
    const activeScene = () => page.waitForFunction(() => window.__gri79Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri79Game.scene.getScenes(true)[0]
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
            const scene = window.__gri79Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length
        })

    for (const view of [...PILOTS.map((pilot) => pilot.name), "pilotos"]) {
        log("preview", view)
        await page.goto(new globalThis.URL(`/preview/creature-${view}`, URL).href, { timeout: 300000 })
        await activeScene()
        await sleep(1200)
        const shots = []
        const lucioCells = []
        // With the nine atlases now on main, the pilots view at 4x needs a framebuffer larger than
        // headless SwiftShader allocates ("Incomplete Attachment"): that view is captured at 1x and 2x.
        for (const zoom of view === "pilotos" ? ["1x (escala real)", "2x"] : ["1x (escala real)", "2x", "4x"]) {
            log("preview", view, zoom)
            await page.getByRole("button", { name: zoom, exact: true }).click()
            await activeScene()
            await sleep(1000)
            const file = `preview-${view}-${zoom.split(" ")[0]}.png`
            await page.locator("canvas").first().screenshot({ path: join(OUT, file), timeout: 120000 })
            shots.push(file)
            // The pilots canvas only shows the start of the grid: Lucio's own cells are captured too.
            if (view === "pilotos") lucioCells.push(await captureCreatureCells(page, `preview-pilotos-lucio-${zoom.split(" ")[0]}`, LUCIO.name))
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
        // With the sixteen atlases now on main, every SwiftShader frame of the pilots view takes seconds
        // and its stepping run never ends here: the frame stepping is checked on the lucio view, and the
        // pilots view keeps its captures, the realign and the impact check.
        for (let step = 0; step < (view === "pilotos" ? 0 : 6); step++) {
            stepped.push((await sprites()).filter((sprite) => sprite.key?.endsWith("-attacking1-down")).map((sprite) => `${sprite.frame}/${sprite.total}`))
            if (step === 3) {
                await page.locator("canvas").first().screenshot({ path: join(OUT, `preview-${view}-stepped.png`), timeout: 120000 })
                shots.push(`preview-${view}-stepped.png`)
            }
            await page.getByRole("button", { name: "Próximo quadro" }).click()
            await sleep(120)
        }
        if (view !== "pilotos" && new Set(stepped.map((frames) => frames.join())).size < 2) problems.push(`preview ${view}: stepping did not advance the paused animations`)

        await page.getByRole("button", { name: "Alinhar no início" }).click()
        await sleep(150)
        const aligned = await sprites()
        if (aligned.some((sprite) => sprite.frame !== 1 || !sprite.paused)) problems.push(`preview ${view}: not every sprite realigned (paused) on frame 1`)
        await page.getByRole("button", { name: "Ir ao impacto" }).click()
        await sleep(150)
        const attackSprites = (await sprites()).filter((sprite) => /-attacking[12]-/.test(sprite.key ?? "")).length
        const onImpact = await impactLabels()
        if (onImpact !== attackSprites) problems.push(`preview ${view}: ${onImpact} of ${attackSprites} attack sprites on their impact frame`)
        await page.locator("canvas").first().screenshot({ path: join(OUT, `preview-${view}-impact.png`), timeout: 120000 })
        shots.push(`preview-${view}-impact.png`)
        if (view === "pilotos") lucioCells.push(await captureCreatureCells(page, "preview-pilotos-lucio-impact", LUCIO.name))

        // Expected sources come from the preview's own manifest (`previewAssets` + `compareSources`), so the
        // base may add atlases without this script knowing them, and swapping Lucio for another atlas
        // never keeps the same total.
        const expectedKeys = await page.evaluate(async (name) => {
            const { findPreviewAsset } = await import("/src/preview/previewAssets.ts")
            const { compareSources } = await import("/src/preview/previewSources.ts")
            const asset = findPreviewAsset("creature", name)
            return asset ? compareSources(asset).map((source) => source.key) : null
        }, view)
        if (!expectedKeys) problems.push(`preview ${view}: no such preview asset in the manifest`)
        const ACTION_DIRECTIONS = ["idle", "walking", "attacking1", "attacking2", "casting"].flatMap((action) => ["up", "left", "down", "right"].map((direction) => `${action}-${direction}`))
        const shownBy = (key) => all.filter((sprite) => sprite.texture === key).map((sprite) => sprite.key?.split("-").slice(-2).join("-"))
        for (const key of expectedKeys ?? []) {
            const shown = shownBy(key)
            if (shown.length !== ACTION_DIRECTIONS.length || !ACTION_DIRECTIONS.every((actionDirection) => shown.includes(actionDirection))) problems.push(`preview ${view}: ${key} shows ${JSON.stringify(shown.sort())}, expected the 5 actions x 4 directions once each`)
        }
        const shownKeys = new Set(all.map((sprite) => sprite.texture).filter((texture) => texture.startsWith("preview-compare-")))
        if (expectedKeys && (shownKeys.size !== expectedKeys.length || ![...shownKeys].every((key) => expectedKeys.includes(key)))) problems.push(`preview ${view}: shows ${[...shownKeys].sort()} instead of the manifest sources ${[...expectedKeys].sort()}`)
        // Lucio by name in both views: the legacy SVG and the atlas in his own, the atlas among the pilots.
        const lucioKeys = view === "pilotos" ? ["preview-compare-atlas-lucio"] : ["preview-compare-legacy-lucio", "preview-compare-atlas-lucio"]
        for (const key of lucioKeys) if (!(expectedKeys ?? []).includes(key)) problems.push(`preview ${view}: ${key} is not in the manifest sources`)
        result[view] = { shots, ...(view === "pilotos" ? { lucioCells } : {}), animations: { legacy: legacy.length, atlas: atlas.length }, sources: expectedKeys, stepped, attackSpritesOnImpact: `${onImpact}/${attackSprites}` }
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
            const game = window.__gri79Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri79-probe-${pilot.name}-${kind}-${run}`
                    const scene = game.scene.add(probe, {}, true)
                    // Same loader path as the Preloader: the definitions use paths relative to /assets.
                    scene.load.setPath("assets")
                    const bust = `gri74probe=${run}-${Date.now()}`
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
                                for (const arg of rest) if (typeof arg === "string" && arg.includes("spritesheets/")) urls.push(arg)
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
        if (row.visual === "atlas" && !(row.loaderCalls.includes("atlas") && row.loaderCalls.includes("json"))) problems.push(`load ${row.creature} atlas: the game definition did not load the atlas and its animation data (${row.loaderCalls})`)
        // The measured files must be the committed ones (a later export with other bytes makes this stale).
        for (const [file, hash] of Object.entries(row.files)) {
            const committed = join(ASSETS, file)
            if (!existsSync(committed) || sha256(readFileSync(committed)) !== hash) problems.push(`load ${row.creature} ${row.visual}: served ${file} differs from the committed file`)
        }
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
        window.__gri79Roster = (players, enemies) => {
            const scene = window.__gri79Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) {
                scene.playerTeam.remove(creature, true, true)
            }
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri79-${name}-${index}`)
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
    const game = window.__gri79Game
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
        .waitForFunction(() => window.__gri79Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri79Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri79Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

/** Bubbles of one Poison Nova (the class launches them evenly around Lucio, in every direction). */
const NOVA_BUBBLES = 12
/** Tolerance (degrees) between the launch angle and the direction of the bubble's body velocity. */
const ANGLE_TOLERANCE_DEG = 1
const angleGap = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180)

/**
 * Problems of one launched bubble, read after the real `fireAtAngle`: it is in flight, starts and stands
 * at (x, y - 16) of Lucio, and its body moves in the direction it was launched toward, at a real speed.
 */
function launchProblems(label, bubble, lucioAt, offsetY) {
    const problems = []
    const expected = { x: lucioAt.x, y: lucioAt.y + offsetY }
    if (!bubble.active) problems.push(`${label}: bubble not in flight after its launch`)
    for (const [name, point] of [["start", bubble.from], ["position", bubble.at]]) {
        if (Math.abs(point.x - expected.x) > 0.5 || Math.abs(point.y - expected.y) > 0.5) problems.push(`${label}: bubble ${name} ${JSON.stringify(point)}, expected ${JSON.stringify(expected)} (Lucio at ${JSON.stringify(lucioAt)})`)
    }
    if (!(bubble.speed > 0)) problems.push(`${label}: bubble launched without speed (${bubble.speed})`)
    else if (angleGap(bubble.velocityDeg, bubble.aimDeg) > ANGLE_TOLERANCE_DEG) problems.push(`${label}: bubble flies at ${bubble.velocityDeg}°, launched toward ${bubble.aimDeg}°`)
    return problems
}

/** The nova bubbles fly in every direction: distinct directions, evenly spaced around the full circle. */
function spreadProblems(label, bubbles) {
    const directions = bubbles.map((bubble) => bubble.velocityDeg).filter((deg) => deg !== null).map((deg) => (deg + 360) % 360).sort((a, b) => a - b)
    if (directions.length < 2) return [`${label}: ${directions.length} bubble directions`]
    const step = 360 / directions.length
    const gaps = directions.map((deg, index) => (index ? deg - directions[index - 1] : deg + 360 - directions.at(-1)))
    return gaps.some((gap) => Math.abs(gap - step) > ANGLE_TOLERANCE_DEG) ? [`${label}: bubble directions not evenly spread around the circle ${JSON.stringify(directions)}`] : []
}

/**
 * One Poison Nova bubble from launch to poison, in a stepped fight in `fighting`: Lucio alone, with full
 * mana and his attacks switched off (so every poison comes from the nova), and one skeleton straight
 * above him, on the line of a nova bubble. The cast and the bubbles are the game's own; the script
 * watches the real launch, the hit (`onHit`, with the splash it spawns
 * at the point of impact) and the first poison pulses of the Poison Nova on that skeleton (health lost,
 * damage text and hit FX, read where the game draws them).
 */
async function novaHitCheck(page) {
    log("battle", "nova hit")
    await installRoster(page)
    await page.evaluate(() => window.__gri79Roster(["lucio"], ["skeleton"]))
    await page.evaluate(() => {
        const scene = window.__gri79Game.scene.getScene("Game")
        const [lucio] = scene.playerTeam.getChildren()
        const [target] = scene.enemyTeam.getChildren()
        lucio.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.7)
        // Straight above Lucio's bubble start point: the line of the nova bubble launched at -90°.
        target.body.reset(lucio.x, lucio.y - 16 - 200)
        // Disable basic shots before the first live frame, including while Playwright starts the fight.
        lucio.landAttack = () => undefined
    })
    await startFight(page)
    const result = await page.evaluate(async () => {
        const { PoisonBubble } = await import("/src/game/objects/Projectile/PoisonBubble.ts")
        const { PoisonHit } = await import("/src/game/fx/PoisonHit.ts")
        const game = window.__gri79Game
        const scene = game.scene.getScene("Game")
        const lucio = scene.playerTeam.getChildren().find((creature) => creature.name === "lucio")
        const target = scene.enemyTeam.getChildren()[0]
        lucio.takeDamage = () => 0
        target.maxHealth = 1e7
        target.health = 1e7
        lucio.mana = lucio.maxMana
        const round = (point) => (point ? { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 } : point)
        let step = 0
        const realFireAtAngle = PoisonBubble.prototype.fireAtAngle
        const realOnHit = PoisonBubble.prototype.onHit
        const bubbles = []
        const hits = []
        const pending = new Map()
        // headlessStep advances the tween but skips rendering. Replay the actual Graphics buffer on
        // a transparent canvas and inspect filled green drops (excluding their shadows and glints).
        function readSplash(graphic, at) {
            if (!graphic.active || !graphic.visible || !graphic.commandBuffer.length) return null
            const canvas = document.createElement("canvas")
            canvas.width = scene.scale.width
            canvas.height = scene.scale.height
            const ctx = canvas.getContext("2d", { willReadFrequently: true })
            const drops = []
            const strokes = []
            let ring, circle
            ctx.arc = function (x, y, radius, ...args) {
                CanvasRenderingContext2D.prototype.arc.call(this, x, y, radius, ...args)
                const center = this.getTransform().transformPoint({ x, y })
                // generateTexture scrolls its camera to the Graphics object's origin.
                circle = round({ x: center.x + graphic.x, y: center.y + graphic.y })
            }
            ctx.stroke = function () {
                // Isolate this stroke from the filled ellipse and any previous outline. Count only
                // pixels whose alpha increases outside the impact core, in each quadrant around it.
                const half = 80
                const x = Math.round(at.x - graphic.x), y = Math.round(at.y - graphic.y)
                const snapshot = () => this.getImageData(x - half, y - half, half * 2, half * 2).data
                const before = snapshot()
                CanvasRenderingContext2D.prototype.stroke.call(this)
                const after = snapshot()
                const quadrants = [0, 0, 0, 0]
                for (let i = 3; i < after.length; i += 4) {
                    if (after[i] - before[i] < 8) continue
                    const pixel = (i - 3) / 4
                    const dx = pixel % (2 * half) - half
                    const dy = Math.floor(pixel / (2 * half)) - half
                    if (dx * dx + dy * dy >= 10 ** 2) quadrants[Number(dx >= 0) + 2 * Number(dy >= 0)]++
                }
                strokes.push({ shape: circle ? "circle" : "ellipse", quadrants })
                if (circle) ring = circle
                circle = null
            }
            ctx.fill = function () {
                CanvasRenderingContext2D.prototype.fill.call(this)
                if (circle && this.fillStyle.startsWith("rgba(102, 255, 153, ")) drops.push(circle)
                circle = null
            }
            graphic.generateTexture(canvas)
            const alpha = ctx.getImageData(Math.round(at.x - graphic.x), Math.round(at.y - graphic.y), 1, 1).data[3]
            // The initial buffer contains only default styles until the tween's first update.
            return ring || drops.length || alpha ? { step, ring, strokes, drops, alpha } : null
        }
        PoisonBubble.prototype.fireAtAngle = function (angle, ...rest) {
            const result = realFireAtAngle.call(this, angle, ...rest)
            if (this.owner === lucio) bubbles.push({ object: this, step, aimDeg: Math.round((angle * 180) / Math.PI * 10) / 10, from: round({ x: this.startX, y: this.startY }), lucioAt: round(lucio) })
            return result
        }
        PoisonBubble.prototype.onHit = function (victim, ...rest) {
            if (this.owner !== lucio) return realOnHit.call(this, victim, ...rest)
            const at = round(this)
            const graphicsBefore = new Set(scene.children.list.filter((child) => child.type === "Graphics"))
            const result = realOnHit.call(this, victim, ...rest)
            const splash = scene.children.list.filter((child) => child.type === "Graphics" && !graphicsBefore.has(child) && child.active)
            const bubble = bubbles.find((entry) => entry.object === this)
            hits.push({ step, state: scene.state, victim: victim?.name ?? null, onTarget: victim === target, bubbleAt: at, victimAt: round(victim), aimDeg: bubble?.aimDeg ?? null, from: bubble?.from ?? null, splashGraphics: splash.length, splashDepth: splash[0]?.depth ?? null, destroyedAfter: !this.active })
            if (splash.length === 1) pending.set(splash[0], hits.at(-1))
            return result
        }
        // Damage text and hit FX of each damage row on the skeleton (pooled containers placed with
        // `setPosition` by `showDamageText`; `scene.onHitFx`).
        const probe = scene.add.container(0, 0)
        const containerProto = Object.getPrototypeOf(probe)
        probe.destroy()
        const realSetPosition = containerProto.setPosition
        const realOnHitFx = scene.onHitFx
        let capturing = null
        containerProto.setPosition = function (x, y, ...rest) {
            const result = realSetPosition.call(this, x, y, ...rest)
            const front = this.list?.at?.(-1)
            if (capturing && front && typeof front.text === "string") capturing.texts.push({ text: front.text, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 })
            return result
        }
        scene.onHitFx = function (type, x, y, owner, ...rest) {
            const fx = realOnHitFx.call(this, type, x, y, owner, ...rest)
            if (capturing && fx instanceof PoisonHit && scene.children.exists(fx) && fx.active && fx.visible && fx.alpha > 0 && fx.texture.key === "poison" && fx.anims.isPlaying) {
                capturing.fx.push({ type: fx.texture.key, ...round(fx), owner: owner?.name ?? null, onVictim: owner === capturing.victim })
            }
            return fx
        }
        const pulses = []
        const realTakeDamage = target.takeDamage
        target.takeDamage = function (damage, source, type, crit, emit, label, ...rest) {
            const before = this.health
            const outer = capturing
            capturing = { victim: this, texts: [], fx: [] }
            const seen = capturing
            const victimAt = round(this)
            let result
            try {
                result = realTakeDamage.call(this, damage, source, type, crit, emit, label, ...rest)
            } finally {
                capturing = outer
            }
            if (source === lucio) pulses.push({ step, target: this.name, victimAt, type, label: label ?? null, damage: Math.round(damage), healthBefore: Math.round(before), healthAfter: Math.round(this.health), texts: seen.texts, fx: seen.fx })
            return result
        }
        const realDateNow = Date.now
        // A previous stepped fight can leave the tween timeline ahead of wall time. Rebase its
        // wall-clock origin, keeping elapsed tween time and the next scheduled frame intact.
        const syncTweens = (now) => {
            scene.tweens.prevTime = now
            scene.tweens.startTime = now - scene.tweens.time * 1000
        }
        let clock = realDateNow()
        syncTweens(clock)
        Date.now = () => clock
        game.loop.sleep()
        let time = performance.now()
        try {
            while (step < 60 * 20 && scene.state === "fighting" && (!hits.some((hit) => hit.onTarget) || pulses.length < 2 || pending.size)) {
                time += 1000 / 60
                clock += 1000 / 60
                step += 1
                game.headlessStep(time, 1000 / 60)
                for (const [graphic, hit] of pending) {
                    hit.splash = readSplash(graphic, hit.bubbleAt)
                    if (hit.splash || !graphic.active) pending.delete(graphic)
                }
            }
        } finally {
            Date.now = realDateNow
            syncTweens(realDateNow())
            game.loop.wake()
            PoisonBubble.prototype.fireAtAngle = realFireAtAngle
            PoisonBubble.prototype.onHit = realOnHit
            containerProto.setPosition = realSetPosition
            scene.onHitFx = realOnHitFx
            target.takeDamage = realTakeDamage
        }
        const out = { steps: step, abilityName: lucio.abilityName, launched: bubbles.map(({ object, ...entry }) => entry), hits, pulses }
        scene.resetFloor?.()
        return out
    })
    await page.waitForFunction(() => window.__gri79Game.scene.getScene("Game").state === "idle", null, { timeout: 300000 }).catch(() => problems.push("nova hit: the round did not go back to idle"))
    await sleep(1500)
    const hit = result.hits.find((entry) => entry.onTarget)
    if (result.launched.length !== NOVA_BUBBLES) problems.push(`nova hit: ${result.launched.length} bubbles launched, expected ${NOVA_BUBBLES}`)
    if (!hit) problems.push(`nova hit: no nova bubble hit the skeleton in ${result.steps} steps ${JSON.stringify(result.hits)}`)
    else {
        if (hit.state !== "fighting") problems.push(`nova hit: hit in state ${hit.state}`)
        // The bubble that hit is the one launched straight up, toward the skeleton.
        if (hit.aimDeg === null || angleGap(hit.aimDeg, -90) > ANGLE_TOLERANCE_DEG) problems.push(`nova hit: the hitting bubble was launched at ${hit.aimDeg}°, the skeleton is at -90°`)
        // Impact point: the bubble stands on the skeleton (its hitbox and the bubble's overlap there).
        if (Math.hypot(hit.bubbleAt.x - hit.victimAt.x, hit.bubbleAt.y - hit.victimAt.y) > 64) problems.push(`nova hit: bubble at ${JSON.stringify(hit.bubbleAt)}, skeleton at ${JSON.stringify(hit.victimAt)}`)
        const distance = (point) => Math.hypot(point.x - hit.bubbleAt.x, point.y - hit.bubbleAt.y)
        const splash = hit.splash
        if (splash && splash.step > hit.step + 3) problems.push(`nova hit: splash delayed from step ${hit.step} to ${splash.step}`)
        if (!splash?.ring || !splash.alpha || distance(splash.ring) > MARK_TOLERANCE) problems.push(`nova hit: no visible ring centered on impact ${JSON.stringify(hit)}`)
        for (const shape of ["ellipse", "circle"]) {
            const stroke = splash?.strokes.find((entry) => entry.shape === shape)
            if (!stroke || stroke.quadrants.some((count) => count < 4)) problems.push(`nova hit: invisible ${shape} stroke around impact: ${JSON.stringify(stroke)}`)
        }
        // Maximum travel plus wobble, at the bubble's visual scale.
        if (splash?.drops.length !== 12 || splash.drops.some((drop) => distance(drop) > (24 + 3) * 3)) problems.push(`nova hit: expected 12 drops around impact ${JSON.stringify(hit)}`)
        if (!hit.destroyedAfter) problems.push("nova hit: the bubble kept flying after the hit")
    }
    const poison = result.pulses.filter((pulse) => pulse.label === result.abilityName && pulse.type === "poison")
    if (poison.length !== result.pulses.length) problems.push(`nova hit: damage from Lucio that is not Poison Nova poison ${JSON.stringify(result.pulses.filter((pulse) => !poison.includes(pulse)))}`)
    if (!poison.length) problems.push("nova hit: no poison pulse on the skeleton")
    for (const [index, pulse] of poison.entries()) {
        const label = `nova poison ${index + 1}`
        if (hit && pulse.step < hit.step) problems.push(`${label}: before the bubble hit`)
        if (!(pulse.healthAfter < pulse.healthBefore)) problems.push(`${label}: no health lost (${pulse.healthBefore} -> ${pulse.healthAfter})`)
        problems.push(...damageMarkProblems(label, pulse))
    }
    return result
}

/**
 * The Poison Nova casting on screen, in a stepped fight (60 steps per game second): Lucio alone with full
 * mana against one skeleton. Records the casting clip the class plays (frames and rate), the step it
 * starts on, the step another animation replaces it and that animation, for the first casts.
 */
async function castingOnScreen(page, label) {
    log("casting on screen", label)
    await installRoster(page)
    await page.evaluate(() => window.__gri79Roster(["lucio"], ["skeleton"]))
    await page.evaluate(() => {
        const scene = window.__gri79Game.scene.getScene("Game")
        const [lucio] = scene.playerTeam.getChildren()
        const [target] = scene.enemyTeam.getChildren()
        lucio.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.7)
        target.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.4)
    })
    await startFight(page)
    const result = await page.evaluate(() => {
        const game = window.__gri79Game
        const scene = game.scene.getScene("Game")
        const lucio = scene.playerTeam.getChildren().find((creature) => creature.name === "lucio")
        for (const creature of [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]) {
            creature.takeDamage = () => 0
        }
        lucio.mana = lucio.maxMana
        const runs = []
        let run = null
        let step = 0
        const realDateNow = Date.now
        let clock = realDateNow()
        Date.now = () => clock
        game.loop.sleep()
        let time = performance.now()
        try {
            while (step < 60 * 30 && scene.state === "fighting" && runs.length < 2) {
                time += 1000 / 60
                clock += 1000 / 60
                step += 1
                game.headlessStep(time, 1000 / 60)
                const key = lucio.anims.currentAnim?.key ?? null
                const casting = Boolean(key?.includes("-casting-"))
                if (casting && !run) run = { key, texture: lucio.texture.key, framesInClip: lucio.anims.currentAnim.frames.length, msPerFrame: Math.round(lucio.anims.msPerFrame * 100) / 100, startStep: step }
                if (run && !casting) {
                    runs.push({ ...run, endStep: step, shownMs: Math.round(((step - run.startStep) * 1000) / 60), replacedBy: key, fullClipMs: Math.round(run.framesInClip * run.msPerFrame) })
                    run = null
                    lucio.mana = lucio.maxMana
                }
            }
        } finally {
            Date.now = realDateNow
            game.loop.wake()
        }
        scene.resetFloor?.()
        return { runs, steps: step }
    })
    await page.waitForFunction(() => window.__gri79Game.scene.getScene("Game").state === "idle", null, { timeout: 300000 }).catch(() => problems.push(`casting (${label}): the round did not go back to idle`))
    await sleep(1500)
    if (!result.runs.length) problems.push(`casting (${label}): the casting never played`)
    return result
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    // Lucio and the other migrated creatures (Arthas and Fandral now play atlases too) with legacy
    // ones: Silvia keeps her SVG sheet, the Armored Skeleton its LPC sheet and the Slime its procedural visual.
    const players = ["lucio", "lucio", "dranho", "iago", "arthas", "silvia"]
    const enemies = ["skeleton", "skeleton", "zombie", "armored_skeleton", "slime"]
    await page.evaluate(({ players, enemies }) => window.__gri79Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resources = await page.evaluate((names) => {
        const game = window.__gri79Game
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
    await page.evaluate(({ players, enemies }) => window.__gri79Roster([...players, "lucio", "iago", "dranho"], [...enemies, "skeleton", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await page.evaluate((names) => {
        const game = window.__gri79Game
        return Object.fromEntries(names.map((name) => [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]))
    }, MIGRATED.map((pilot) => pilot.name))
    for (const pilot of MIGRATED) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify({ textures: resources[pilot.name].textures, animations: resources[pilot.name].animations })) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    // Attacks and the Poison Nova in a real round (state "fighting"): one atlas Lucio and an ally against one
    // isolated monster with a large health pool. Nothing on Lucio is replaced (attack choice, landAttack,
    // PoisonBubble, castAbility): the script only watches the bubbles he fires and the animations he plays.
    log("battle", "attacks")
    await page.evaluate(() => window.__gri79Roster(["lucio", "iago"], ["skeleton"]))
    await page.evaluate(() => {
        const scene = window.__gri79Game.scene.getScene("Game")
        const [lucio, ally] = scene.playerTeam.getChildren()
        const [target] = scene.enemyTeam.getChildren()
        lucio.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.7)
        ally.body.reset(scene.scale.width * 0.35, scene.scale.height * 0.7)
        target.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.4)
    })
    await startFight(page)
    const attacks = await page.evaluate(async () => {
        const { PoisonBubble } = await import("/src/game/objects/Projectile/PoisonBubble.ts")
        const game = window.__gri79Game
        const scene = game.scene.getScene("Game")
        const lucio = scene.playerTeam.getChildren().find((creature) => creature.name === "lucio")
        const team = scene.playerTeam.getChildren()
        const enemies = scene.enemyTeam.getChildren()
        for (const creature of team) creature.takeDamage = () => 0
        for (const enemy of enemies) {
            enemy.maxHealth = 1e7
            enemy.health = 1e7
        }
        const round = (point) => (point ? { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 } : point)
        let step = 0
        const shots = []
        const casts = []
        const fired = []
        const realFire = PoisonBubble.prototype.fire
        const realFireAtAngle = PoisonBubble.prototype.fireAtAngle
        const realLand = lucio.landAttack
        const realCast = lucio.castAbility
        const realPlay = lucio.play
        let current = null
        // Every bubble Lucio fires, read after the real launch: the start point and position the projectile
        // took (`Projectile.fireAtAngle` sets them), the direction of its body velocity, and what he was doing
        // (landAttack or castAbility). `fire` aims through `fireAtAngle`: a bubble is counted once, by the
        // call that launched it.
        let launching = false
        const launched = (bubble, kind, aimAngle) => ({
            step,
            kind,
            during: current?.kind ?? null,
            from: round({ x: bubble.startX, y: bubble.startY }),
            at: round(bubble),
            lucioAt: round(lucio),
            active: bubble.active,
            aimDeg: Math.round((aimAngle * 180) / Math.PI * 10) / 10,
            velocityDeg: bubble.body ? Math.round((Math.atan2(bubble.body.velocity.y, bubble.body.velocity.x) * 180) / Math.PI * 10) / 10 : null,
            speed: bubble.body ? Math.round(Math.hypot(bubble.body.velocity.x, bubble.body.velocity.y) * 10) / 10 : null,
        })
        PoisonBubble.prototype.fire = function (target, ...rest) {
            const outer = launching
            launching = true
            try {
                return realFire.call(this, target, ...rest)
            } finally {
                launching = outer
                if (this.owner === lucio && !outer) fired.push(launched(this, "attack", Math.atan2(target.y - this.startY, target.x - this.startX)))
            }
        }
        PoisonBubble.prototype.fireAtAngle = function (angle, ...rest) {
            const outer = launching
            launching = true
            try {
                return realFireAtAngle.call(this, angle, ...rest)
            } finally {
                launching = outer
                if (this.owner === lucio && !outer) fired.push(launched(this, "nova", angle))
            }
        }
        lucio.landAttack = function (...args) {
            const key = this.anims.currentAnim?.key
            const action = key?.split("-")[1]
            current = { kind: "attack" }
            const before = fired.length
            try {
                return realLand.apply(this, args)
            } finally {
                current = null
                shots.push({ index: shots.length, step, state: scene.state, key, action, frame: this.anims.currentFrame?.index, configuredImpact: this.getAttackAnimationImpactFrame(action), facing: this.facing, lucioAt: round(this), bubbles: fired.slice(before) })
            }
        }
        const plays = []
        lucio.play = function (config, ...rest) {
            plays.push({ step, key: typeof config === "string" ? config : config.key, frameRate: typeof config === "string" ? null : (config.frameRate ?? null), repeat: typeof config === "string" ? null : (config.repeat ?? null) })
            return realPlay.call(this, config, ...rest)
        }
        lucio.castAbility = function (...args) {
            current = { kind: "nova" }
            const before = fired.length
            const playsBefore = plays.length
            try {
                return realCast.apply(this, args)
            } finally {
                current = null
                casts.push({ step, state: scene.state, facing: this.facing, lucioAt: round(this), bubbles: fired.slice(before), plays: plays.slice(playsBefore) })
            }
        }
        // A cast comes sooner: start the round with full mana.
        lucio.mana = lucio.maxMana
        const realDateNow = Date.now
        let clock = realDateNow()
        Date.now = () => clock
        game.loop.sleep()
        let time = performance.now()
        try {
            while (step < 60 * 40 && scene.state === "fighting" && (shots.length < 4 || casts.length < 1)) {
                time += 1000 / 60
                clock += 1000 / 60
                step += 1
                game.headlessStep(time, 1000 / 60)
            }
        } finally {
            Date.now = realDateNow
            game.loop.wake()
            PoisonBubble.prototype.fire = realFire
            PoisonBubble.prototype.fireAtAngle = realFireAtAngle
            lucio.landAttack = realLand
            lucio.castAbility = realCast
            lucio.play = realPlay
        }
        scene.resetFloor?.()
        return { shots, casts, steps: step, bubbleOffsetY: -16 }
    })
    await page.waitForFunction(() => window.__gri79Game.scene.getScene("Game").state === "idle", null, { timeout: 300000 }).catch(() => problems.push("attacks: the round did not go back to idle"))
    await sleep(1500)
    if (attacks.shots.length < 4) problems.push(`attacks: ${attacks.shots.length} attacks in ${attacks.steps} steps, expected 4`)
    for (const [index, shot] of attacks.shots.slice(0, 4).entries()) {
        const label = `attack ${index + 1} (${shot.key})`
        if (shot.state !== "fighting") problems.push(`${label}: landed in state ${shot.state}`)
        if (shot.frame !== shot.configuredImpact) problems.push(`${label}: landed on frame ${shot.frame}, configured ${shot.configuredImpact}`)
        if (shot.key !== `lucio-${shot.action}-${shot.facing}`) problems.push(`${label}: not the attack of his facing ${shot.facing}`)
        // Attacks alternate per unit (attackVariantAt), with no gameplay random draw.
        const expected = index % 2 === 0 ? attacks.shots[0].action : attacks.shots[0].action === "attacking1" ? "attacking2" : "attacking1"
        if (shot.action !== expected) problems.push(`${label}: played ${shot.action}, expected ${expected} (alternating)`)
        if (shot.bubbles.length !== 1) problems.push(`${label}: fired ${shot.bubbles.length} poison bubbles, expected 1`)
        for (const bubble of shot.bubbles) {
            if (bubble.kind !== "attack") problems.push(`${label}: bubble fired as ${bubble.kind}`)
            problems.push(...launchProblems(label, bubble, shot.lucioAt, attacks.bubbleOffsetY))
        }
    }
    const nova = attacks.casts[0]
    if (!nova) problems.push("nova: Lucio never cast Poison Nova")
    else {
        if (nova.state !== "fighting") problems.push(`nova: cast in state ${nova.state}`)
        const novaBubbles = nova.bubbles.filter((bubble) => bubble.kind === "nova")
        if (novaBubbles.length !== NOVA_BUBBLES || novaBubbles.length !== nova.bubbles.length) problems.push(`nova: ${novaBubbles.length} bubbles in every direction of ${nova.bubbles.length} fired, expected ${NOVA_BUBBLES}`)
        for (const bubble of novaBubbles) {
            if (bubble.step !== nova.step) problems.push(`nova: a bubble left on step ${bubble.step}, the cast on ${nova.step}`)
            problems.push(...launchProblems("nova", bubble, nova.lucioAt, attacks.bubbleOffsetY))
        }
        problems.push(...spreadProblems("nova", novaBubbles))
        const casting = nova.plays.find((play) => play.key === `lucio-casting-${nova.facing}`)
        if (!casting) problems.push(`nova: the casting of his facing (${nova.facing}) was not played by name ${JSON.stringify(nova.plays)}`)
        else if (casting.repeat !== 0) problems.push(`nova: casting played with repeat ${casting.repeat}`)
    }
    // How long the casting stays on screen is compared with the legacy visual in the reversal section
    // (`castingOnScreen`, same fight with each visual).
    attacks.castingOnScreen = await castingOnScreen(page, "atlas")
    // A Poison Nova bubble followed from its real launch to an isolated target: hit, splash and poison.
    attacks.novaHit = await novaHitCheck(page)
    await page.evaluate(({ players, enemies }) => window.__gri79Roster(players, enemies), { players, enemies })
    // The fight itself, stepped deterministically.
    log("battle", "fight")
    await startFight(page)
    // Combat capture: a real frame while the round is still being fought, with atlas and legacy units on the field.
    // Capture the first live frame before the skeletons can die outside the stepped observation.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => {
        window.__gri79Game.loop.sleep()
        resolve()
    })))
    // Which visual each unit on screen actually plays: the definition the registry holds for it (an atlas
    // or a legacy sheet) and the frame it shows (atlas frames are named, legacy frames are indexed).
    const onScreen = () =>
        page.evaluate(async () => {
            const { CreatureVisualRegistry } = await import("/src/game/creature/visual/CreatureVisualRegistry.ts")
            const { JsonAtlasCreatureVisualDefinition } = await import("/src/game/creature/visual/JsonAtlasCreatureVisualDefinition.ts")
            const scene = window.__gri79Game.scene.getScene("Game")
            const view = scene.cameras.main.worldView
            return {
                state: scene.state,
                units: [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
                    .filter((creature) => creature.active && creature.visible && creature.alpha > 0 && view.contains(creature.x, creature.y))
                    .map((creature) => {
                        const atlas = CreatureVisualRegistry.get(creature.name) instanceof JsonAtlasCreatureVisualDefinition
                        const namedFrame = /^(idle|walking|attacking1|attacking2|casting)_(up|down|left|right)_\d+$/.test(String(creature.frame?.name))
                        return { name: creature.name, visual: atlas ? "atlas" : "legacy", frame: creature.frame?.name, consistent: atlas === namedFrame }
                    }),
            }
        })
    const captureState = await onScreen()
    await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-lucio.png"), timeout: 120000 })
    const afterCapture = await onScreen()
    const stillFighting = afterCapture.state === "fighting"
    if (captureState.state !== "fighting" || !stillFighting) problems.push(`battle capture: taken in state ${captureState.state}, not while fighting`)
    for (const shown of [captureState, afterCapture]) {
        if (!shown.units.some((unit) => unit.name === "lucio" && unit.visual === "atlas")) problems.push(`battle capture: no atlas Lucio on screen ${JSON.stringify(shown.units)}`)
        if (!shown.units.some((unit) => unit.visual === "legacy")) problems.push(`battle capture: no unit with a legacy visual on screen ${JSON.stringify(shown.units)}`)
        for (const unit of shown.units) if (!unit.consistent) problems.push(`battle capture: ${unit.name} registered as ${unit.visual} but shows frame ${unit.frame}`)
    }
    const combat = await page.evaluate(() => {
        const game = window.__gri79Game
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
                    if (!creature.__gri79Boss) (bodies[creature.name] ??= new Set()).add(`${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}`)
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
    return { units, resources, resourcesAfterRepeats, attacks, capture: { ...captureState, stillFightingAfterCapture: stillFighting }, combat }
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
        // The list now holds every migrated creature of main: the toggle may sit below the fold of the
        // menu, so it is scrolled to and clicked on the input itself.
        if ((await toggle.isChecked()) !== legacyNames.includes(pilot.name)) {
            await toggle.scrollIntoViewIfNeeded()
            await toggle.dispatchEvent("click")
        }
    }
    await Promise.all([page.waitForEvent("load", { timeout: 120000 }), page.getByRole("button", { name: "aplicar e recarregar" }).click()])
    await page.getByRole("button", { name: "Continuar" }).click({ timeout: 180000 })
    await waitGame(page)
}

const readRun = async () => {
    const { characterPortraitPath } = await import("/src/game/creature/visual/CreatureVisualMigration.ts")
    const game = window.__gri79Game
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
        // The portrait CharacterAvatar shows for Lucio: it follows the same visual choice as the sprite.
        lucioPortrait: characterPortraitPath("lucio"),
        textures: Object.fromEntries(["dranho", "iago", "zombie", "skeleton", "lucio"].map((name) => {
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
    await page.evaluate(({ players, enemies }) => window.__gri79Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri79Game
        const scene = game.scene.getScene("Game")
        const roster = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
        // Nobody dies while measuring: the roster stays the reference composition.
        for (const creature of roster) creature.takeDamage = () => 0
        // Projectiles and their effects cost the same with both visuals and dominate the frame on the
        // headless software renderer (SwiftShader). The cost compares the visuals, so the poison bubbles are
        // not fired while measuring: the units still walk, attack, play the casting and animate.
        for (const creature of roster) {
            if (creature.name !== "lucio") continue
            creature.landAttack = () => undefined
            creature.castAbility = function () {
                this.playCastingAnimation()
            }
        }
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
    // A long sample can leave the round still resolving: the debug menu only works back in idle.
    await page.waitForFunction(() => window.__gri79Game.scene.getScene("Game").state === "idle", null, { timeout: 300000 }).catch(() => problems.push(`cost ${pilot.name} (${label}): the round did not go back to idle`))
    await sleep(1500)
    if (sample.measuredFrames < MIN_COST_FRAMES) {
        problems.push(`cost ${pilot.name} (${label}): the longest contiguous reference segment has ${sample.measuredFrames} frames, at least ${MIN_COST_FRAMES} needed (${sample.segments} segments, ${sample.totalFrames} frames)`)
        return { measuredFrames: sample.measuredFrames, totalFrames: sample.totalFrames }
    }
    return {
        condition: `state === "fighting" and the whole roster (${players.join(", ")} vs ${enemies.join(", ")}) alive, Lucio's poison bubbles not fired; metrics over the longest contiguous segment`,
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
        const scene = window.__gri79Game.scene.getScene("Game")
        window.__gri79Roster(["lucio", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const start = await page.evaluate(readRun)

    // Kept in the evidence as it is measured, so a later failure (the reversal) never loses it.
    const cost = (evidence.cost = {})
    for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    // Reversal: every pilot back to its legacy visual.
    await page.evaluate(() => {
        const scene = window.__gri79Game.scene.getScene("Game")
        window.__gri79Roster(["lucio", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const beforeSwitch = await page.evaluate(readRun)
    await switchVisuals(page, PILOTS.map((pilot) => pilot.name))
    const asLegacy = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")
    // The same fight with the legacy SVG: the casting must stay on screen exactly as long with both visuals.
    const castingLegacy = (evidence.castingLegacy = await castingOnScreen(page, "legacy"))
    const castingAtlas = evidence.battle?.attacks?.castingOnScreen
    if (castingAtlas) {
        const shown = (result) => result.runs.map((entry) => ({ frames: entry.framesInClip, msPerFrame: entry.msPerFrame, shownMs: entry.shownMs, fullClipMs: entry.fullClipMs }))
        if (JSON.stringify(shown(castingLegacy)) !== JSON.stringify(shown(castingAtlas))) problems.push(`casting: on screen ${JSON.stringify(shown(castingAtlas))} with the atlas, ${JSON.stringify(shown(castingLegacy))} with the SVG`)
        if (castingLegacy.runs.some((entry) => entry.texture !== "lucio") || castingAtlas.runs.some((entry) => entry.texture !== "lucio")) problems.push("casting: played on another texture")
    }

    await page.evaluate(() => {
        const scene = window.__gri79Game.scene.getScene("Game")
        window.__gri79Roster(["lucio", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const beforeBack = await page.evaluate(readRun)
    await switchVisuals(page, [])
    const backToAtlas = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-atlas.png"), timeout: 120000 })

    const sameRun = (left, right, label) => {
        for (const key of RUN_KEYS) if (left.stored[key] !== right.stored[key]) problems.push(`reversal ${label}: run key "${key}" changed`)
        if (JSON.stringify(left.hydrated) !== JSON.stringify(right.hydrated)) problems.push(`reversal ${label}: hydrated run differs ${JSON.stringify(left.hydrated)} vs ${JSON.stringify(right.hydrated)}`)
    }
    sameRun(beforeSwitch, asLegacy, "to legacy")
    sameRun(beforeBack, backToAtlas, "back to atlas")
    // Only Lucio goes back to his SVG sheet and old portrait; the other migrated creatures keep their atlas.
    if (!/^576x/.test(asLegacy.textures.lucio ?? "")) problems.push(`reversal: legacy lucio sheet not loaded ${JSON.stringify(asLegacy.textures)}`)
    if (asLegacy.lucioPortrait !== "portraits/lucio.webp") problems.push(`reversal: legacy Lucio shows portrait ${asLegacy.lucioPortrait}`)
    if (start.lucioPortrait !== "portraits/lucio-rig.webp" || backToAtlas.lucioPortrait !== "portraits/lucio-rig.webp") problems.push(`reversal: atlas Lucio shows portrait ${start.lucioPortrait} / ${backToAtlas.lucioPortrait}`)
    for (const name of ["dranho", "iago", "zombie", "skeleton"]) if (asLegacy.textures[name] !== start.textures[name]) problems.push(`reversal: ${name} changed visual with Lucio (${asLegacy.textures[name]} vs ${start.textures[name]})`)
    if (JSON.stringify(backToAtlas.textures) !== JSON.stringify(start.textures)) problems.push(`reversal: atlas textures not restored ${JSON.stringify(backToAtlas.textures)}`)
    if (backToAtlas.legacyChoice !== null) problems.push("reversal: the legacy choice was not cleared")
    await page.close()
    const summary = (run) => ({ hydrated: run.hydrated, textures: run.textures, lucioPortrait: run.lucioPortrait, legacyChoice: run.legacyChoice })
    return { cost, reversal: { start: summary(start), beforeSwitch: summary(beforeSwitch), asLegacy: summary(asLegacy), beforeBack: summary(beforeBack), backToAtlas: summary(backToAtlas) } }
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
writeFileSync(join(OUT, "lucio-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
