// GRI-69 evidence: Fandral, the fire cat on his own feline rig, migrated from his SVG sheet to his rig
// atlas, in /preview and in real fights, next to the migrated creatures (Dranho, Iago, Zombie,
// Skeleton, Chichi) and to creatures that keep their legacy visuals.
//
//   GF_URL=http://127.0.0.1:7156/ GF_OUT=<dir> node fandral-check.mjs
//
// Adapted from docs/evidence/gri-65/chichi-check.mjs (left untouched: it documents GRI-65). Runs
// against the Vite dev server of this branch and imports the game registries from it (/src/...).
//
// 1. Preview: /preview/creature-fandral (legacy SVG | atlas) and /preview/creature-pilotos (every
//    rig atlas side by side). Captures, frame stepping, realign and impact, missing-frame check.
// 2. Load: Fandral's legacy sheet and atlas N times in a probe scene of the running game.
// 3. Battle (atlas): Fandral with migrated and legacy creatures. Texture, initial frame, size,
//    origin, body, depth, animations, repeats, a controlled attack of each variant, and the Flame
//    Slash in range and after the pounce (drawn on the target's cells, one impact, cleaned up).
// 4. Battle cost: 6 Fandrals with the atlas and with the legacy sheet (debug menu switch).
// 5. Reversal: the debug menu switches Fandral to his legacy sheet and back; the saved run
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
/** Largest canvas side of the comparison (`PREVIEW_MAX_CANVAS_SIZE`, src/preview/previewCompare.ts). */
const PREVIEW_MAX_CANVAS_SIZE = 4096
/** Committed assets of the checkout the dev server serves (run-in-docker.sh mounts it at /work). */
const ASSETS = process.env.GF_ASSETS ?? "/work/public/assets"
const ATLAS_FILES = { texture: "spritesheets/characters/fandral.png", json: "spritesheets/characters/fandral.json", legacy: "spritesheets/characters/fandral.svg", rigPortrait: "portraits/fandral-rig.webp", legacyPortrait: "portraits/fandral.webp" }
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
    { name: "chichi", kind: "character", legacy: { path: "spritesheets/characters/chichi.png", layout: "lpc" } },
    { name: "fandral", kind: "character", legacy: { path: "spritesheets/characters/fandral.svg", layout: "svg" } },
]
/** The creature this change migrates. */
const FANDRAL = MIGRATED.find((creature) => creature.name === "fandral")
const PILOTS = [FANDRAL]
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
// GRI-69: with more atlases in the catalog, the compare canvas reached the 4096 px cap and a
// 2200x1100 window left its bottom-right corner out of every part. The window is now as wide as
// the cap and tall enough for the grid, so the captures only scroll sideways inside the preview.
// The scroll container reaches the 4096 px cap and starts after the preview sidebar (about 390 px):
// a 4300 px window cut its last 183 px off, the last columns of a grid scrolled to its end. The
// window now holds the whole container.
const previewContext = await browser.newContext({ viewport: { width: 4600, height: 1700 } })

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
        Object.defineProperty(window, "__gri69Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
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
    await page.waitForFunction(() => window.__gri69Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(1500)
}

// ---------------------------------------------------------------------------------------------
// 1. Preview
// ---------------------------------------------------------------------------------------------
/**
 * Scrolls grid point (x, y) to the top-left of the visible area and returns the visible region
 * (locator.evaluate callback on the grid spacer). The compare canvas only covers the visible part of
 * the scroll container and its camera follows the scroll, so grid (spacer) coordinates are the
 * world coordinates of the scene; the region is also clipped to the canvas, where the grid is drawn.
 */
function placeCanvasPoint(element, { x, y }) {
    // Clipping ancestors (overflow other than visible) and the scrollers among them.
    const clippers = []
    for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
        const style = getComputedStyle(node)
        if (style.overflowX !== "visible" || style.overflowY !== "visible") clippers.push(node)
    }
    const page = document.scrollingElement
    const scrollerX = clippers.find((node) => node.scrollWidth > node.clientWidth) ?? page
    const scrollerY = clippers.find((node) => node.scrollHeight > node.clientHeight) ?? page
    const origin = (node) => (node === page ? { left: 0, top: 0 } : node.getBoundingClientRect())
    // Brings canvas point (x, y) to the top-left of the visible area of each scroller.
    for (let pass = 0; pass < 2; pass++) {
        const rect = element.getBoundingClientRect()
        scrollerX.scrollLeft += rect.left + x - origin(scrollerX).left - (scrollerX === page ? 0 : scrollerX.clientLeft)
        const after = element.getBoundingClientRect()
        scrollerY.scrollTop += after.top + y - origin(scrollerY).top - (scrollerY === page ? 0 : scrollerY.clientTop)
    }
    // GRI-69: the preview page itself can be taller than the window (its main area grows with the
    // scroll container), so the last rows of a tall grid also need the page scrolled.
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
    // Whole canvas pixels: the offsets are integers and the clip starts on them.
    const offsetX = Math.max(0, Math.round(left - canvasRect.left))
    const offsetY = Math.max(0, Math.round(top - canvasRect.top))
    const clipX = canvasRect.left + offsetX
    const clipY = canvasRect.top + offsetY
    return {
        clip: { x: clipX, y: clipY, width: Math.floor(right - clipX), height: Math.floor(bottom - clipY) },
        offset: { x: offsetX, y: offsetY },
    }
}

