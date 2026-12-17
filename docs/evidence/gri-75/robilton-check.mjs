// GRI-75 evidence: Robilton migrated to his rig atlas (a character replacing a standard SVG sheet), in
// /preview and in real fights, next to the other migrated creatures (Dranho, Iago, Jacrost, Zombie,
// Skeleton) and to creatures that keep their legacy visuals.
//
//   GF_URL=http://127.0.0.1:7156/ GF_OUT=<dir> node robilton-check.mjs
//
// Adapted from docs/evidence/gri-73/jacrost-check.mjs (left untouched: it documents GRI-73). Runs
// against the Vite dev server of this branch and imports the game registries from it (/src/...).
//
// 1. Preview: /preview/creature-robilton (legacy SVG | atlas, five actions) and /preview/creature-pilotos.
//    Captures, frame stepping, realign and impact.
// 2. Load: Robilton's legacy SVG and atlas N times in a probe scene of the running game.
// 3. Battle (atlas): Robilton with migrated and legacy creatures. Texture, initial frame, size, origin,
//    body, depth, animations, repeats; his attacks through the game's own attack path (the gravity
//    arrow leaves from his position on the impact frame of the shot, shots alternating) and the Neutron
//    Star in a real round (channel clip and its length, the star leaving from him, explosion and black hole).
// 4. Battle cost: 6 Robiltons with the atlas and with the legacy SVG (debug menu switch).
// 5. Reversal: the debug menu switches Robilton to his legacy SVG and portrait and back; the saved run
//    and the hydrated run must not change, and the other migrated creatures keep their atlas.
import { chromium } from "playwright"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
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
    { name: "jacrost", kind: "character", legacy: { path: "spritesheets/characters/jacrost.svg", layout: "svg" } },
    { name: "robilton", kind: "character", legacy: { path: "spritesheets/characters/robilton.svg", layout: "svg" } },
]
/** The creature this change migrates. */
const ROBILTON = MIGRATED.find((creature) => creature.name === "robilton")
const PILOTS = [ROBILTON]
/** Largest canvas side of the comparison (`PREVIEW_MAX_CANVAS_SIZE`, src/preview/previewCompare.ts). */
const PREVIEW_MAX_CANVAS_SIZE = 4096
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
    environment: { platform: `${os.type()} ${os.release()}`, cpus: os.cpus().length, cpu: os.cpus()[0]?.model, browser: `chromium ${browser.version()}`, viewport: "1600x1000", renderer: "WebGL (SwiftShader, headless)" },
}

