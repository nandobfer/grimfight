// GRI-74 evidence: Melisandre migrated to her rig atlas (a character replacing a standard SVG sheet), in
// /preview and in real fights, next to the other migrated creatures (Dranho, Iago, Zombie, Skeleton)
// and to creatures that keep their legacy visuals.
//
//   GF_URL=http://127.0.0.1:7156/ GF_OUT=<dir> node melisandre-check.mjs
//
// Adapted from docs/evidence/gri-73/jacrost-check.mjs (left untouched: it documents GRI-73). Runs
// against the Vite dev server of this branch and imports the game registries from it (/src/...).
//
// 1. Preview: /preview/creature-melisandre (legacy SVG | atlas, five actions) and /preview/creature-pilotos.
//    Captures, frame stepping, realign and impact.
// 2. Load: Melisandre's legacy SVG and atlas N times in a probe scene of the running game.
// 3. Battle (atlas): Melisandre with migrated and legacy creatures. Texture, initial frame, size, origin,
//    body, depth, animations, repeats; her attacks through the game's own attack path (the Fireball
//    leaves from her position on the impact frame of the attack, attacks alternating) and Fire
//    Empowerment in a real round (the status and its fire aura on the allies with the lowest health).
// 4. Battle cost: 6 Melisandres with the atlas and with the legacy SVG (debug menu switch).
// 5. Reversal: the debug menu switches Melisandre to her legacy SVG and portrait and back; the saved run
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
const MIN_COST_FRAMES = Number(process.env.GF_MIN_COST_FRAMES ?? 60)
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
    { name: "melisandre", kind: "character", legacy: { path: "spritesheets/characters/melisandre.svg", layout: "svg" } },
]
/** The creature this change migrates. */
const MELISANDRE = MIGRATED.find((creature) => creature.name === "melisandre")
const PILOTS = [MELISANDRE]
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
        Object.defineProperty(window, "__gri74Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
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
    await page.waitForFunction(() => window.__gri74Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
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
/** Grid pixels kept around each of Melisandre's cells in her capture (her counter sits below the sprite). */
const CELL_PADDING = { side: 12, top: 12, bottom: 44 }
const TILE_ACTIONS = ["idle", "walking", "attacking1", "attacking2", "casting"]
const TILE_DIRECTIONS = ["up", "left", "down", "right"]

/**
 * Captures Melisandre's own cells in the pilots view. The pilots grid is far wider than the window and
 * its canvas only paints the visible part, with her column inside each action/direction box. So the
 * preview is scrolled to each of her 20 atlas cells and that cell (with its counter) is taken as it is
 * painted there; the 20 crops are joined into `<name>.png` (rows: actions; columns: directions). Every
 * cell must be fully visible after scrolling and drawn in its crop (enough pixels differ from the cell
 * background).
 */
async function captureCreatureCells(page, name, creature) {
    const sharp = createRequire(process.env.GF_SHARP_FROM ?? "/work/package.json")("sharp")
    const spacer = page.getByTestId("preview-compare-viewport").locator("xpath=..")
    const size = await spacer.evaluate((element) => ({ width: element.offsetWidth, height: element.offsetHeight }))
    const cells = await page.evaluate((key) => {
        const scene = window.__gri74Game.scene.getScenes(true)[0]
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
    const activeScene = () => page.waitForFunction(() => window.__gri74Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri74Game.scene.getScenes(true)[0]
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
            const scene = window.__gri74Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length
        })

    for (const view of [...PILOTS.map((pilot) => pilot.name), "pilotos"]) {
        log("preview", view)
        await page.goto(new globalThis.URL(`/preview/creature-${view}`, URL).href, { timeout: 300000 })
        await activeScene()
        await sleep(1200)
        const shots = []
        const melisandreCells = []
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
            // The pilots canvas only shows the start of the grid: Melisandre's own cells are captured too.
            if (view === "pilotos") melisandreCells.push(await captureCreatureCells(page, `preview-pilotos-melisandre-${zoom.split(" ")[0]}`, MELISANDRE.name))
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
        // and its stepping run never ends here: the frame stepping is checked on the melisandre view, and the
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
        if (view === "pilotos") melisandreCells.push(await captureCreatureCells(page, "preview-pilotos-melisandre-impact", MELISANDRE.name))

        // Expected sources come from the preview's own manifest (`previewAssets` + `compareSources`), so the
        // base may add atlases without this script knowing them, and swapping Melisandre for another atlas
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
        // Melisandre by name in both views: the legacy SVG and the atlas in her own, the atlas among the pilots.
        const melisandreKeys = view === "pilotos" ? ["preview-compare-atlas-melisandre"] : ["preview-compare-legacy-melisandre", "preview-compare-atlas-melisandre"]
        for (const key of melisandreKeys) if (!(expectedKeys ?? []).includes(key)) problems.push(`preview ${view}: ${key} is not in the manifest sources`)
        result[view] = { shots, ...(view === "pilotos" ? { melisandreCells } : {}), animations: { legacy: legacy.length, atlas: atlas.length }, sources: expectedKeys, stepped, attackSpritesOnImpact: `${onImpact}/${attackSprites}` }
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
            const game = window.__gri74Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri74-probe-${pilot.name}-${kind}-${run}`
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
        window.__gri74Roster = (players, enemies) => {
            const scene = window.__gri74Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) {
                scene.playerTeam.remove(creature, true, true)
            }
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri74-${name}-${index}`)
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
    const game = window.__gri74Game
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
        .waitForFunction(() => window.__gri74Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri74Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri74Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    // Melisandre and the other migrated creatures (Arthas and Fandral now play atlases too) with legacy
    // ones: Silvia keeps her SVG sheet, the Armored Skeleton its LPC sheet and the Slime its procedural visual.
    const players = ["melisandre", "melisandre", "dranho", "iago", "arthas", "silvia"]
    const enemies = ["skeleton", "skeleton", "zombie", "armored_skeleton", "slime"]
    await page.evaluate(({ players, enemies }) => window.__gri74Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resources = await page.evaluate((names) => {
        const game = window.__gri74Game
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
    await page.evaluate(({ players, enemies }) => window.__gri74Roster([...players, "melisandre", "iago", "dranho"], [...enemies, "skeleton", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await page.evaluate((names) => {
        const game = window.__gri74Game
        return Object.fromEntries(names.map((name) => [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]))
    }, MIGRATED.map((pilot) => pilot.name))
    for (const pilot of MIGRATED) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify({ textures: resources[pilot.name].textures, animations: resources[pilot.name].animations })) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    // Attacks and Fire Empowerment in a real round (state "fighting"): one atlas Melisandre and a wounded
    // ally against one isolated monster, the only target any Fireball can hit (review round 1 of plan v2:
    // each hit is also tied to the target Melisandre aimed at when she fired). Nothing on Melisandre is stubbed (attack choice, landAttack,
    // Fireball, its hit, castAbility and FireEmpowerment): the script only watches. The team is kept alive
    // and the monsters get a large health pool, so the round lasts through four hits and two casts.
    log("battle", "attacks")
    await page.evaluate(() => window.__gri74Roster(["melisandre", "iago"], ["skeleton"]))
    await page.evaluate(() => {
        const scene = window.__gri74Game.scene.getScene("Game")
        const [melisandre, ally] = scene.playerTeam.getChildren()
        const [target] = scene.enemyTeam.getChildren()
        melisandre.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.7)
        ally.body.reset(scene.scale.width * 0.35, scene.scale.height * 0.7)
        target.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.4)
    })
    await startFight(page)
    const attacks = await page.evaluate(async () => {
        const { FireEmpowerment } = await import("/src/game/objects/StatusEffect/FireEmpowerment.ts")
        const game = window.__gri74Game
        const scene = game.scene.getScene("Game")
        const melisandre = scene.playerTeam.getChildren().find((creature) => creature.name === "melisandre")
        const ally = scene.playerTeam.getChildren().find((creature) => creature !== melisandre)
        const team = [melisandre, ally]
        const enemies = scene.enemyTeam.getChildren()
        for (const creature of team) creature.takeDamage = () => 0
        // The ally is the one with the lowest health: the empowerment picks the most wounded allies first.
        ally.health = ally.maxHealth * 0.4
        for (const enemy of enemies) {
            enemy.maxHealth = 1e7
            enemy.health = 1e7
        }
        const round = (point) => (point ? { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 } : point)
        const shots = []
        // Damage on the enemies, sorted by what dealt it: the Fireball of a given shot (`hits`, tied to the
        // Fireball instance whose onHit is running), the bonus fire of the empowerment (`bonuses`, its own
        // label) or anything else credited to Melisandre (`other`).
        const hits = []
        const bonuses = []
        const other = []
        const casts = []
        let step = 0
        const realLand = melisandre.landAttack
        const realCast = melisandre.castAbility
        const realAdd = scene.projectiles.add
        let pending = null
        /** The Fireball whose onHit is running, with the shot that fired it. */
        let hitting = null
        const empowerment = (creature) => [...creature.statusEffects].find((effect) => effect instanceof FireEmpowerment && effect.user === melisandre)
        scene.projectiles.add = function (child, ...rest) {
            // Projectiles register themselves while built: only the ones built during landAttack count.
            if (pending) pending.balls.push(child)
            return realAdd.call(this, child, ...rest)
        }
        melisandre.landAttack = function (...args) {
            const key = this.anims.currentAnim?.key
            const action = key?.split("-")[1]
            // The target she aims at when she fires (`this.target`, the one `Projectile.fire` flies toward).
            const aimed = this.target
            pending = { index: shots.length, step, state: scene.state, key, action, frame: this.anims.currentFrame?.index, configuredImpact: this.getAttackAnimationImpactFrame(action), facing: this.facing, melisandreAt: { x: this.x, y: this.y }, aimed, aimedName: aimed?.name ?? null, aimedIndex: enemies.indexOf(aimed), empoweredAtShot: Boolean(empowerment(this)), balls: [] }
            realLand.apply(this, args)
            const record = pending
            pending = null
            record.balls = record.balls.map((ball, ballIndex) => {
                const tracked = { object: ball, type: ball.constructor?.name, from: { x: ball.x, y: ball.y }, path: [], shot: record.index, ball: ballIndex, aimed: record.aimed, collidedWith: [] }
                const realOnHit = ball.onHit
                ball.onHit = function (target, ...rest) {
                    tracked.collidedWith.push({ step, target: target?.name ?? null, isAimed: target === tracked.aimed })
                    hitting = tracked
                    try {
                        return realOnHit.call(this, target, ...rest)
                    } finally {
                        hitting = null
                    }
                }
                return tracked
            })
            shots.push(record)
        }
        // Fire auras, one per empowered ally: the aura of that ally's own FireEmpowerment. Every ellipse it
        // draws is recorded, so its drawn center is compared with that same ally.
        const auras = []
        const watchAura = (creature, castIndex) => {
            const aura = empowerment(creature)?.aura
            const graphic = aura?.graphic
            if (!graphic || auras.some((entry) => entry.graphic === graphic)) return
            const entry = { ally: creature, allyName: creature.name, castIndex, graphic, auraTarget: aura.target === creature, ellipses: [], samples: [] }
            const realStroke = graphic.strokeEllipse
            graphic.strokeEllipse = function (x, y, ...rest) {
                entry.ellipses.push({ step, x, y })
                return realStroke.call(this, x, y, ...rest)
            }
            auras.push(entry)
        }
        melisandre.castAbility = function (...args) {
            const before = team.map((creature) => ({ name: creature.name, empowered: Boolean(empowerment(creature)), attackSpeed: creature.attackSpeed, healthRatio: Math.round((creature.health / creature.maxHealth) * 100) / 100 }))
            const childrenBefore = new Set(scene.children.list)
            const result = realCast.apply(this, args)
            const built = scene.children.list.filter((child) => !childrenBefore.has(child) && child.type === "Graphics")
            for (const creature of team) watchAura(creature, casts.length)
            casts.push({
                step,
                state: scene.state,
                melisandreAt: round({ x: this.x, y: this.y }),
                allies: team.map((creature, index) => ({ ...before[index], empoweredAfter: Boolean(empowerment(creature)), attackSpeedAfter: Math.round(creature.attackSpeed * 1000) / 1000, at: round(creature) })),
                graphicsBuilt: built.length,
                // Each newly empowered ally's own aura is one of the Graphics this cast built.
                aurasOfAllies: team.filter((creature, index) => !before[index].empowered).map((creature) => ({ ally: creature.name, builtByThisCast: built.includes(empowerment(creature)?.aura?.graphic) })),
                castingAfter: this.casting,
            })
            return result
        }
        // The damage text and the hit FX each damage row produces: damage numbers are pooled containers placed
        // with `setPosition` (`showDamageText`), the hit FX goes through `scene.onHitFx`. Both are recorded
        // while a damage row runs, so they can be compared with the creature that took the damage.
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
            if (capturing) capturing.fx.push({ type, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, owner: owner?.name ?? null, onVictim: owner === capturing.victim })
            return realOnHitFx.call(this, type, x, y, owner, ...rest)
        }
        const realTakeDamage = enemies.map((enemy) => enemy.takeDamage)
        enemies.forEach((enemy, index) => {
            enemy.takeDamage = function (damage, source, type, crit, emit, label, ...rest) {
                const before = this.health
                const outer = capturing
                capturing = { victim: this, texts: [], fx: [] }
                const at = round({ x: this.x, y: this.y })
                const seen = capturing
                let result
                try {
                    result = realTakeDamage[index].call(this, damage, source, type, crit, emit, label, ...rest)
                } finally {
                    capturing = outer
                }
                if (source !== melisandre) return result
                const row = {
                    step,
                    target: this.name,
                    victimIndex: index,
                    victimAt: at,
                    damage: Math.round(damage),
                    type,
                    label: label ?? null,
                    healthBefore: Math.round(before),
                    healthAfter: Math.round(this.health),
                    texts: seen.texts,
                    fx: seen.fx,
                    empowered: Boolean(empowerment(melisandre)),
                }
                if (label === melisandre.abilityName) bonuses.push({ ...row, duringShot: hitting?.shot ?? null, onAimed: hitting ? this === hitting.aimed : null })
                else if (hitting) hits.push({ ...row, shot: hitting.shot, ball: hitting.ball, ballAt: round(hitting.object), onAimed: this === hitting.aimed, aimedName: hitting.aimed?.name ?? null })
                else other.push(row)
                return result
            }
        })
        const castingKeys = new Set()
        const hitShot = (index) => hits.some((hit) => hit.shot === index && hit.healthAfter < hit.healthBefore)
        // Once the auras are sampled at the cast, the ally is moved across the board: its aura must follow.
        let moved = null
        // Stepped at 60 steps per game second; `Date.now()` follows the stepped clock, as in a 60 fps game.
        const realDateNow = Date.now
        let clock = realDateNow()
        Date.now = () => clock
        game.loop.sleep()
        let time = performance.now()
        try {
            while (step < 60 * 40 && scene.state === "fighting" && (shots.length < 4 || ![0, 1, 2, 3].every(hitShot) || casts.length < 1 || !moved?.sampled || !hits.some((hit) => hit.empowered))) {
                time += 1000 / 60
                clock += 1000 / 60
                step += 1
                const positionsBefore = new Map(team.map((creature) => [creature, { x: creature.x, y: creature.y }]))
                game.headlessStep(time, 1000 / 60)
                if (melisandre.casting && melisandre.anims.currentAnim) castingKeys.add(melisandre.anims.currentAnim.key)
                for (const shot of shots) for (const ball of shot.balls) if (ball.object.active && ball.path.length < 600) ball.path.push({ x: ball.object.x, y: ball.object.y })
                // Each aura's first ellipse of this step is its drawn center (the outer ring).
                for (const aura of auras) {
                    const drawn = aura.ellipses.find((ellipse) => ellipse.step === step)
                    if (!drawn || !aura.graphic.active) continue
                    if (aura.samples.length < 6 || (moved && !moved.sampled && aura.ally === ally)) {
                        aura.samples.push({ step, drawn: round(drawn), allyBefore: round(positionsBefore.get(aura.ally)), allyAfter: round(aura.ally), depth: aura.graphic.depth, allyDepth: aura.ally.depth, afterMove: Boolean(moved && aura.ally === ally) })
                    }
                    aura.ellipses.length = 0
                }
                if (moved && !moved.sampled && auras.find((aura) => aura.ally === ally)?.samples.some((sample) => sample.afterMove)) moved.sampled = true
                if (!moved && auras.length && auras.every((aura) => aura.samples.length >= 3)) {
                    const from = { x: ally.x, y: ally.y }
                    ally.body.reset(ally.x + (ally.x < scene.scale.width / 2 ? 96 : -96), ally.y - 48)
                    moved = { ally: ally.name, step, from: round(from), to: round(ally), sampled: false }
                }
            }
        } finally {
            Date.now = realDateNow
            game.loop.wake()
            containerProto.setPosition = realSetPosition
            scene.onHitFx = realOnHitFx
            melisandre.landAttack = realLand
            melisandre.castAbility = realCast
            scene.projectiles.add = realAdd
            enemies.forEach((enemy, index) => (enemy.takeDamage = realTakeDamage[index]))
        }
        const result = {
            shots: shots.map(({ aimed, ...shot }) => ({
                ...shot,
                melisandreAt: round(shot.melisandreAt),
                balls: shot.balls.map((ball) => {
                    const last = ball.path.at(-1) ?? ball.from
                    return { type: ball.type, from: round(ball.from), flewPx: Math.round(Math.hypot(last.x - ball.from.x, last.y - ball.from.y)), collidedWith: ball.collidedWith }
                }),
            })),
            enemies: enemies.map((enemy) => enemy.name),
            hits,
            bonuses,
            other,
            casts,
            auras: auras.map((aura) => ({ ally: aura.allyName, castIndex: aura.castIndex, auraTarget: aura.auraTarget, samples: aura.samples })),
            moved,
            castingKeys: [...castingKeys],
            steps: step,
        }
        scene.resetFloor?.()
        return result
    })
    await page.waitForFunction(() => window.__gri74Game.scene.getScene("Game").state === "idle", null, { timeout: 300000 }).catch(() => problems.push("attacks: the round did not go back to idle"))
    await sleep(1500)
    if (attacks.shots.length < 4) problems.push(`attacks: ${attacks.shots.length} attacks in ${attacks.steps} steps, expected 4`)
    for (const [index, shot] of attacks.shots.slice(0, 4).entries()) {
        const label = `attack ${index + 1} (${shot.key})`
        if (shot.state !== "fighting") problems.push(`${label}: landed in state ${shot.state}`)
        if (shot.frame !== shot.configuredImpact) problems.push(`${label}: landed on frame ${shot.frame}, configured ${shot.configuredImpact}`)
        if (shot.balls.length !== 1) problems.push(`${label}: ${shot.balls.length} fireballs fired, expected 1`)
        const ball = shot.balls[0]
        if (ball && (Math.abs(ball.from.x - shot.melisandreAt.x) > 1 || Math.abs(ball.from.y - shot.melisandreAt.y) > 1)) problems.push(`${label}: fireball left from ${JSON.stringify(ball.from)}, Melisandre at ${JSON.stringify(shot.melisandreAt)}`)
        // The damage of this shot is the one its own Fireball dealt when it hit, after it was fired.
        const own = attacks.hits.filter((hit) => hit.shot === index)
        if (own.length !== 1) problems.push(`${label}: its Fireball dealt ${own.length} hits, expected 1`)
        // The aimed target: the creature Melisandre aimed at when she fired, the one its Fireball collides
        // with, the one losing health, with the damage text and the hit FX on it.
        if (!shot.aimedName || shot.aimedIndex < 0) problems.push(`${label}: fired with no enemy aimed (${shot.aimedName})`)
        const collisions = ball?.collidedWith ?? []
        if (collisions.length !== 1 || !collisions[0].isAimed) problems.push(`${label}: its Fireball collided with ${JSON.stringify(collisions)}, expected the aimed ${shot.aimedName} only`)
        for (const hit of own) {
            if (!(hit.healthAfter < hit.healthBefore)) problems.push(`${label}: target health ${hit.healthBefore} -> ${hit.healthAfter}`)
            if (!(hit.step >= shot.step)) problems.push(`${label}: hit on step ${hit.step}, before the shot on step ${shot.step}`)
            if (hit.label === "Fire Empowerment") problems.push(`${label}: its hit carries the empowerment label`)
            if (!hit.onAimed || hit.victimIndex !== shot.aimedIndex) problems.push(`${label}: its Fireball damaged ${hit.target} (#${hit.victimIndex}), aimed at ${shot.aimedName} (#${shot.aimedIndex})`)
            problems.push(...damageMarkProblems(`${label} hit`, hit))
        }
    }
    // Fire Empowerment bonus fire: every Fireball hit while Melisandre is empowered carries exactly one bonus
    // row of Fire Empowerment, on the same victim and the same shot, with its own health loss, damage text
    // and hit FX; no hit before the cast (or after the buff ends) carries any.
    const empoweredHits = attacks.hits.filter((hit) => hit.empowered)
    if (!empoweredHits.length) problems.push("empowerment: no Fireball hit landed while Melisandre was empowered")
    if (!attacks.bonuses.length) problems.push("empowerment: no bonus fire from Fire Empowerment was dealt")
    for (const hit of attacks.hits) {
        const label = `attack ${hit.shot + 1}`
        const bonus = attacks.bonuses.filter((row) => row.duringShot === hit.shot)
        if (!hit.empowered) {
            if (bonus.length) problems.push(`${label}: bonus fire before the empowerment ${JSON.stringify(bonus)}`)
            continue
        }
        if (bonus.length !== 1) {
            problems.push(`${label}: ${bonus.length} bonus fire rows while empowered, expected 1`)
            continue
        }
        const [row] = bonus
        if (row.victimIndex !== hit.victimIndex || !row.onAimed) problems.push(`${label}: bonus fire on ${row.target} (#${row.victimIndex}), the hit on ${hit.target} (#${hit.victimIndex})`)
        if (!(row.healthAfter < row.healthBefore)) problems.push(`${label}: bonus fire health ${row.healthBefore} -> ${row.healthAfter}`)
        if (row.step !== hit.step) problems.push(`${label}: bonus fire on step ${row.step}, the hit on step ${hit.step}`)
        problems.push(...damageMarkProblems(`${label} bonus`, row))
    }
    for (const row of attacks.bonuses) if (row.duringShot === null) problems.push(`empowerment: bonus fire tied to no Fireball hit ${JSON.stringify(row)}`)
    const firstCastStep = attacks.casts[0]?.step ?? Infinity
    for (const hit of attacks.hits) if (hit.step < firstCastStep && hit.empowered) problems.push(`attack ${hit.shot + 1}: empowered before the first cast`)
    // Attacks alternate per unit (AttackVariant), with no draw from the gameplay RNG.
    const variants = attacks.shots.slice(0, 4).map((shot) => shot.action)
    if (variants.join() !== "attacking1,attacking2,attacking1,attacking2") problems.push(`attacks: ${variants.join()}, expected attacking1 and attacking2 alternating`)
    if (attacks.other.length) problems.push(`attacks: ${attacks.other.length} damage rows from Melisandre tied to no Fireball and no empowerment ${JSON.stringify(attacks.other)}`)
    // Fire Empowerment: cast in the round, every ally (both are among the most wounded) gets the status,
    // its attack speed bonus and its own fire aura.
    const cast = attacks.casts[0]
    if (!cast) problems.push("empowerment: Melisandre never cast Fire Empowerment")
    else {
        if (cast.state !== "fighting") problems.push(`empowerment: cast in state ${cast.state}`)
        for (const ally of cast.allies) {
            if (!ally.empoweredAfter) problems.push(`empowerment: ${ally.name} not empowered ${JSON.stringify(cast.allies)}`)
            if (!ally.empowered && !(ally.attackSpeedAfter > ally.attackSpeed)) problems.push(`empowerment: ${ally.name} attack speed ${ally.attackSpeed} -> ${ally.attackSpeedAfter}`)
        }
        for (const aura of cast.aurasOfAllies) if (!aura.builtByThisCast) problems.push(`empowerment: the aura of ${aura.ally} was not built by the cast`)
        if (cast.castingAfter) problems.push("empowerment: Melisandre still casting after the instant cast")
    }
    // Each aura belongs to its own ally and is drawn on that ally, at the cast and after the ally moves:
    // its drawn center has the ally's x and stays at one fixed height above the ally (the ally's position
    // at the start or the end of the step, since the ally may move during it), and its depth is that ally's
    // depth plus 2.
    const POSITION_TOLERANCE = 0.5
    if (attacks.auras.length !== (cast?.allies.length ?? 0)) problems.push(`empowerment: ${attacks.auras.length} auras for ${cast?.allies.length} empowered allies`)
    for (const aura of attacks.auras) {
        if (!aura.auraTarget) problems.push(`empowerment: the aura of ${aura.ally} follows another creature`)
        if (aura.samples.length < 3) problems.push(`empowerment: ${aura.samples.length} samples of the aura of ${aura.ally}`)
        // Per sample, the heights above the ally the drawn center can be (the ally at the start or the end of
        // the step, with the same x); one height must fit every sample.
        let common
        for (const sample of aura.samples) {
            const lifts = [sample.allyBefore, sample.allyAfter].filter((at) => Math.abs(sample.drawn.x - at.x) <= POSITION_TOLERANCE).map((at) => Math.round((at.y - sample.drawn.y) * 10) / 10)
            if (!lifts.length) problems.push(`empowerment: aura of ${aura.ally} drawn at ${JSON.stringify(sample.drawn)}, ally between ${JSON.stringify(sample.allyBefore)} and ${JSON.stringify(sample.allyAfter)} (step ${sample.step})`)
            common = common ? common.filter((lift) => lifts.some((other) => Math.abs(other - lift) <= POSITION_TOLERANCE)) : lifts
            if (sample.depth !== sample.allyDepth + 2) problems.push(`empowerment: aura of ${aura.ally} at depth ${sample.depth}, ally at ${sample.allyDepth} (step ${sample.step})`)
        }
        aura.liftAboveAlly = common?.[0] ?? null
        if (!common?.some((lift) => lift > 0)) problems.push(`empowerment: aura of ${aura.ally} not at one fixed height above its ally ${JSON.stringify(aura.samples)}`)
    }
    const movedAura = attacks.auras.find((aura) => aura.ally === attacks.moved?.ally)
    if (!attacks.moved?.sampled || !movedAura?.samples.some((sample) => sample.afterMove)) problems.push(`empowerment: the aura was not sampled after the ally moved ${JSON.stringify(attacks.moved)}`)
    else {
        const after = movedAura.samples.find((sample) => sample.afterMove)
        if (Math.hypot(after.drawn.x - movedAura.samples[0].drawn.x, after.drawn.y - movedAura.samples[0].drawn.y) < 40) problems.push(`empowerment: the aura of ${movedAura.ally} stayed near ${JSON.stringify(movedAura.samples[0].drawn)} after the ally moved`)
    }
    // Recorded only: the class never played a casting loop for this instant cast (legacy SVG included), and
    // this change keeps that behavior; the atlas casting clip serves the preview.
    log("battle", "animations while casting", attacks.castingKeys.join() || "none")
    await page.evaluate(({ players, enemies }) => window.__gri74Roster(players, enemies), { players, enemies })
    // The fight itself, stepped deterministically.
    log("battle", "fight")
    await startFight(page)
    // Combat capture: a real frame while the round is still being fought, with atlas and legacy units on the field.
    await sleep(2500)
    // Which visual each unit on screen actually plays: the definition the registry holds for it (an atlas
    // or a legacy sheet) and the frame it shows (atlas frames are named, legacy frames are indexed).
    const onScreen = () =>
        page.evaluate(async () => {
            const { CreatureVisualRegistry } = await import("/src/game/creature/visual/CreatureVisualRegistry.ts")
            const { JsonAtlasCreatureVisualDefinition } = await import("/src/game/creature/visual/JsonAtlasCreatureVisualDefinition.ts")
            const scene = window.__gri74Game.scene.getScene("Game")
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
    await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-melisandre.png"), timeout: 120000 })
    const afterCapture = await onScreen()
    const stillFighting = afterCapture.state === "fighting"
    if (captureState.state !== "fighting" || !stillFighting) problems.push(`battle capture: taken in state ${captureState.state}, not while fighting`)
    for (const shown of [captureState, afterCapture]) {
        if (!shown.units.some((unit) => unit.name === "melisandre" && unit.visual === "atlas")) problems.push(`battle capture: no atlas Melisandre on screen ${JSON.stringify(shown.units)}`)
        if (!shown.units.some((unit) => unit.visual === "legacy")) problems.push(`battle capture: no unit with a legacy visual on screen ${JSON.stringify(shown.units)}`)
        for (const unit of shown.units) if (!unit.consistent) problems.push(`battle capture: ${unit.name} registered as ${unit.visual} but shows frame ${unit.frame}`)
    }
    const combat = await page.evaluate(() => {
        const game = window.__gri74Game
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
                    if (!creature.__gri74Boss) (bodies[creature.name] ??= new Set()).add(`${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}`)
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
    const game = window.__gri74Game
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
        // The portrait CharacterAvatar shows for Melisandre: it follows the same visual choice as the sprite.
        melisandrePortrait: characterPortraitPath("melisandre"),
        textures: Object.fromEntries(["dranho", "iago", "zombie", "skeleton", "melisandre"].map((name) => {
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
    await page.evaluate(({ players, enemies }) => window.__gri74Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri74Game
        const scene = game.scene.getScene("Game")
        const roster = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
        // Nobody dies while measuring: the roster stays the reference composition.
        for (const creature of roster) creature.takeDamage = () => 0
        // Projectiles and their effects cost the same with both visuals and dominate the frame on the
        // headless software renderer (SwiftShader). The cost compares the visuals, so the fireballs are
        // not fired while measuring: the units still walk, attack, cast and animate.
        for (const creature of roster) if (creature.name === "melisandre") creature.landAttack = () => undefined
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
    await page.waitForFunction(() => window.__gri74Game.scene.getScene("Game").state === "idle", null, { timeout: 300000 }).catch(() => problems.push(`cost ${pilot.name} (${label}): the round did not go back to idle`))
    await sleep(1500)
    if (sample.measuredFrames < MIN_COST_FRAMES) {
        problems.push(`cost ${pilot.name} (${label}): the longest contiguous reference segment has ${sample.measuredFrames} frames, at least ${MIN_COST_FRAMES} needed (${sample.segments} segments, ${sample.totalFrames} frames)`)
    }
    return {
        condition: `state === "fighting" and the whole roster (${players.join(", ")} vs ${enemies.join(", ")}) alive, Melisandre's fireballs not fired; metrics over the longest contiguous segment`,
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
        const scene = window.__gri74Game.scene.getScene("Game")
        window.__gri74Roster(["melisandre", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const start = await page.evaluate(readRun)

    // Kept in the evidence as it is measured, so a later failure (the reversal) never loses it.
    const cost = (evidence.cost = {})
    for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    // Reversal: every pilot back to its legacy visual.
    await page.evaluate(() => {
        const scene = window.__gri74Game.scene.getScene("Game")
        window.__gri74Roster(["melisandre", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const beforeSwitch = await page.evaluate(readRun)
    await switchVisuals(page, PILOTS.map((pilot) => pilot.name))
    const asLegacy = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")

    await page.evaluate(() => {
        const scene = window.__gri74Game.scene.getScene("Game")
        window.__gri74Roster(["melisandre", "iago", "dranho"], ["skeleton", "zombie"])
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
    // Only Melisandre goes back to her SVG sheet and old portrait; the other migrated creatures keep their atlas.
    if (!/^576x/.test(asLegacy.textures.melisandre ?? "")) problems.push(`reversal: legacy melisandre sheet not loaded ${JSON.stringify(asLegacy.textures)}`)
    if (asLegacy.melisandrePortrait !== "portraits/melisandre.webp") problems.push(`reversal: legacy Melisandre shows portrait ${asLegacy.melisandrePortrait}`)
    if (start.melisandrePortrait !== "portraits/melisandre-rig.webp" || backToAtlas.melisandrePortrait !== "portraits/melisandre-rig.webp") problems.push(`reversal: atlas Melisandre shows portrait ${start.melisandrePortrait} / ${backToAtlas.melisandrePortrait}`)
    for (const name of ["dranho", "iago", "zombie", "skeleton"]) if (asLegacy.textures[name] !== start.textures[name]) problems.push(`reversal: ${name} changed visual with Melisandre (${asLegacy.textures[name]} vs ${start.textures[name]})`)
    if (JSON.stringify(backToAtlas.textures) !== JSON.stringify(start.textures)) problems.push(`reversal: atlas textures not restored ${JSON.stringify(backToAtlas.textures)}`)
    if (backToAtlas.legacyChoice !== null) problems.push("reversal: the legacy choice was not cleared")
    await page.close()
    const summary = (run) => ({ hydrated: run.hydrated, textures: run.textures, melisandrePortrait: run.melisandrePortrait, legacyChoice: run.legacyChoice })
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
writeFileSync(join(OUT, "melisandre-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