/**
 * Captures the whole compare grid. The grid (the spacer inside the scroll container) can be larger
 * than the canvas, which only covers the visible region and moves its camera with the scroll
 * (src/preview/PreviewPhaserCanvas.tsx). So it is captured in parts: the container (and the page) is
 * scrolled over the grid and each visible region is saved as `<name>-part<n>.png` with its grid
 * offset. The parts must cover every grid pixel, and every atlas cell of Fandral must lie inside the
 * parts; `stitch-captures.mjs` joins them into `<name>.webp` and checks those cells are drawn.
 */
async function captureCanvas(page, name) {
    // The grid spacer: the parent of the viewport the canvas lives in.
    const canvas = page.getByTestId("preview-compare-viewport").locator("xpath=..")
    // The parts are taken over several hundred ms: every sprite must stay paused on the same frame.
    const frames = () =>
        page.evaluate(() =>
            window.__gri69Game.scene
                .getScenes(true)[0]
                .children.list.filter((object) => object.type === "Sprite")
                .map((sprite) => `${sprite.anims.currentAnim?.key}:${sprite.anims.currentFrame?.index}:${sprite.anims.isPaused}`)
                .join("|")
        )
    const framesBefore = await frames()
    if (/:false(\||$)/.test(framesBefore)) problems.push(`capture ${name}: sprites still playing while the parts are captured`)
    const size = await canvas.evaluate((element) => ({ width: element.offsetWidth, height: element.offsetHeight }))
    // The canvas must cover the whole visible width of the container, or the last columns of the grid
    // stay undrawn at the furthest scroll. The preview sizes it from the container on resize; the
    // sizes are recorded, and a canvas narrower than the container is reported.
    const measureFit = () =>
        canvas.evaluate((element) => {
            const container = element.parentElement
            const drawn = element.querySelector("canvas")
            return { container: { width: container.clientWidth, height: container.clientHeight }, canvas: { width: drawn.clientWidth, height: drawn.clientHeight } }
        })
    const expectedSide = (grid, shown) => Math.min(grid, shown, PREVIEW_MAX_CANVAS_SIZE)
    const fits = (fit) => fit.canvas.width >= expectedSide(size.width, fit.container.width) && fit.canvas.height >= expectedSide(size.height, fit.container.height)
    const viewportFit = { before: await measureFit() }
    if (!fits(viewportFit.before)) {
        // The canvas was sized while the page laid out (narrower than the container it ends up in),
        // and the preview only resizes it when the container resizes. One pixel of container
        // resize, undone at once, makes the preview size it again (its ResizeObserver).
        await canvas.evaluate(async (element) => {
            const container = element.parentElement
            const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            const width = container.style.width
            container.style.width = `${container.clientWidth - 1}px`
            await frame()
            container.style.width = width
            await frame()
        })
        await sleep(300)
        viewportFit.afterResize = await measureFit()
    }
    const fit = viewportFit.afterResize ?? viewportFit.before
    if (!fits(fit)) problems.push(`capture ${name}: canvas ${fit.canvas.width}x${fit.canvas.height} does not cover the visible ${fit.container.width}x${fit.container.height} of the grid`)
    // Fandral's atlas sprites in grid coordinates (world = grid: the camera scrolls with the container).
    const fandralCells = await page.evaluate((creature) => {
        const scene = window.__gri69Game.scene.getScenes(true)[0]
        return scene.children.list
            .filter((object) => object.type === "Sprite" && object.texture.key === `preview-compare-atlas-${creature}`)
            .map((sprite) => {
                const bounds = sprite.getBounds()
                return { key: sprite.anims.currentAnim?.key, x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) }
            })
    }, FANDRAL.name)
    const parts = []
    const covered = []
    // GRI-69: the preview may move its scroll back after it is placed, so the point is placed again
    // right before the screenshot and the part records the region of that second placement.
    const shoot = async (x, y) => {
        await canvas.evaluate(placeCanvasPoint, { x, y })
        await sleep(400)
        const region = await canvas.evaluate(placeCanvasPoint, { x, y })
        await sleep(100)
        const file = `${name}-part${parts.length + 1}.png`
        await page.screenshot({ path: join(OUT, file), clip: region.clip, timeout: 120000 })
        const part = { file, x: region.offset.x, y: region.offset.y, width: Math.round(region.clip.width), height: Math.round(region.clip.height) }
        parts.push(part)
        covered.push(part)
        if (part.width <= 0 || part.height <= 0) throw new Error(`capture ${name}: empty region at ${x},${y}`)
        return part
    }
    const firstUncovered = () => {
        for (let y = 0; y < size.height; y += 4) for (let x = 0; x < size.width; x += 4) if (!covered.some((part) => x >= part.x && x < part.x + part.width && y >= part.y && y < part.y + part.height)) return { x, y }
        return undefined
    }
    for (let y = 0; y < size.height; ) {
        for (let x = 0; x < size.width; ) {
            const part = await shoot(x, y)
            // The container cannot scroll further: the coverage check reports what was left out.
            if (part.x + part.width <= x) break
            x = part.x + part.width
        }
        const reached = Math.max(...parts.map((part) => part.y + part.height))
        if (reached <= y) break
        y = reached
    }
    // Fill pass: one more part on each region the grid walk left out, at most one per part of the walk.
    // (A fixed bound of 12 left the last column of the bottom band out once the catalog reached
    // 32 atlases: the 2x pilots grid is 13 viewports wide.)
    const walked = parts.length
    for (let attempt = 0; attempt < walked; attempt++) {
        const missing = firstUncovered()
        if (!missing) break
        await shoot(missing.x, missing.y)
    }
    await canvas.evaluate((element) => {
        for (let node = element.parentElement; node; node = node.parentElement) {
            node.scrollLeft = 0
            node.scrollTop = 0
        }
        window.scrollTo(0, 0)
    })
    if ((await frames()) !== framesBefore) problems.push(`capture ${name}: a sprite changed frame between the first and the last part`)
    // Every canvas pixel lies in some part.
    const uncovered = []
    for (let y = 0; y < size.height; y += 4) for (let x = 0; x < size.width; x += 4) if (!covered.some((part) => x >= part.x && x < part.x + part.width && y >= part.y && y < part.y + part.height)) uncovered.push(`${x},${y}`)
    if (uncovered.length) problems.push(`capture ${name}: ${uncovered.length} sampled grid points outside every part (first ${uncovered[0]})`)
    const inside = (cell) => cell.x >= 0 && cell.y >= 0 && cell.x + cell.width <= size.width && cell.y + cell.height <= size.height
    const outside = fandralCells.filter((cell) => !inside(cell))
    if (fandralCells.length !== 20) problems.push(`capture ${name}: ${fandralCells.length} of 20 Fandral atlas cells in the scene`)
    if (outside.length) problems.push(`capture ${name}: ${outside.length} Fandral cells outside the captured grid (first ${outside[0].key})`)
    return { name, canvas: size, viewportFit, parts, covered: uncovered.length === 0, fandralCells }
}