/** The pilots view is wider than the game viewport: the preview gets a wider window (as in the GRI-69 check). */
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
        Object.defineProperty(window, "__gri75Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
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
    await page.waitForFunction(() => window.__gri75Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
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
    // GRI-69 (kept from its check): the preview page itself can be taller than the window (its main area grows with the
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
 * offset. The parts must cover every grid pixel, and every atlas cell of Robilton must lie inside the
 * parts; `stitch-captures.mjs` joins them into `<name>.webp` and checks those cells are drawn.
 */
async function captureCanvas(page, name) {
    // The grid spacer: the parent of the viewport the canvas lives in.
    const canvas = page.getByTestId("preview-compare-viewport").locator("xpath=..")
    // The parts are taken over several hundred ms: every sprite must stay paused on the same frame.
    const frames = () =>
        page.evaluate(() =>
            window.__gri75Game.scene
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
    // Robilton's atlas sprites in grid coordinates (world = grid: the camera scrolls with the container).
    const robiltonCells = await page.evaluate((creature) => {
        const scene = window.__gri75Game.scene.getScenes(true)[0]
        return scene.children.list
            .filter((object) => object.type === "Sprite" && object.texture.key === `preview-compare-atlas-${creature}`)
            .map((sprite) => {
                const bounds = sprite.getBounds()
                return { key: sprite.anims.currentAnim?.key, x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) }
            })
    }, ROBILTON.name)
    const parts = []
    const covered = []
    // GRI-69 (kept from its check): the preview may move its scroll back after it is placed, so the point is placed again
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
    const outside = robiltonCells.filter((cell) => !inside(cell))
    if (robiltonCells.length !== 20) problems.push(`capture ${name}: ${robiltonCells.length} of 20 Robilton atlas cells in the scene`)
    if (outside.length) problems.push(`capture ${name}: ${outside.length} Robilton cells outside the captured grid (first ${outside[0].key})`)
    return { name, canvas: size, viewportFit, parts, covered: uncovered.length === 0, robiltonCells }
}

async function previewChecks() {
    const page = await openPage(previewContext)
    const result = {}
    const activeScene = () => page.waitForFunction(() => window.__gri75Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri75Game.scene.getScenes(true)[0]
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
            const scene = window.__gri75Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length
        })

    for (const view of [...PILOTS.map((pilot) => pilot.name), "pilotos"]) {
        log("preview", view)
        await page.goto(new globalThis.URL(`/preview/creature-${view}`, URL).href, { timeout: 300000 })
        await activeScene()
        await sleep(1200)
        const shots = []
        // With the nine atlases now on main, the pilots view at 4x needs a framebuffer larger than
        // headless SwiftShader allocates ("Incomplete Attachment"): that view is captured at 1x and 2x.
        for (const zoom of view === "pilotos" ? ["1x (escala real)", "2x"] : ["1x (escala real)", "2x", "4x"]) {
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
        // With the sixteen atlases now on main, every SwiftShader frame of the pilots view takes seconds
        // and its stepping run never ends here: the frame stepping is checked on the robilton view, and the
        // pilots view keeps its captures, the realign and the impact check.
        for (let step = 0; step < (view === "pilotos" ? 0 : 6); step++) {
            stepped.push((await sprites()).filter((sprite) => sprite.key?.endsWith("-attacking1-down")).map((sprite) => `${sprite.frame}/${sprite.total}`))
            if (step === 3) {
                shots.push(await captureCanvas(page, `preview-${view}-stepped`))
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
        shots.push(await captureCanvas(page, `preview-${view}-impact`))

        // Expected sources come from the preview's own manifest (`previewAssets` + `compareSources`), so the
        // base may add atlases without this script knowing them, and swapping Robilton for another atlas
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
        // Robilton by name in both views: the legacy SVG and the atlas in his own, the atlas among the pilots.
        const robiltonKeys = view === "pilotos" ? ["preview-compare-atlas-robilton"] : ["preview-compare-legacy-robilton", "preview-compare-atlas-robilton"]
        for (const key of robiltonKeys) if (!(expectedKeys ?? []).includes(key)) problems.push(`preview ${view}: ${key} is not in the manifest sources`)
        result[view] = { shots, animations: { legacy: legacy.length, atlas: atlas.length }, sources: expectedKeys, stepped, attackSpritesOnImpact: `${onImpact}/${attackSprites}` }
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
            const game = window.__gri75Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri75-probe-${pilot.name}-${kind}-${run}`
                    const scene = game.scene.add(probe, {}, true)
                    // Same loader path as the Preloader: the definitions use paths relative to /assets.
                    scene.load.setPath("assets")
                    const bust = `gri75probe=${run}-${Date.now()}`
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
        window.__gri75Roster = (players, enemies) => {
            const scene = window.__gri75Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) {
                scene.playerTeam.remove(creature, true, true)
            }
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri75-${name}-${index}`)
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
    const game = window.__gri75Game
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
        .waitForFunction(() => window.__gri75Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri75Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri75Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    // Robilton and the other migrated creatures with legacy ones (Arthas and Fandral keep their LPC sheets).
    const players = ["robilton", "robilton", "dranho", "iago", "jacrost", "arthas", "fandral"]
    const enemies = ["skeleton", "skeleton", "zombie", "armored_skeleton", "slime"]
    await page.evaluate(({ players, enemies }) => window.__gri75Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resources = await page.evaluate((names) => {
        const game = window.__gri75Game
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
    await page.evaluate(({ players, enemies }) => window.__gri75Roster([...players, "robilton", "iago", "dranho", "jacrost"], [...enemies, "skeleton", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await page.evaluate((names) => {
        const game = window.__gri75Game
        return Object.fromEntries(names.map((name) => [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]))
    }, MIGRATED.map((pilot) => pilot.name))
    for (const pilot of MIGRATED) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify({ textures: resources[pilot.name].textures, animations: resources[pilot.name].animations })) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    // Attacks and the Neutron Star in a real round (state "fighting"): one atlas Robilton and an ally
    // against two controlled monsters. Nothing on Robilton is stubbed (attack choice, landAttack, the
    // gravity arrow and its hit, castAbility, the channel, the star, its explosion and the black hole):
    // the script only watches. The team is kept alive and the monsters get a large health pool, so the
    // round lasts through four hits and one Neutron Star; after the fourth attack his mana is filled so
    // the cast comes without waiting for the regeneration.
    log("battle", "attacks")
    await page.evaluate(() => window.__gri75Roster(["robilton", "iago"], ["skeleton", "zombie"]))
    await page.evaluate(() => {
        const scene = window.__gri75Game.scene.getScene("Game")
        const [robilton, ally] = scene.playerTeam.getChildren()
        const [target, other] = scene.enemyTeam.getChildren()
        robilton.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.7)
        ally.body.reset(scene.scale.width * 0.35, scene.scale.height * 0.7)
        target.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.4)
        other.body.reset(scene.scale.width * 0.56, scene.scale.height * 0.4)
    })
    await startFight(page)
    if (process.env.GF_MUTATE_FX === "1") await page.evaluate(() => (window.__gri75MutateFx = true))
    const attacks = await page.evaluate(async () => {
        const { calculateRobiltonCastDuration } = await import("/src/game/creature/classes/RobiltonNeutronStar.ts")
        const game = window.__gri75Game
        const scene = game.scene.getScene("Game")
        const robilton = scene.playerTeam.getChildren().find((creature) => creature.name === "robilton")
        const ally = scene.playerTeam.getChildren().find((creature) => creature !== robilton)
        const enemies = scene.enemyTeam.getChildren()
        for (const creature of [robilton, ally]) creature.takeDamage = () => 0
        for (const enemy of enemies) {
            enemy.maxHealth = 1e7
            enemy.health = 1e7
        }
        const point = (object) => ({ x: Math.round(object.x * 10) / 10, y: Math.round(object.y * 10) / 10 })
        const shots = []
        const hits = []
        const casts = []
        const releases = []
        const detonations = []
        const blackHoles = []
        let step = 0
        const real = {
            land: robilton.landAttack,
            cast: robilton.castAbility,
            release: robilton.releaseNeutronStar,
            detonate: robilton.detonateNeutronStar,
            blackHole: robilton.createBlackHole,
            zone: scene.add.zone,
            drawChannel: robilton.drawChannelStar,
            drawStar: robilton.drawNeutronProjectile,
        }
        // What the Neutron Star FX actually draws: the circles each draw call puts on its Graphics (their
        // centers and the largest radius), and the state of that Graphics (visible, alpha, on the scene).
        // Circle centers are taken in scene coordinates: the Graphics' own transform (position, rotation,
        // scale, and any parent container) is applied to the local point fillCircle receives, so a
        // Graphics moved away from the star shows up as a star drawn off its hitbox.
        const drawnCircles = (graphic, draw) => {
            const circles = []
            const fillCircle = graphic.fillCircle
            const matrix = graphic.getWorldTransformMatrix()
            graphic.fillCircle = function (x, y, radius) {
                const world = matrix.transformPoint(x, y, { x: 0, y: 0 })
                circles.push({ x: world.x, y: world.y, localX: x, localY: y, radius })
                return fillCircle.call(this, x, y, radius)
            }
            try {
                draw()
            } finally {
                graphic.fillCircle = fillCircle
            }
            return circles
        }
        const graphicState = (graphic) => ({
            active: graphic.active,
            visible: graphic.visible,
            alpha: graphic.alpha,
            onScene: scene.children.exists(graphic),
            depthOverRobilton: graphic.depth > robilton.depth,
            transform: { x: graphic.x, y: graphic.y, rotation: graphic.rotation, scaleX: graphic.scaleX, scaleY: graphic.scaleY, scrollFactor: `${graphic.scrollFactorX},${graphic.scrollFactorY}` },
        })
        // GF_MUTATE_FX=1 (mutation check only, never in the evidence run): the star's Graphics is moved
        // 32 px to the right, so its drawing leaves the hitbox while the fillCircle arguments stay the same.
        const mutateFx = window.__gri75MutateFx === true
        const channelDraws = []
        const starDraws = []
        robilton.drawChannelStar = function (graphic, progress, ...rest) {
            const circles = drawnCircles(graphic, () => real.drawChannel.call(this, graphic, progress, ...rest))
            // The first circle is the glow around the star's center.
            channelDraws.push({ step, progress: Math.round(progress * 1000) / 1000, center: circles[0] ? point(circles[0]) : null, robiltonAt: point(this), circles: circles.length, graphic: graphicState(graphic) })
        }
        robilton.drawNeutronProjectile = function (graphic, x, y, ...rest) {
            if (mutateFx && graphic.x !== 32) graphic.setPosition(32, 0)
            const circles = drawnCircles(graphic, () => real.drawStar.call(this, graphic, x, y, ...rest))
            // The star's body is drawn last: three circles around its center, then a highlight off it (the
            // trail comes before them).
            const body = circles.slice(-4, -1)
            starDraws.push({ step, hitboxAt: { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }, center: body[0] ? point(body[0]) : null, sameCenter: body.every((circle) => Math.abs(circle.x - body[0].x) < 0.5 && Math.abs(circle.y - body[0].y) < 0.5), circles: circles.length, graphic: graphicState(graphic) })
        }
        // Zones built while one of Robilton's calls runs: the hitbox of his arrow or of the star.
        let zones = null
        scene.add.zone = function (...args) {
            const zone = real.zone.apply(this, args)
            if (zones) zones.push(point(zone))
            return zone
        }
        robilton.landAttack = function (...args) {
            const key = this.anims.currentAnim?.key
            const action = key?.split("-")[1]
            zones = []
            const record = { step, state: scene.state, key, action, frame: this.anims.currentFrame?.index, configuredImpact: this.getAttackAnimationImpactFrame(action), facing: this.facing, robiltonAt: point(this) }
            real.land.apply(this, args)
            record.arrows = zones
            zones = null
            shots.push(record)
        }
        // The channel: the clip the cast plays (by name, at its own rate) and the counter tween it adds.
        let channelTweens = []
        let channel = null
        robilton.castAbility = function (...args) {
            const tweensBefore = new Set(scene.tweens.getTweens())
            const result = real.cast.apply(this, args)
            channelTweens = scene.tweens.getTweens().filter((tween) => !tweensBefore.has(tween) && tween.data?.[0]?.key === "value")
            const anim = this.anims.currentAnim
            channel = { indices: [] }
            casts.push({
                step,
                state: scene.state,
                facing: this.facing,
                animation: anim?.key ?? null,
                frames: anim?.frames.length ?? null,
                msPerFrame: Math.round(this.anims.msPerFrame * 100) / 100,
                loopMs: anim ? Math.round(anim.frames.length * this.anims.msPerFrame) : null,
                castDurationMs: Math.round(calculateRobiltonCastDuration(this.getAttackingSpeed())),
                tweenDurationMs: channelTweens.map((tween) => tween.data[0].duration),
                repeat: this.anims.repeat,
            })
            return result
        }
        robilton.releaseNeutronStar = function (...args) {
            zones = []
            const record = { step, state: scene.state, afterCastMs: Math.round(((step - (casts.at(-1)?.step ?? step)) * 1000) / 60), robiltonAt: point(this), channelIndices: channel?.indices ?? [] }
            const result = real.release.apply(this, args)
            record.stars = zones
            zones = null
            releases.push(record)
            return result
        }
        robilton.detonateNeutronStar = function (x, y, ...rest) {
            detonations.push({ step, state: scene.state, at: { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } })
            return real.detonate.call(this, x, y, ...rest)
        }
        robilton.createBlackHole = function (x, y, ...rest) {
            blackHoles.push({ step, state: scene.state, at: { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } })
            return real.blackHole.call(this, x, y, ...rest)
        }
        const realTakeDamage = enemies.map((enemy) => enemy.takeDamage)
        enemies.forEach((enemy, index) => {
            enemy.takeDamage = function (damage, source, type, crit, ...rest) {
                const before = this.health
                const result = realTakeDamage[index].call(this, damage, source, type, crit, ...rest)
                if (source === robilton) hits.push({ step, target: this.name, damage: Math.round(damage), type, healthBefore: Math.round(before), healthAfter: Math.round(this.health), shot: shots.length })
                return result
            }
        })
        // Stepped at 60 steps per game second. The channel is a tween, and Phaser's TweenManager reads its
        // delta from `Date.now()` (wall clock), which a stepped loop on SwiftShader would stretch by the
        // render time: while stepping, `Date.now()` follows the stepped clock, as it does in a 60 fps game.
        const realDateNow = Date.now
        let clock = realDateNow()
        Date.now = () => clock
        game.loop.sleep()
        let time = performance.now()
        try {
            while (step < 60 * 40 && scene.state === "fighting" && (hits.length < 4 || blackHoles.length < 1)) {
                if (shots.length >= 4 && casts.length === 0 && !robilton.casting && robilton.mana < robilton.maxMana) {
                    // The monsters walk up to Robilton while he shoots; at that range the star explodes on the
                    // step after it leaves, before its first draw. For the cast they are set back to their
                    // starting row and held there, so the flying star is drawn on its way.
                    enemies.forEach((enemy, index) => {
                        enemy.body.reset(scene.scale.width * (0.5 + 0.06 * index), scene.scale.height * 0.4)
                        enemy.moveLocked = true
                    })
                    robilton.gainMana(robilton.maxMana)
                }
                time += 1000 / 60
                clock += 1000 / 60
                step += 1
                game.headlessStep(time, 1000 / 60)
                if (channel && robilton.casting && releases.length === 0) channel.indices.push(robilton.anims.currentFrame?.index ?? null)
            }
        } finally {
            Date.now = realDateNow
            game.loop.wake()
            robilton.landAttack = real.land
            robilton.castAbility = real.cast
            robilton.releaseNeutronStar = real.release
            robilton.detonateNeutronStar = real.detonate
            robilton.createBlackHole = real.blackHole
            robilton.drawChannelStar = real.drawChannel
            robilton.drawNeutronProjectile = real.drawStar
            scene.add.zone = real.zone
            enemies.forEach((enemy, index) => (enemy.takeDamage = realTakeDamage[index]))
        }
        const result = { shots, hits, casts, releases, detonations, blackHoles, steps: step, channelDraws: { count: channelDraws.length, first: channelDraws[0], last: channelDraws.at(-1), all: channelDraws }, starDraws: { count: starDraws.length, first: starDraws[0], last: starDraws.at(-1), all: starDraws } }
        scene.resetFloor?.()
        return result
    })
    await page.waitForFunction(() => window.__gri75Game.scene.getScene("Game").state === "idle", null, { timeout: 300000 }).catch(() => problems.push("attacks: the round did not go back to idle"))
    await sleep(1500)
    if (attacks.shots.length < 4) problems.push(`attacks: ${attacks.shots.length} attacks in ${attacks.steps} steps, expected 4`)
    for (const [index, shot] of attacks.shots.slice(0, 4).entries()) {
        const label = `attack ${index + 1} (${shot.key})`
        if (shot.state !== "fighting") problems.push(`${label}: landed in state ${shot.state}`)
        if (shot.frame !== shot.configuredImpact) problems.push(`${label}: landed on frame ${shot.frame}, configured ${shot.configuredImpact}`)
        if (shot.arrows.length !== 1) problems.push(`${label}: ${shot.arrows.length} gravity arrows fired, expected 1`)
        // The arrow's hitbox leaves from Robilton, 16 px above his feet, as with the legacy visual.
        const arrow = shot.arrows[0]
        if (arrow && (Math.abs(arrow.x - shot.robiltonAt.x) > 1 || Math.abs(arrow.y - (shot.robiltonAt.y - 16)) > 1)) problems.push(`${label}: arrow left from ${JSON.stringify(arrow)}, Robilton at ${JSON.stringify(shot.robiltonAt)}`)
    }
    // Shots alternate per unit (AttackVariant), with no draw from the gameplay RNG.
    const variants = attacks.shots.slice(0, 4).map((shot) => shot.action)
    if (variants.join() !== "attacking1,attacking2,attacking1,attacking2") problems.push(`attacks: shots ${variants.join()}, expected attacking1 and attacking2 alternating`)
    if (attacks.hits.length < 4) problems.push(`attacks: ${attacks.hits.length} hits, expected 4`)
    for (const [index, hit] of attacks.hits.slice(0, 4).entries()) if (!(hit.healthAfter < hit.healthBefore)) problems.push(`hit ${index + 1}: target health ${hit.healthBefore} -> ${hit.healthAfter}`)
    // Neutron Star: the cast plays the casting clip by name, one loop as long as the channel; the star
    // leaves from Robilton (24 px above his feet) when the channel ends, explodes and opens the black hole.
    const cast = attacks.casts[0]
    const release = attacks.releases[0]
    if (!cast) problems.push("neutron star: Robilton never cast it")
    else {
        if (cast.state !== "fighting") problems.push(`neutron star: cast in state ${cast.state}`)
        if (cast.animation !== `robilton-casting-${cast.facing}`) problems.push(`neutron star: the cast played ${cast.animation}, expected robilton-casting-${cast.facing}`)
        if (cast.repeat !== -1) problems.push(`neutron star: the channel clip repeats ${cast.repeat}`)
        if (cast.tweenDurationMs.length !== 1 || cast.tweenDurationMs[0] !== cast.castDurationMs) problems.push(`neutron star: channel tweens ${JSON.stringify(cast.tweenDurationMs)}, expected one of ${cast.castDurationMs} ms`)
        if (Math.abs(cast.loopMs - cast.castDurationMs) > 1) problems.push(`neutron star: one loop of the channel clip lasts ${cast.loopMs} ms, the channel ${cast.castDurationMs} ms`)
    }
    if (!release) problems.push("neutron star: the star was never released")
    else {
        if (release.state !== "fighting") problems.push(`neutron star: released in state ${release.state}`)
        // The channel lasts its tween: released within two steps of the cast duration.
        if (cast && Math.abs(release.afterCastMs - cast.castDurationMs) > 2 * (1000 / 60) + 1) problems.push(`neutron star: released ${release.afterCastMs} ms after the cast, the channel lasts ${cast.castDurationMs} ms`)
        if (release.stars.length !== 1) problems.push(`neutron star: ${release.stars.length} star hitboxes, expected 1`)
        const star = release.stars[0]
        if (star && (Math.abs(star.x - release.robiltonAt.x) > 1 || Math.abs(star.y - (release.robiltonAt.y - 24)) > 1)) problems.push(`neutron star: left from ${JSON.stringify(star)}, Robilton at ${JSON.stringify(release.robiltonAt)}`)
    }
    // The FX themselves: the channel star is drawn on Robilton (24 px above his feet) through the whole
    // channel and reaches its full size by the release; the flying star is drawn on its hitbox from the
    // step it leaves until it explodes. A missing or misplaced drawing fails here, not only the hitboxes.
    const near = (a, b, tolerance = 1) => a && b && Math.abs(a.x - b.x) <= tolerance && Math.abs(a.y - b.y) <= tolerance
    const visibleFx = (draw) => draw.graphic.active && draw.graphic.visible && draw.graphic.alpha > 0 && draw.graphic.onScene && draw.graphic.depthOverRobilton
    const channelDraws = attacks.channelDraws.all
    if (cast && release) {
        const during = channelDraws.filter((draw) => draw.step >= cast.step && draw.step <= release.step)
        if (during.length < Math.floor(((release.step - cast.step) * 3) / 4)) problems.push(`neutron star FX: the channel star was drawn on ${during.length} of the ${release.step - cast.step} channel steps`)
        const offCenter = during.filter((draw) => !near(draw.center, { x: draw.robiltonAt.x, y: draw.robiltonAt.y - 24 }))
        if (offCenter.length) problems.push(`neutron star FX: channel star off Robilton (x, y - 24) in ${offCenter.length} draws, first ${JSON.stringify(offCenter[0])}`)
        if (during.some((draw) => !visibleFx(draw))) problems.push(`neutron star FX: channel star not visible in some draws ${JSON.stringify(during.find((draw) => !visibleFx(draw)))}`)
        const lastChannel = during.at(-1)
        if (!lastChannel || lastChannel.progress < 0.97 || release.step - lastChannel.step > 1) problems.push(`neutron star FX: the channel star ends at ${JSON.stringify(lastChannel)}, the star leaves on step ${release.step}`)
        if (channelDraws.some((draw) => draw.step > release.step)) problems.push("neutron star FX: the channel star is still drawn after the release")
        const flight = attacks.starDraws.all.filter((draw) => draw.step >= release.step)
        const firstFlight = flight[0]
        if (!firstFlight || firstFlight.step - release.step > 1) problems.push(`neutron star FX: the flying star is first drawn on ${JSON.stringify(firstFlight)}, the star left on step ${release.step}`)
        else if (!near(firstFlight.center, release.stars[0], 12)) problems.push(`neutron star FX: the flying star is first drawn at ${JSON.stringify(firstFlight.center)}, it left from ${JSON.stringify(release.stars[0])}`)
        const offHitbox = flight.filter((draw) => !draw.sameCenter || !near(draw.center, draw.hitboxAt))
        if (offHitbox.length) problems.push(`neutron star FX: flying star drawn off its hitbox in ${offHitbox.length} draws, first ${JSON.stringify(offHitbox[0])}`)
        if (flight.some((draw) => !visibleFx(draw))) problems.push("neutron star FX: flying star not visible in some draws")
        const detonationStep = attacks.detonations[0]?.step
        if (detonationStep !== undefined && flight.at(-1)?.step < detonationStep - 1) problems.push(`neutron star FX: the flying star stops being drawn on step ${flight.at(-1)?.step}, it explodes on step ${detonationStep}`)
    }
    const detonation = attacks.detonations[0]
    const blackHole = attacks.blackHoles[0]
    if (!detonation || detonation.state !== "fighting") problems.push(`neutron star: no explosion in the round ${JSON.stringify(detonation)}`)
    if (!blackHole) problems.push("neutron star: no black hole")
    else if (detonation && (blackHole.step !== detonation.step || Math.abs(blackHole.at.x - detonation.at.x) > 0.1 || Math.abs(blackHole.at.y - detonation.at.y) > 0.1)) problems.push(`neutron star: black hole ${JSON.stringify(blackHole)} not where and when the star exploded ${JSON.stringify(detonation)}`)
    log("battle", "channel", JSON.stringify(cast ?? null))
    await page.evaluate(({ players, enemies }) => window.__gri75Roster(players, enemies), { players, enemies })
    // The fight itself, stepped deterministically.
    log("battle", "fight")
    await startFight(page)
    // Combat capture: a real frame while the round is still being fought, with atlas and legacy units on the field.
    await sleep(2500)
    const captureState = await page.evaluate(() => {
        const scene = window.__gri75Game.scene.getScene("Game")
        const alive = (name) => [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].filter((creature) => creature.active && creature.name === name).length
        return { state: scene.state, robilton: alive("robilton"), skeleton: alive("skeleton"), zombie: alive("zombie"), iago: alive("iago"), armored_skeleton: alive("armored_skeleton"), arthas: alive("arthas"), fandral: alive("fandral") }
    })
    await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-robilton.png"), timeout: 120000 })
    const stillFighting = await page.evaluate(() => window.__gri75Game.scene.getScene("Game").state === "fighting")
    if (captureState.state !== "fighting" || !stillFighting) problems.push(`battle capture: taken in state ${captureState.state}, not while fighting`)
    if (!captureState.robilton || !(captureState.armored_skeleton || captureState.arthas || captureState.fandral)) problems.push(`battle capture: atlas and legacy units not both on the field ${JSON.stringify(captureState)}`)
    const combat = await page.evaluate(() => {
        const game = window.__gri75Game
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
                    if (!creature.__gri75Boss) (bodies[creature.name] ??= new Set()).add(`${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}`)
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
    const avatar = await historyAvatar(page, legacyNames.includes("robilton") ? "legacy" : "atlas")
    await page.getByRole("button", { name: "Continuar" }).click({ timeout: 180000 })
    await waitGame(page)
    return avatar
}

/** Reloads the page (no switch), reads Robilton's history avatar from the main menu, then continues the run. */
async function reloadWithAvatar(page, label) {
    await page.reload({ timeout: 300000 })
    const avatar = await historyAvatar(page, label)
    await page.getByRole("button", { name: "Continuar" }).click({ timeout: 180000 })
    await waitGame(page)
    return avatar
}

/** Committed portraits, hashed like the bytes the page loads for the history avatar. */
const PORTRAIT_FILES = { rig: "portraits/robilton-rig.webp", legacy: "portraits/robilton.webp" }
const PORTRAIT_HASHES = Object.fromEntries(Object.entries(PORTRAIT_FILES).map(([key, file]) => [key, existsSync(join(ASSETS, file)) ? sha256(readFileSync(join(ASSETS, file))) : null]))

/**
 * Robilton's avatar as the run history renders it (`RecordItem`: `CharacterAvatar` in a level badge),
 * opened from the main menu of the reloaded page: the image file it loaded, whether it decoded, the
 * hash of the served bytes, and a capture of the circular avatar (adapted from the GRI-69 check).
 */
async function historyAvatar(page, label) {
    await page.getByRole("button", { name: "Histórico" }).click({ timeout: 180000 })
    await page.getByRole("tab", { name: /^Runs/ }).click()
    const avatar = page.locator("#history-runs-panel article").first().locator("div", { has: page.locator('[title="robilton"]') }).last()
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
    const { characterPortraitPath } = await import("/src/game/creature/visual/CreatureVisualMigration.ts")
    const game = window.__gri75Game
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
        // The portrait CharacterAvatar shows for Robilton: it follows the same visual choice as the sprite.
        robiltonPortrait: characterPortraitPath("robilton"),
        textures: Object.fromEntries(["dranho", "iago", "jacrost", "zombie", "skeleton", "robilton"].map((name) => {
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
    await page.evaluate(({ players, enemies }) => window.__gri75Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri75Game
        const scene = game.scene.getScene("Game")
        const roster = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
        // Nobody dies while measuring: the roster stays the reference composition.
        for (const creature of roster) creature.takeDamage = () => 0
        // Projectiles and their effects cost the same with both visuals and dominate the frame on the
        // headless software renderer (SwiftShader). The cost compares the visuals, so the gravity arrows are
        // not fired while measuring: the units still walk, attack, cast and animate.
        for (const creature of roster) if (creature.name === "robilton") creature.landAttack = () => undefined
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
    await page.waitForFunction(() => window.__gri75Game.scene.getScene("Game").state === "idle", null, { timeout: 300000 }).catch(() => problems.push(`cost ${pilot.name} (${label}): the round did not go back to idle`))
    await sleep(1500)
    if (sample.measuredFrames < MIN_COST_FRAMES) {
        problems.push(`cost ${pilot.name} (${label}): the longest contiguous reference segment has ${sample.measuredFrames} frames, at least ${MIN_COST_FRAMES} needed (${sample.segments} segments, ${sample.totalFrames} frames)`)
    }
    return {
        condition: `state === "fighting" and the whole roster (${players.join(", ")} vs ${enemies.join(", ")}) alive, Robilton's gravity arrows not fired; metrics over the longest contiguous segment`,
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
        const scene = window.__gri75Game.scene.getScene("Game")
        window.__gri75Roster(["robilton", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const start = await page.evaluate(readRun)

    // Kept in the evidence as it is measured, so a later failure (the reversal) never loses it.
    const cost = (evidence.cost = {})
    for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    // Reversal: every pilot back to its legacy visual.
    await page.evaluate(() => {
        const scene = window.__gri75Game.scene.getScene("Game")
        window.__gri75Roster(["robilton", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    // A finished run in the history with this composition (outside the run keys): its avatars are
    // rendered by the main menu after each reload, with the rig portrait first, then the legacy one
    // after the switch, then the rig one again.
    await page.evaluate(() => {
        const comp = JSON.parse(localStorage.getItem("characters") ?? "[]")
        const records = JSON.parse(localStorage.getItem("gamerecords") ?? "[]")
        records.unshift({ finishedAt: Date.now(), floor: 1, comp, augments: [], traits: [], runId: "gri75-history-avatar" })
        localStorage.setItem("gamerecords", JSON.stringify(records))
    })
    const atlasAvatarBefore = await reloadWithAvatar(page, "atlas-before")
    const beforeSwitch = await page.evaluate(readRun)
    const legacyAvatar = await switchVisuals(page, PILOTS.map((pilot) => pilot.name))
    const asLegacy = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")

    await page.evaluate(() => {
        const scene = window.__gri75Game.scene.getScene("Game")
        window.__gri75Roster(["robilton", "iago", "dranho"], ["skeleton", "zombie"])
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
    // Only Robilton goes back to his SVG sheet and old portrait; the other migrated creatures keep their atlas.
    if (!/^576x/.test(asLegacy.textures.robilton ?? "")) problems.push(`reversal: legacy robilton sheet not loaded ${JSON.stringify(asLegacy.textures)}`)
    if (asLegacy.robiltonPortrait !== "portraits/robilton.webp") problems.push(`reversal: legacy Robilton shows portrait ${asLegacy.robiltonPortrait}`)
    if (start.robiltonPortrait !== "portraits/robilton-rig.webp" || backToAtlas.robiltonPortrait !== "portraits/robilton-rig.webp") problems.push(`reversal: atlas Robilton shows portrait ${start.robiltonPortrait} / ${backToAtlas.robiltonPortrait}`)
    for (const name of ["dranho", "iago", "jacrost", "zombie", "skeleton"]) if (asLegacy.textures[name] !== start.textures[name]) problems.push(`reversal: ${name} changed visual with Robilton (${asLegacy.textures[name]} vs ${start.textures[name]})`)
    if (JSON.stringify(backToAtlas.textures) !== JSON.stringify(start.textures)) problems.push(`reversal: atlas textures not restored ${JSON.stringify(backToAtlas.textures)}`)
    if (backToAtlas.legacyChoice !== null) problems.push("reversal: the legacy choice was not cleared")
    // The circular avatar of the record history: the image the page actually loaded and decoded.
    const avatarProblems = (avatar, file, hash, label) => {
        if (avatar.src !== `/assets/${file}`) problems.push(`history avatar ${label}: shows ${avatar.src}, expected /assets/${file}`)
        if (!avatar.complete || !(avatar.naturalWidth > 0)) problems.push(`history avatar ${label}: image did not load (${JSON.stringify(avatar)})`)
        if (avatar.sha256 !== hash) problems.push(`history avatar ${label}: served bytes differ from the committed ${file}`)
    }
    avatarProblems(atlasAvatarBefore, PORTRAIT_FILES.rig, PORTRAIT_HASHES.rig, "atlas (before the switch)")
    avatarProblems(legacyAvatar, PORTRAIT_FILES.legacy, PORTRAIT_HASHES.legacy, "legacy")
    avatarProblems(atlasAvatar, PORTRAIT_FILES.rig, PORTRAIT_HASHES.rig, "atlas (back)")
    await page.close()
    const summary = (run) => ({ hydrated: run.hydrated, textures: run.textures, robiltonPortrait: run.robiltonPortrait, legacyChoice: run.legacyChoice })
    return { cost, reversal: { start: summary(start), beforeSwitch: summary(beforeSwitch), asLegacy: summary(asLegacy), beforeBack: summary(beforeBack), backToAtlas: summary(backToAtlas), historyAvatar: { atlasBefore: atlasAvatarBefore, legacy: legacyAvatar, atlas: atlasAvatar } } }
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
writeFileSync(join(OUT, "robilton-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