async function previewChecks() {
    const page = await openPage(previewContext)
    const result = {}
    const activeScene = () => page.waitForFunction(() => window.__gri69Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri69Game.scene.getScenes(true)[0]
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
            const scene = window.__gri69Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length
        })

    for (const view of [...PILOTS.map((pilot) => pilot.name), "pilotos"]) {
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
        shots.push(await captureCanvas(page, `preview-${view}-impact`))

        result[view] = { shots, animations: { legacy: legacy.length, atlas: atlas.length }, stepped, attackSpritesOnImpact: `${onImpact}/${attackSprites}` }
        if (view === "pilotos") {
            // The collective route lists every rig atlas of the served manifest (the catalog grows as
            // creatures migrate): each one must show the five actions in the four directions, and
            // Fandral's column must be there.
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
            if (!expected.includes(FANDRAL.name)) problems.push(`preview pilotos: ${FANDRAL.name} is not in the served manifest`)
            for (const name of expected) {
                const cells = byCreature.get(name)?.size ?? 0
                if (cells !== 20) problems.push(`preview pilotos: ${name} shows ${cells} of 20 action/direction cells`)
            }
            for (const name of byCreature.keys()) if (!expected.includes(name)) problems.push(`preview pilotos: ${name} is drawn but not in the served manifest`)
            if (atlas.length !== expected.length * 20 || legacy.length !== 0) problems.push(`preview pilotos: expected 0 legacy + ${expected.length * 20} atlas animations, got ${legacy.length} + ${atlas.length}`)
            result.pilotosExpected = expected
            result.pilotosCreatures = [...byCreature.keys()].sort()
            result.pilotosFandralCells = byCreature.get(FANDRAL.name)?.size ?? 0
        } else {
            // The SVG sheet has the five actions in the four directions, like the atlas.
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
            const game = window.__gri69Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri69-probe-${pilot.name}-${kind}-${run}`
                    const scene = game.scene.add(probe, {}, true)
                    // Same loader path as the Preloader: the definitions use paths relative to /assets.
                    scene.load.setPath("assets")
                    const bust = `gri69probe=${run}-${Date.now()}`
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
        window.__gri69Roster = (players, enemies) => {
            const scene = window.__gri69Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) {
                scene.playerTeam.remove(creature, true, true)
            }
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri69-${name}-${index}`)
                // Frame right at creation: the idle loop starts playing at once, so a later read may be on its next frame.
                character.setData("gri69CreatedFrame", character.frame.name)
                // At most two copies per level: three equal units would merge into a higher level.
                copies[name] = (copies[name] ?? 0) + 1
                character.levelUpTo(Math.ceil(copies[name] / 2))
                scene.playerTeam.add(character)
                character.refreshStats()
                character.body.reset(width * (0.2 + 0.6 * ((index % 6) / 5)), height * (0.72 + 0.08 * Math.floor(index / 6)))
            })
            enemies.forEach((name, index) => {
                const monster = MonsterRegistry.create(name, scene)
                monster.setData("gri69CreatedFrame", monster.frame.name)
                scene.enemyTeam.add(monster)
                monster.refreshStats()
                monster.body.reset(width * (0.2 + 0.6 * ((index % 6) / 5)), height * (0.25 - 0.08 * Math.floor(index / 6)))
            })
            return { players: scene.playerTeam.getChildren().length, enemies: scene.enemyTeam.getChildren().length }
        }
    })
}

const describeUnits = () => {
    const game = window.__gri69Game
    const scene = game.scene.getScene("Game")
    return [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].map((creature) => ({
        name: creature.name,
        texture: creature.texture.key,
        frame: creature.getData("gri69CreatedFrame") ?? creature.frame.name,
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
        .waitForFunction(() => window.__gri69Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri69Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri69Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    // Fandral and the other migrated creatures with legacy ones (Yue and Helyna on their legacy sheets, LPC skeleton variants).
    const players = ["fandral", "dranho", "iago", "chichi", "yue", "helyna"]
    const enemies = ["skeleton", "skeleton", "skeleton", "zombie", "armored_skeleton", "skeleton_necromancer"]
    await page.evaluate(({ players, enemies }) => window.__gri69Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resources = await page.evaluate((names) => {
        const game = window.__gri69Game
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
    await page.evaluate(({ players, enemies }) => window.__gri69Roster([...players, "fandral", "iago", "dranho"], [...enemies, "skeleton", "skeleton", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await page.evaluate((names) => {
        const game = window.__gri69Game
        return Object.fromEntries(names.map((name) => [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]))
    }, MIGRATED.map((pilot) => pilot.name))
    for (const pilot of MIGRATED) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify({ textures: resources[pilot.name].textures, animations: resources[pilot.name].animations })) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    await page.evaluate(({ players, enemies }) => window.__gri69Roster(players, enemies), { players, enemies })

    // Controlled attacks: both variants of Fandral (and of the skeleton against her) through the game's own attack path.
    log("battle", "attacks")
    const attacks = await page.evaluate(() => {
        const game = window.__gri69Game
        const scene = game.scene.getScene("Game")
        const fandral = scene.playerTeam.getChildren().find((creature) => creature.name === "fandral")
        const skeleton = scene.enemyTeam.getChildren().find((creature) => creature.name === "skeleton")
        const results = []
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const [attacker, target] of [[fandral, skeleton], [skeleton, fandral]]) {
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

    // The fight itself, stepped deterministically.
    log("battle", "fight")
    await startFight(page)
    // Combat capture: a real frame while the round is still being fought, with atlas and legacy units on the field.
    await sleep(2500)
    const captureState = await page.evaluate(() => {
        const scene = window.__gri69Game.scene.getScene("Game")
        const alive = (name) => [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].filter((creature) => creature.active && creature.name === name).length
        return { state: scene.state, fandral: alive("fandral"), skeleton: alive("skeleton"), zombie: alive("zombie"), armored_skeleton: alive("armored_skeleton"), yue: alive("yue"), helyna: alive("helyna") }
    })
    await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-fandral.png"), timeout: 120000 })
    const stillFighting = await page.evaluate(() => window.__gri69Game.scene.getScene("Game").state === "fighting")
    if (captureState.state !== "fighting" || !stillFighting) problems.push(`battle capture: taken in state ${captureState.state}, not while fighting`)
    if (!captureState.fandral || !(captureState.armored_skeleton || captureState.yue || captureState.helyna)) problems.push(`battle capture: atlas and legacy units not both on the field ${JSON.stringify(captureState)}`)

    // Flame Slash through the normal combat flow: Fandral fills his mana and the game casts, once
    // with the target in range and once from afar (the pounce). It runs on the real game loop, since
    // the slash and the pounce are tweens. Recorded on the game's own class: where the claws are
    // actually drawn (every stroke of the slash graphic, against the target's grid cell), the real
    // damage of the impact on the target (its health before and after, from Fandral's hit only), that
    // it lands once during the sweep, and that its graphic leaves.
    log("battle", "flame slash")
    const flameSlash = await page.evaluate(async () => {
        const { Fandral } = await import("/src/game/creature/classes/Fandral.ts")
        const { FANDRAL_FLAME_SLASH_DURATION_MS, FANDRAL_FLAME_SLASH_IMPACT_PROGRESS } = await import("/src/game/creature/classes/FandralFlameSlash.ts")
        const game = window.__gri69Game
        const scene = game.scene.getScene("Game")
        const resources = () => ({
            textures: game.textures.getTextureKeys().filter((key) => key === "fandral" || key.startsWith("fandral-")).length,
            animations: game.anims.anims.keys().filter((key) => key.startsWith("fandral-")).length,
        })
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
        // Tween time scale during the Flame Slash checks, and casts tried per case before a sample that
        // cannot show the impact timing is reported as inconclusive.
        const FLAME_SLASH_TWEEN_SLOWDOWN = 0.2
        const FLAME_SLASH_ATTEMPTS = 3
        const distance = (a, b) => Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 10) / 10
        const inside = (point, bounds) => point.x >= bounds.minX && point.x <= bounds.maxX && point.y >= bounds.minY && point.y <= bounds.maxY
        const proto = Fandral.prototype
        const originals = { draw: proto.drawFlameSlash, hit: proto.hitFlameSlashBounds }
        const events = []
        const graphicsOf = new Map()
        // Strokes of the slash graphic currently on screen (the slash clears and redraws it every update).
        let strokes = []
        // Which callback of the real sweep tween is running, and at what progress: the impact must come
        // from its update past the impact progress, not from the completion fallback.
        let sweepCallback = null
        proto.drawFlameSlash = function (cells, bounds, facing, onImpact) {
            const add = scene.add
            const created = []
            const graphics = add.graphics
            const updates = []
            const tweens = scene.tweens
            const addCounter = tweens.addCounter
            const caster = this
            tweens.addCounter = function (config) {
                const { onUpdate, onComplete } = config
                return addCounter.call(this, {
                    ...config,
                    onUpdate: (activeTween, ...rest) => {
                        const progress = activeTween.getValue()
                        // Target health when the update starts: unchanged on every update before the impact.
                        updates.push({ at: performance.now(), progress: Math.round(progress * 1000) / 1000, targetHealth: caster.target?.health })
                        sweepCallback = { source: "update", progress }
                        try {
                            return onUpdate?.(activeTween, ...rest)
                        } finally {
                            sweepCallback = null
                        }
                    },
                    onComplete: (...rest) => {
                        sweepCallback = { source: "complete", progress: 1 }
                        try {
                            return onComplete?.(...rest)
                        } finally {
                            sweepCallback = null
                        }
                    },
                })
            }
            add.graphics = function (...args) {
                const graphic = graphics.apply(this, args)
                created.push(graphic)
                const clear = graphic.clear
                const lineBetween = graphic.lineBetween
                graphic.clear = function (...clearArgs) {
                    strokes = []
                    return clear.apply(this, clearArgs)
                }
                graphic.lineBetween = function (x1, y1, x2, y2) {
                    strokes.push({ x: x1, y: y1 }, { x: x2, y: y2 })
                    return lineBetween.call(this, x1, y1, x2, y2)
                }
                return graphic
            }
            // The burn of the previous case may still be ticking on the target: it starts this slash unhurt.
            if (this.target) this.target.health = this.target.maxHealth
            let result
            try {
                result = originals.draw.call(this, cells, bounds, facing, onImpact)
            } finally {
                add.graphics = graphics
                tweens.addCounter = addCounter
            }
            const index = events.length
            graphicsOf.set(index, created)
            for (const graphic of created) graphic.once("destroy", () => (events[index].cleanedAt ??= performance.now()))
            events.push({
                kind: "draw",
                at: performance.now(),
                caster: this,
                cells: cells.length,
                bounds: { ...bounds },
                facing,
                casterAt: { x: this.x, y: this.y },
                target: this.target ? { name: this.target.name, x: this.target.x, y: this.target.y } : null,
                // The slash is drawn on the cells of the target when it is cast (the target may walk on
                // during the sweep; the claws stay on those cells and the hit uses their bounds).
                targetCellCenter: this.target ? (({ col, row }) => scene.grid.cellToCenter(col, row))(scene.grid.worldToCell(this.target.x, this.target.y)) : null,
                depthAboveCaster: created.every((graphic) => graphic.depth > this.depth),
                updates,
            })
            return result
        }
        proto.hitFlameSlashBounds = function (bounds, multiplier) {
            const target = this.target
            const healthBefore = target?.health
            // The claws on screen when the impact lands, against the grid cell the target stands on.
            const drawn = strokes.length ? { x: strokes.reduce((sum, point) => sum + point.x, 0) / strokes.length, y: strokes.reduce((sum, point) => sum + point.y, 0) / strokes.length } : null
            // The feedback of this impact on the target: the hit effects the scene is asked to play
            // (`onHitFx`) and the damage numbers shown (the pooled number containers made visible, read
            // right after the hit, before their float tween moves them).
            const hitFx = []
            const onHitFx = scene.onHitFx
            scene.onHitFx = function (type, x, y, owner) {
                hitFx.push({ type, x, y, owner: owner?.id, onTarget: owner === target })
                return onHitFx.call(this, type, x, y, owner)
            }
            const visibleNumbers = () => new Set(scene.children.list.filter((object) => object.type === "Container" && object.front && object.visible))
            const numbersBefore = visibleNumbers()
            // The creatures the impact finds in its bounds, read before it lands (a creature the hit kills
            // leaves the list afterwards).
            const targetsFound = this.getTargetsInFlameSlashBounds(bounds).map((creature) => creature.name)
            let result
            try {
                result = originals.hit.call(this, bounds, multiplier)
            } finally {
                scene.onHitFx = onHitFx
            }
            const damageNumbers = [...visibleNumbers()]
                .filter((entry) => !numbersBefore.has(entry))
                .map((entry) => ({ text: entry.front.text, x: Math.round(entry.x * 10) / 10, y: Math.round(entry.y * 10) / 10, alpha: entry.alpha }))
            events.push({
                kind: "hit",
                at: performance.now(),
                // Callback of the sweep tween that fired the impact (`update` past the impact progress, or the `complete` fallback).
                source: sweepCallback?.source ?? null,
                progress: sweepCallback ? Math.round(sweepCallback.progress * 1000) / 1000 : null,
                caster: this,
                targets: targetsFound,
                target: target?.name,
                targetAt: target ? { x: target.x, y: target.y } : null,
                targetId: target?.id,
                healthBefore,
                healthAfter: target?.health,
                hitFx,
                damageNumbers,
                strokes: strokes.length,
                drawnCenter: drawn,
                cell: { w: scene.grid.cellW, h: scene.grid.cellH },
            })
            return result
        }

        const roster = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
        const fandral = scene.playerTeam.getChildren().find((creature) => creature.name === "fandral" && creature.active)
        const enemy = scene.enemyTeam.getChildren().find((creature) => creature.active)
        // Nobody dies and the enemies do not cast during these checks: the same units stay on the field.
        // The target takes Fandral's damage for real (the slash and its burn); every other hit is ignored.
        const takeDamage = enemy.takeDamage
        for (const creature of roster) creature.takeDamage = () => 0
        enemy.takeDamage = function (value, source, ...rest) {
            return source === fandral ? takeDamage.call(this, value, source, ...rest) : 0
        }
        const enemyManaLocks = scene.enemyTeam.getChildren().map((creature) => [creature, creature.manaLocked])
        for (const [creature] of enemyManaLocks) creature.manaLocked = true
        const before = resources()
        const cases = []
        // The software renderer draws a few frames per second, fewer than the sweep lasts: the tweens
        // run slower during these checks so the sweep spans enough frames to see it before and at its
        // impact progress. Progress, not time, decides the impact, so the slowdown changes no outcome.
        const tweenTimeScale = scene.tweens.timeScale
        scene.tweens.timeScale = tweenTimeScale * FLAME_SLASH_TWEEN_SLOWDOWN
        try {
            for (const mode of ["in range", "pounce"])
            for (let attempt = 1; attempt <= FLAME_SLASH_ATTEMPTS; attempt++) {
                for (let guard = 0; guard < 100 && fandral.casting; guard++) await wait(50)
                enemy.health = enemy.maxHealth
                const offset = mode === "in range" ? { x: 48, y: 0 } : { x: 320, y: 160 }
                fandral.body.reset(enemy.x + offset.x, enemy.y + offset.y)
                fandral.target = enemy
                const from = { x: fandral.x, y: fandral.y }
                const first = events.length
                fandral.gainMana(fandral.maxMana)
                // Real time, at whatever frame rate the software renderer reaches: wait for the cast to end.
                await wait(200)
                for (let guard = 0; guard < 2400 && fandral.casting; guard++) await wait(50)
                await wait(200)
                const ownIndexes = events.map((event, index) => index).filter((index) => index >= first && events[index].caster === fandral)
                const drawIndex = ownIndexes.find((index) => events[index].kind === "draw")
                const draw = drawIndex === undefined ? undefined : events[drawIndex]
                const hits = ownIndexes.map((index) => events[index]).filter((event) => event.kind === "hit")
                const graphics = drawIndex === undefined ? [] : graphicsOf.get(drawIndex)
                const hit = hits[0]
                // Timing of the impact on the real sweep tween: updates seen before the impact progress with
                // the target still unhurt, and the callback (and progress) that fired the impact.
                const updates = draw?.updates ?? []
                const beforeThreshold = updates.filter((update) => update.progress < FANDRAL_FLAME_SLASH_IMPACT_PROGRESS && hit && update.targetHealth >= hit.healthBefore)
                const timing = {
                    impactProgress: FANDRAL_FLAME_SLASH_IMPACT_PROGRESS,
                    updates: updates.length,
                    updatesBeforeImpactUnhurt: beforeThreshold.length,
                    lastProgressBeforeImpact: beforeThreshold.length ? beforeThreshold[beforeThreshold.length - 1].progress : null,
                    impactSource: hit?.source ?? null,
                    progressAtImpact: hit?.progress ?? null,
                    impactBeforeCompletion: Boolean(draw?.cleanedAt && hit && hit.at < draw.cleanedAt && hit.source === "update" && hit.progress < 1),
                }
                // A sample that jumps straight to the end (no unhurt frame before the impact progress, or
                // an impact from the completion fallback) cannot show the timing: it is inconclusive and
                // the cast is tried again.
                timing.conclusive = timing.updatesBeforeImpactUnhurt > 0 && timing.impactSource === "update" && timing.progressAtImpact >= FANDRAL_FLAME_SLASH_IMPACT_PROGRESS && timing.impactBeforeCompletion
                if (!timing.conclusive && attempt < FLAME_SLASH_ATTEMPTS) continue
                cases.push({
                    mode,
                    attempts: attempt,
                    timing,
                    draws: ownIndexes.filter((index) => events[index].kind === "draw").length,
                    hits: hits.length,
                    cells: draw?.cells ?? 0,
                    facing: draw?.facing ?? null,
                    pounceDistancePx: draw ? distance(from, draw.casterAt) : null,
                    targetInsideSlash: draw?.target ? inside(draw.target, draw.bounds) : false,
                    hitTargets: hit?.targets ?? [],
                    target: hit?.target ?? null,
                    targetHealth: hit ? { before: Math.round(hit.healthBefore), after: Math.round(hit.healthAfter) } : null,
                    targetAt: hit?.targetAt ? { x: Math.round(hit.targetAt.x * 10) / 10, y: Math.round(hit.targetAt.y * 10) / 10 } : null,
                    // Hit effects on the target and damage numbers shown by the impact, at the target.
                    hitFxOnTarget: hit ? hit.hitFx.filter((fx) => fx.onTarget).map((fx) => ({ type: fx.type, x: Math.round(fx.x * 10) / 10, y: Math.round(fx.y * 10) / 10 })) : [],
                    damageNumbersAtTarget: hit
                        ? hit.damageNumbers.filter((number) => Math.abs(number.x - hit.targetAt.x) <= 2.5 && Math.abs(number.y - (hit.targetAt.y - 18)) <= 1)
                        : [],
                    // Every damage number the impact showed (the jitter of a number is +-2 px around its unit).
                    damageNumbersShown: hit?.damageNumbers ?? [],
                    targetHealthLost: hit ? Math.round(hit.healthBefore - hit.healthAfter) : null,
                    strokesAtImpact: hit?.strokes ?? 0,
                    drawnCenterAtImpact: hit?.drawnCenter ? { x: Math.round(hit.drawnCenter.x), y: Math.round(hit.drawnCenter.y) } : null,
                    targetCellCenter: draw?.targetCellCenter ?? null,
                    targetMovedDuringSweepPx: draw?.target && hit?.targetAt ? distance(draw.target, hit.targetAt) : null,
                    drawnOffsetFromTargetCellPx: hit?.drawnCenter && draw?.targetCellCenter ? { x: Math.round(Math.abs(hit.drawnCenter.x - draw.targetCellCenter.x)), y: Math.round(Math.abs(hit.drawnCenter.y - draw.targetCellCenter.y)) } : null,
                    // The slashed cells are the target's cell and its neighbours across Fandral's facing,
                    // clipped to the grid: at an edge only two cells remain and their centre moves half a
                    // cell off the target's. The claws are drawn over those cells.
                    slashCenter: draw ? { x: Math.round((draw.bounds.minX + draw.bounds.maxX) / 2), y: Math.round((draw.bounds.minY + draw.bounds.maxY) / 2) } : null,
                    drawnOffsetFromSlashCenterPx: hit?.drawnCenter && draw ? { x: Math.round(Math.abs(hit.drawnCenter.x - (draw.bounds.minX + draw.bounds.maxX) / 2)), y: Math.round(Math.abs(hit.drawnCenter.y - (draw.bounds.minY + draw.bounds.maxY) / 2)) } : null,
                    cell: hit?.cell ?? null,
                    impactMsAfterDraw: draw && hit ? Math.round(hit.at - draw.at) : null,
                    // The sweep ends when its graphic is destroyed: the impact must land during the sweep.
                    sweepMs: draw?.cleanedAt ? Math.round(draw.cleanedAt - draw.at) : null,
                    impactDuringSweep: Boolean(draw && hit && draw.cleanedAt && hit.at >= draw.at && hit.at <= draw.cleanedAt),
                    graphicsCreated: graphics.length,
                    graphicsCleaned: graphics.every((graphic) => !graphic.active),
                    depthAboveCaster: draw?.depthAboveCaster ?? false,
                    castingAfter: fandral.casting,
                })
                break
            }
        } finally {
            scene.tweens.timeScale = tweenTimeScale
            proto.drawFlameSlash = originals.draw
            proto.hitFlameSlashBounds = originals.hit
            for (const creature of roster) delete creature.takeDamage
            for (const [creature, locked] of enemyManaLocks) creature.manaLocked = locked
            enemy.health = enemy.maxHealth
        }
        return { durationMs: FANDRAL_FLAME_SLASH_DURATION_MS, before, after: resources(), cases }
    })
    if (JSON.stringify(flameSlash.before) !== JSON.stringify(flameSlash.after)) problems.push(`flame slash: changed resources ${JSON.stringify(flameSlash.before)} -> ${JSON.stringify(flameSlash.after)}`)
    for (const row of flameSlash.cases) {
        if (row.draws !== 1 || row.hits !== 1) problems.push(`flame slash ${row.mode}: ${row.draws} draws and ${row.hits} impacts, expected one of each`)
        // The impact on its moment of the sweep: an unhurt frame before the impact progress, then the
        // impact fired by the sweep update past that progress, before the sweep completes.
        if (!row.timing.conclusive) problems.push(`flame slash ${row.mode}: impact timing inconclusive after ${row.attempts} casts ${JSON.stringify(row.timing)}`)
        if (!(row.cells > 0) || !row.targetInsideSlash) problems.push(`flame slash ${row.mode}: target outside the slashed cells (${row.cells} cells)`)
        if (!row.hitTargets.includes(row.target)) problems.push(`flame slash ${row.mode}: the impact did not find its target in the slash (${row.hitTargets})`)
        if (!row.targetHealth || !(row.targetHealth.after < row.targetHealth.before)) problems.push(`flame slash ${row.mode}: the target took no damage from the impact ${JSON.stringify(row.targetHealth)}`)
        if (row.hitFxOnTarget.length !== 1 || row.hitFxOnTarget[0].type !== "fire" || row.hitFxOnTarget[0].x !== row.targetAt?.x || row.hitFxOnTarget[0].y !== row.targetAt?.y) problems.push(`flame slash ${row.mode}: hit effects on the target ${JSON.stringify(row.hitFxOnTarget)}, expected one fire effect at ${JSON.stringify(row.targetAt)}`)
        if (row.damageNumbersAtTarget.length !== 1 || row.damageNumbersAtTarget[0].text !== String(row.targetHealthLost)) problems.push(`flame slash ${row.mode}: damage numbers at the target ${JSON.stringify(row.damageNumbersAtTarget)}, expected one showing ${row.targetHealthLost}`)
        // Claws on the slashed cells (which contain the target, checked above): their centre within
        // half a cell of the centre of those cells. The target's own cell is half a cell further at
        // a grid edge, so it is recorded but not the reference.
        const offset = row.drawnOffsetFromSlashCenterPx
        if (!(row.strokesAtImpact > 0) || !offset || offset.x >= row.cell.w / 2 || offset.y >= row.cell.h / 2) problems.push(`flame slash ${row.mode}: claws drawn ${JSON.stringify(offset)} px from the centre of the slashed cells at the impact (${row.strokesAtImpact} stroke points)`)
        if (!row.impactDuringSweep) problems.push(`flame slash ${row.mode}: impact ${row.impactMsAfterDraw} ms after the slash was drawn, outside the sweep (${row.sweepMs} ms)`)
        if (row.graphicsCreated !== 1 || !row.graphicsCleaned || !row.depthAboveCaster) problems.push(`flame slash ${row.mode}: graphics ${row.graphicsCreated}, cleaned ${row.graphicsCleaned}, above the caster ${row.depthAboveCaster}`)
        if (row.castingAfter) problems.push(`flame slash ${row.mode}: Fandral still casting after the slash`)
        if (row.mode === "pounce" && !(row.pounceDistancePx > 100)) problems.push(`flame slash pounce: Fandral moved ${row.pounceDistancePx} px before slashing`)
        if (row.mode === "in range" && row.pounceDistancePx > 1) problems.push(`flame slash in range: Fandral moved ${row.pounceDistancePx} px`)
    }

    const combat = await page.evaluate(() => {
        const game = window.__gri69Game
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
                    if (!creature.__gri69Boss && creature.scaleY === creature.baseScale) (bodies[creature.name] ??= new Set()).add(`${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}`)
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
    return { units, resources, resourcesAfterRepeats, attacks, flameSlash, capture: { ...captureState, stillFightingAfterCapture: stillFighting }, combat }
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
    const avatar = await historyAvatar(page, legacyNames.includes("fandral") ? "legacy" : "atlas")
    await page.getByRole("button", { name: "Continuar" }).click({ timeout: 180000 })
    await waitGame(page)
    return avatar
}

/**
 * Fandral's avatar as the run history renders it (`RecordItem`: `CharacterAvatar` in a level badge),
 * opened from the main menu of the reloaded page: the image file it loaded, whether it decoded, and
 * a capture of the circular avatar.
 */
async function historyAvatar(page, label) {
    await page.getByRole("button", { name: "Histórico" }).click({ timeout: 180000 })
    await page.getByRole("tab", { name: /^Runs/ }).click()
    const avatar = page.locator("#history-runs-panel article").first().locator("div", { has: page.locator('[title="fandral"]') }).last()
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
    const game = window.__gri69Game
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
        portrait: characterPortraitPath("fandral"),
        textures: Object.fromEntries(["dranho", "iago", "zombie", "skeleton", "maximus", "mordred", "chichi", "fandral"].map((name) => {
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
    await page.evaluate(({ players, enemies }) => window.__gri69Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri69Game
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
    await page.waitForFunction(() => window.__gri69Game.scene.getScene("Game").state === "idle", null, { timeout: 60000 }).catch(() => undefined)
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
        const scene = window.__gri69Game.scene.getScene("Game")
        window.__gri69Roster(["iago", "dranho", "fandral"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const start = await page.evaluate(readRun)

    const cost = {}
    for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    // Reversal: every pilot back to its legacy visual.
    await page.evaluate(() => {
        const scene = window.__gri69Game.scene.getScene("Game")
        window.__gri69Roster(["iago", "dranho", "fandral"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    // A finished run in the history with this composition: its avatars are rendered after each reload.
    await page.evaluate(() => {
        const comp = JSON.parse(localStorage.getItem("characters") ?? "[]")
        const records = JSON.parse(localStorage.getItem("gamerecords") ?? "[]")
        records.unshift({ finishedAt: Date.now(), floor: 1, comp, augments: [], traits: [], runId: "gri69-history-avatar" })
        localStorage.setItem("gamerecords", JSON.stringify(records))
    })
    const beforeSwitch = await page.evaluate(readRun)
    const legacyAvatar = await switchVisuals(page, PILOTS.map((pilot) => pilot.name))
    const asLegacy = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")

    await page.evaluate(() => {
        const scene = window.__gri69Game.scene.getScene("Game")
        window.__gri69Roster(["iago", "dranho", "fandral"], ["skeleton", "zombie"])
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
    // Only Fandral goes back to his SVG sheet (and portrait); the other migrated creatures keep their atlas.
    if (asLegacy.textures.fandral !== "576x1280") problems.push(`reversal: legacy Fandral sheet not loaded ${JSON.stringify(asLegacy.textures)}`)
    for (const name of ["dranho", "iago", "zombie", "skeleton", "maximus", "mordred", "chichi"]) if (asLegacy.textures[name] !== start.textures[name]) problems.push(`reversal: ${name} changed visual with Fandral (${asLegacy.textures[name]} vs ${start.textures[name]})`)
    if (start.portrait !== "portraits/fandral-rig.webp" || asLegacy.portrait !== "portraits/fandral.webp" || backToAtlas.portrait !== "portraits/fandral-rig.webp") problems.push(`reversal: portrait ${start.portrait} -> ${asLegacy.portrait} -> ${backToAtlas.portrait}`)
    if (backToAtlas.textures.fandral !== ATLAS_PAGE || start.textures.fandral !== ATLAS_PAGE) problems.push(`reversal: Fandral atlas ${start.textures.fandral} -> ${backToAtlas.textures.fandral}, committed atlas ${ATLAS_PAGE}`)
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
// A partial run (GF_ONLY) writes its own report, so a later partial run in the same output directory
// never overwrites it; `merge-reports.mjs` joins the partial reports into fandral-check.json after
// checking they measured the same committed files.
const only = process.env.GF_ONLY ? process.env.GF_ONLY.split(",") : undefined
evidence.only = only ?? null
const reportFile = only ? `fandral-check.${only.join("-")}.json` : "fandral-check.json"
writeFileSync(join(OUT, reportFile), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
