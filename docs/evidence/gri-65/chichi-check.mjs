// GRI-65 evidence: Chichi, the first character migrated from an LPC sheet to her rig atlas, in
// /preview and in real fights, next to the migrated creatures (Dranho, Iago, Zombie, Skeleton) and to
// creatures that keep their legacy visuals.
//
//   GF_URL=http://127.0.0.1:7156/ GF_OUT=<dir> node skeleton-check.mjs
//
// Adapted from docs/evidence/gri-38/skeleton-check.mjs (left untouched: it documents GRI-38). Runs
// against the Vite dev server of this branch and imports the game registries from it (/src/...).
//
// 1. Preview: /preview/creature-chichi (legacy LPC | atlas) and /preview/creature-pilotos (every
//    rig atlas side by side). Captures, frame stepping, realign and impact, missing-frame check.
// 2. Load: Chichi's legacy sheet and atlas N times in a probe scene of the running game.
// 3. Battle (atlas): Chichi with migrated and legacy creatures. Texture, initial frame, size,
//    origin, body, depth, animations, repeats, a controlled attack of each variant, and the Ki
//    Clone from the three placements (translucent, same texture and animations, FX from the clone).
// 4. Battle cost: 6 Chichis with the atlas and with the legacy sheet (debug menu switch).
// 5. Reversal: the debug menu switches Chichi to her legacy sheet and back; the saved run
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
const ATLAS_FILES = { texture: "spritesheets/characters/chichi-rig.png", json: "spritesheets/characters/chichi-rig.json", legacy: "spritesheets/characters/chichi.png", rigPortrait: "portraits/chichi-rig.webp", legacyPortrait: "portraits/chichi.webp" }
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
]
/** The creature this change migrates. */
const CHICHI = MIGRATED.find((creature) => creature.name === "chichi")
const PILOTS = [CHICHI]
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
        Object.defineProperty(window, "__gri65Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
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
    await page.waitForFunction(() => window.__gri65Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(1500)
}

// ---------------------------------------------------------------------------------------------
// 1. Preview
// ---------------------------------------------------------------------------------------------
/**
 * Captures the whole compare canvas. A canvas larger than what its scroll container shows is only
 * painted where it is visible, so it is captured in parts: the container (and the page) is scrolled
 * over the canvas and each visible region is saved as `<name>-part<n>.png` with its canvas offset.
 * The parts must cover every canvas pixel; `docs/evidence/gri-65` stitches them into `<name>.webp`.
 */
async function captureCanvas(page, name) {
    const canvas = page.locator("canvas").first()
    // The parts are taken over several hundred ms: every sprite must stay paused on the same frame.
    const frames = () =>
        page.evaluate(() =>
            window.__gri65Game.scene
                .getScenes(true)[0]
                .children.list.filter((object) => object.type === "Sprite")
                .map((sprite) => `${sprite.anims.currentAnim?.key}:${sprite.anims.currentFrame?.index}:${sprite.anims.isPaused}`)
                .join("|")
        )
    const framesBefore = await frames()
    if (/:false(\||$)/.test(framesBefore)) problems.push(`capture ${name}: sprites still playing while the parts are captured`)
    const size = await canvas.evaluate((element) => ({ width: element.width, height: element.height }))
    const parts = []
    const covered = []
    for (let y = 0; y < size.height; ) {
        for (let x = 0; x < size.width; ) {
            const region = await canvas.evaluate((element, { x, y }) => {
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
                const canvasRect = element.getBoundingClientRect()
                let left = Math.max(canvasRect.left, 0)
                let top = Math.max(canvasRect.top, 0)
                let right = Math.min(canvasRect.right, window.innerWidth)
                let bottom = Math.min(canvasRect.bottom, window.innerHeight)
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
            }, { x, y })
            await sleep(400)
            const file = `${name}-part${parts.length + 1}.png`
            await page.screenshot({ path: join(OUT, file), clip: region.clip, timeout: 120000 })
            const part = { file, x: region.offset.x, y: region.offset.y, width: Math.round(region.clip.width), height: Math.round(region.clip.height) }
            parts.push(part)
            covered.push(part)
            if (part.width <= 0 || part.height <= 0) throw new Error(`capture ${name}: empty region at ${x},${y}`)
            // The container cannot scroll further: the coverage check reports what was left out.
            if (part.x + part.width <= x) break
            x = part.x + part.width
        }
        const reached = Math.max(...parts.map((part) => part.y + part.height))
        if (reached <= y) break
        y = reached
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
    if (uncovered.length) problems.push(`capture ${name}: ${uncovered.length} sampled canvas points outside every part (first ${uncovered[0]})`)
    return { name, canvas: size, parts, covered: uncovered.length === 0 }
}

async function previewChecks() {
    const page = await openPage(previewContext)
    const result = {}
    const activeScene = () => page.waitForFunction(() => window.__gri65Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri65Game.scene.getScenes(true)[0]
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
            const scene = window.__gri65Game.scene.getScenes(true)[0]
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
            // Chichi's column must be there.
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
            if (!expected.includes(CHICHI.name)) problems.push(`preview pilotos: ${CHICHI.name} is not in the served manifest`)
            for (const name of expected) {
                const cells = byCreature.get(name)?.size ?? 0
                if (cells !== 20) problems.push(`preview pilotos: ${name} shows ${cells} of 20 action/direction cells`)
            }
            for (const name of byCreature.keys()) if (!expected.includes(name)) problems.push(`preview pilotos: ${name} is drawn but not in the served manifest`)
            if (atlas.length !== expected.length * 20 || legacy.length !== 0) problems.push(`preview pilotos: expected 0 legacy + ${expected.length * 20} atlas animations, got ${legacy.length} + ${atlas.length}`)
            result.pilotosExpected = expected
            result.pilotosCreatures = [...byCreature.keys()].sort()
            result.pilotosChichiCells = byCreature.get(CHICHI.name)?.size ?? 0
        } else {
            // LPC sheets have no casting row: 4 actions x 4 directions on the legacy side.
            if (atlas.length !== 20 || legacy.length !== 16) problems.push(`preview ${view}: expected 16 legacy + 20 atlas animations, got ${legacy.length} + ${atlas.length}`)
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
            const game = window.__gri65Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri65-probe-${pilot.name}-${kind}-${run}`
                    const scene = game.scene.add(probe, {}, true)
                    // Same loader path as the Preloader: the definitions use paths relative to /assets.
                    scene.load.setPath("assets")
                    const bust = `gri65probe=${run}-${Date.now()}`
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
        window.__gri65Roster = (players, enemies) => {
            const scene = window.__gri65Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) {
                scene.playerTeam.remove(creature, true, true)
            }
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri65-${name}-${index}`)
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
    const game = window.__gri65Game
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
        .waitForFunction(() => window.__gri65Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri65Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri65Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    // Chichi and the other migrated creatures with legacy ones (Arthas, Fandral, Zairon, LPC skeleton variants).
    const players = ["chichi", "dranho", "iago", "arthas", "fandral", "zairon"]
    const enemies = ["skeleton", "skeleton", "skeleton", "zombie", "armored_skeleton", "skeleton_necromancer"]
    await page.evaluate(({ players, enemies }) => window.__gri65Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resources = await page.evaluate((names) => {
        const game = window.__gri65Game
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
    await page.evaluate(({ players, enemies }) => window.__gri65Roster([...players, "chichi", "iago", "dranho"], [...enemies, "skeleton", "skeleton", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await page.evaluate((names) => {
        const game = window.__gri65Game
        return Object.fromEntries(names.map((name) => [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]))
    }, MIGRATED.map((pilot) => pilot.name))
    for (const pilot of MIGRATED) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify({ textures: resources[pilot.name].textures, animations: resources[pilot.name].animations })) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    await page.evaluate(({ players, enemies }) => window.__gri65Roster(players, enemies), { players, enemies })

    // Controlled attacks: both variants of Chichi (and of the skeleton against her) through the game's own attack path.
    log("battle", "attacks")
    const attacks = await page.evaluate(() => {
        const game = window.__gri65Game
        const scene = game.scene.getScene("Game")
        const chichi = scene.playerTeam.getChildren().find((creature) => creature.name === "chichi")
        const skeleton = scene.enemyTeam.getChildren().find((creature) => creature.name === "skeleton")
        const results = []
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const [attacker, target] of [[chichi, skeleton], [skeleton, chichi]]) {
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
        const scene = window.__gri65Game.scene.getScene("Game")
        const alive = (name) => [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].filter((creature) => creature.active && creature.name === name).length
        // The Ki Clone on the field for the capture.
        const chichi = scene.playerTeam.getChildren().find((creature) => creature.name === "chichi" && creature.active)
        if (chichi && !chichi.clone) chichi.castAbility()
        return { state: scene.state, chichi: alive("chichi"), kiClone: Boolean(chichi?.clone?.active), skeleton: alive("skeleton"), zombie: alive("zombie"), armored_skeleton: alive("armored_skeleton"), arthas: alive("arthas") }
    })
    await sleep(300)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-chichi.png"), timeout: 120000 })
    const stillFighting = await page.evaluate(() => window.__gri65Game.scene.getScene("Game").state === "fighting")
    if (captureState.state !== "fighting" || !stillFighting) problems.push(`battle capture: taken in state ${captureState.state}, not while fighting`)
    if (!captureState.chichi || !captureState.kiClone || !(captureState.armored_skeleton || captureState.arthas)) problems.push(`battle capture: atlas and legacy units not both on the field ${JSON.stringify(captureState)}`)
    // Ki Clone through the normal combat flow, from every placement: Chichi fills her mana and the
    // game casts; the clone is another Chichi, translucent, on the same texture and animations. The
    // FX are recorded where and when they first appear: the leaves on the cast, the Ki Orb when it is
    // launched after Chichi's next impact (middle) and the first drawn Renewing Mist (back).
    log("battle", "ki clone")
    const kiClone = await page.evaluate(async () => {
        const { WindRazor } = await import("/src/game/objects/Projectile/WindRazor.ts")
        const { RenewingMistChannel } = await import("/src/game/fx/RenewingMistChannel.ts")
        const { LeavesFx } = await import("/src/game/fx/LeavesFx.ts")
        const game = window.__gri65Game
        const scene = game.scene.getScene("Game")
        const resources = () => ({
            textures: game.textures.getTextureKeys().filter((key) => key === "chichi" || key.startsWith("chichi-")).length,
            animations: game.anims.anims.keys().filter((key) => key.startsWith("chichi-")).length,
        })
        const player = (name) => scene.playerTeam.getChildren().find((creature) => creature.name === name && creature.active)
        const distance = (a, b) => Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 10) / 10
        const STEP_MS = 1000 / 60
        let steps = 0
        const events = []
        const record = (event) => events.push({ step: steps, ...event })

        // Instrumentation on the game's own classes (same module instances as the running game).
        const originals = {
            fire: WindRazor.prototype.fire,
            mistUpdate: RenewingMistChannel.prototype.updateBeamPosition,
        }
        WindRazor.prototype.fire = function (...args) {
            const owner = this.owner
            record({ kind: "orb-fire", at: { x: this.x, y: this.y }, ownerName: owner?.name, ownerIsClone: Boolean(owner?.master), ownerAt: owner ? { x: owner.x, y: owner.y } : null })
            return originals.fire.apply(this, args)
        }
        RenewingMistChannel.prototype.updateBeamPosition = function (...args) {
            // The source glow (first circle) and the start of every beam stroke (each path's moveTo).
            let glow = null
            const strokes = []
            const fillCircle = this.fillCircle
            const moveTo = this.moveTo
            this.fillCircle = (x, y, radius) => {
                glow ??= { x, y }
                return fillCircle.call(this, x, y, radius)
            }
            this.moveTo = (x, y) => {
                strokes.push({ x, y })
                return moveTo.call(this, x, y)
            }
            const result = originals.mistUpdate.apply(this, args)
            delete this.fillCircle
            delete this.moveTo
            const caster = this.caster
            if (glow && caster) record({ kind: "mist-draw", glow, strokes, casterIsClone: Boolean(caster.master), casterAt: { x: caster.x, y: caster.y }, target: this.target?.name, targetIsAlly: Boolean(this.target && (scene.playerTeam.contains(this.target) || scene.playerTeam.minions.contains(this.target))) })
            return result
        }
        // Round calls scheduled while Chichi's attack lands (the Ki Orb launch): the delay chosen then.
        let landing = false
        // Random delays drawn while the attack lands, captured from the draw itself (not from the timer).
        const landingDraws = []
        const floatBetween = Phaser.Math.FloatBetween
        Phaser.Math.FloatBetween = (...args) => {
            const value = floatBetween(...args)
            if (landing) landingDraws.push(value)
            return value
        }
        const scheduleRoundCall = scene.scheduleRoundCall
        scene.scheduleRoundCall = function (delayMs, callback) {
            if (landing) record({ kind: "orb-schedule", delayMs, drawn: [...landingDraws] })
            return scheduleRoundCall.call(this, delayMs, callback)
        }

        const before = resources()
        const chichi = player("chichi")
        const roster = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
        // Nobody dies during these checks, so the same units stay on the field. The enemies do not
        // cast either: headless steps do not advance tweens, so a Slam would never finish its scale
        // tween here and would leave the skeletons grown for the fight measured afterwards.
        for (const creature of roster) creature.takeDamage = () => 0
        const enemyManaLocks = scene.enemyTeam.getChildren().map((creature) => [creature, creature.manaLocked])
        for (const [creature] of enemyManaLocks) creature.manaLocked = true
        const cases = []
        game.loop.sleep()
        let time = performance.now()
        const step = () => {
            time += STEP_MS
            steps += 1
            game.headlessStep(time, STEP_MS)
        }
        try {
            for (const placement of ["front", "middle", "back"]) {
                // The previous clone leaves on its own timer, as in a real fight.
                for (let guard = 0; guard < 600 && (chichi.clone || chichi.casting); guard++) step()
                chichi.getPlacement = () => placement
                if (placement === "back") {
                    const ally = player("iago") ?? player("dranho")
                    ally.health = Math.round(ally.maxHealth * 0.5)
                }
                const firstEvent = events.length
                const objects = new Set(scene.children.list)
                let impactStep = null
                let impactCloneAt = null
                const castAbility = chichi.castAbility
                chichi.castAbility = function (...args) {
                    const result = castAbility.apply(this, args)
                    record({ kind: "cast" })
                    // The next attack Chichi lands goes through the placement behaviour the cast installed.
                    const landAttack = this.landAttack
                    this.landAttack = function (...landArgs) {
                        if (impactStep === null) {
                            impactStep = steps
                            impactCloneAt = this.clone ? { x: this.clone.x, y: this.clone.y } : null
                        }
                        landing = true
                        landingDraws.length = 0
                        try {
                            return landAttack.apply(this, landArgs)
                        } finally {
                            landing = false
                        }
                    }
                    return result
                }
                chichi.gainMana(chichi.maxMana)
                delete chichi.castAbility
                const clone = chichi.clone
                const castStep = steps
                if (!clone) {
                    cases.push({ placement, cast: false })
                    continue
                }
                const leaves = scene.children.list.filter((object) => !objects.has(object) && object instanceof LeavesFx)
                const row = {
                    placement,
                    cast: true,
                    clone: {
                        name: clone.name,
                        texture: clone.texture.key,
                        frame: clone.frame.name,
                        alpha: clone.alpha,
                        size: `${clone.width}x${clone.height}`,
                        origin: `${clone.originX},${clone.originY}`,
                        body: `${clone.body.width}x${clone.body.height}@${clone.body.offset.x},${clone.body.offset.y}`,
                        inMinions: chichi.team.minions.contains(clone),
                    },
                    leavesOnCast: leaves.map((object) => distance(object, clone)),
                }
                const alphas = new Set()
                const animations = new Set()
                for (let index = 0; index < 120 && clone.active; index++) {
                    step()
                    if (!clone.active) break
                    alphas.add(clone.alpha)
                    animations.add(clone.anims.currentAnim?.key)
                }
                row.clone.alphasWhileAlive = [...alphas]
                row.clone.animationsPlayed = [...animations].filter(Boolean)
                const own = events.slice(firstEvent)
                row.impact = impactStep === null ? null : { msAfterCast: Math.round((impactStep - castStep) * STEP_MS), cloneAt: impactCloneAt }
                if (placement === "middle") {
                    const fire = own.find((event) => event.kind === "orb-fire")
                    const scheduled = own.find((event) => event.kind === "orb-schedule")
                    row.kiOrb = fire
                        ? {
                              msAfterImpact: impactStep === null ? null : Math.round((fire.step - impactStep) * STEP_MS),
                              // The delay drawn when the launch was scheduled, on the impact step, and the one observed.
                              scheduledDelayMs: scheduled ? Math.round(scheduled.delayMs * 10) / 10 : null,
                              scheduledOnImpactStep: scheduled ? scheduled.step === impactStep : false,
                              // The draw made right before the timer was scheduled (earlier draws of the landing are the hit's own).
                              drawnDelayMs: scheduled?.drawn.length ? Math.round(scheduled.drawn.at(-1) * 10) / 10 : null,
                              timerGotTheDraw: scheduled?.drawn.length ? scheduled.drawn.at(-1) === scheduled.delayMs : false,
                              observedDelayMs: scheduled ? Math.round((fire.step - scheduled.step) * STEP_MS * 10) / 10 : null,
                              ownerIsClone: fire.ownerIsClone,
                              fromCloneAtImpactPx: impactCloneAt ? distance(fire.at, impactCloneAt) : null,
                          }
                        : null
                }
                if (placement === "back") {
                    const draws = own.filter((event) => event.kind === "mist-draw" && event.casterIsClone)
                    row.renewingMist = draws.length
                        ? {
                              msAfterCast: Math.round((draws[0].step - castStep) * STEP_MS),
                              target: draws[0].target,
                              // Lowest-health ally of Chichi's team, summoned minions included (Zairon's skeletons).
                              targetsAlwaysAllies: draws.every((draw) => draw.targetIsAlly),
                              draws: draws.length,
                              // Drawn from the clone (18 px above its feet origin) on every update.
                              maxGlowOffsetPx: Math.max(...draws.map((draw) => distance(draw.glow, { x: draw.casterAt.x, y: draw.casterAt.y - 18 }))),
                              strokesPerDraw: Math.min(...draws.map((draw) => draw.strokes.length)),
                              maxStrokeStartOffsetPx: Math.max(...draws.flatMap((draw) => draw.strokes.map((stroke) => distance(stroke, { x: draw.casterAt.x, y: draw.casterAt.y - 18 })))),
                          }
                        : null
                }
                cases.push(row)
            }
            for (let guard = 0; guard < 600 && chichi.clone; guard++) step()
        } finally {
            game.loop.wake()
            WindRazor.prototype.fire = originals.fire
            RenewingMistChannel.prototype.updateBeamPosition = originals.mistUpdate
            delete scene.scheduleRoundCall
            Phaser.Math.FloatBetween = floatBetween
            for (const creature of roster) delete creature.takeDamage
            for (const [creature, locked] of enemyManaLocks) creature.manaLocked = locked
        }
        return { before, after: resources(), cases }
    })
    if (JSON.stringify(kiClone.before) !== JSON.stringify(kiClone.after)) problems.push(`ki clone: changed resources ${JSON.stringify(kiClone.before)} -> ${JSON.stringify(kiClone.after)}`)
    for (const row of kiClone.cases) {
        if (!row.cast) {
            problems.push(`ki clone ${row.placement}: the game did not cast when the mana filled`)
            continue
        }
        const clone = row.clone
        if (clone.name !== "chichi" || clone.texture !== "chichi" || clone.frame !== "idle_down_0") problems.push(`ki clone ${row.placement}: ${clone.name} on ${clone.texture}/${clone.frame}`)
        if (!(clone.alpha > 0 && clone.alpha < 1) || clone.alphasWhileAlive.some((alpha) => !(alpha > 0 && alpha < 1))) problems.push(`ki clone ${row.placement}: not translucent (${clone.alpha}, then ${clone.alphasWhileAlive})`)
        if (clone.size !== "64x64" || clone.origin !== "0.5,0.75" || clone.body !== EXPECTED_BODY) problems.push(`ki clone ${row.placement}: geometry ${clone.size} ${clone.origin} ${clone.body}`)
        if (!clone.inMinions) problems.push(`ki clone ${row.placement}: not on the minion group`)
        if (clone.animationsPlayed.some((key) => !key.startsWith("chichi-"))) problems.push(`ki clone ${row.placement}: played ${clone.animationsPlayed}`)
        if (row.leavesOnCast.length !== 1 || row.leavesOnCast[0] > 1) problems.push(`ki clone ${row.placement}: leaves ${JSON.stringify(row.leavesOnCast)} px from the clone`)
        if (row.placement === "middle") {
            const orb = row.kiOrb
            if (!row.impact || !orb) problems.push(`ki clone middle: impact ${JSON.stringify(row.impact)}, Ki Orb ${JSON.stringify(orb)}`)
            else {
                if (!orb.ownerIsClone || orb.fromCloneAtImpactPx > 1) problems.push(`ki clone middle: Ki Orb launched ${orb.fromCloneAtImpactPx} px from where the clone stood at the impact (owner is clone: ${orb.ownerIsClone})`)
                // One simulation step of tolerance: the timer fires on the first step at or after its delay.
                if (!orb.timerGotTheDraw) problems.push(`ki clone middle: the Ki Orb timer did not receive the delay drawn at the impact (${JSON.stringify(orb)})`)
                if (!orb.scheduledOnImpactStep || orb.scheduledDelayMs === null) problems.push(`ki clone middle: the Ki Orb launch was not scheduled on the impact (${JSON.stringify(orb)})`)
                else if (!(orb.observedDelayMs >= orb.scheduledDelayMs - 0.01 && orb.observedDelayMs < orb.scheduledDelayMs + STEP_MS_NODE + 0.01)) problems.push(`ki clone middle: Ki Orb launched ${orb.observedDelayMs} ms after the scheduling, scheduled for ${orb.scheduledDelayMs} ms`)
            }
        }
        if (row.placement === "back") {
            const mist = row.renewingMist
            if (!mist) problems.push("ki clone back: no Renewing Mist drawn from the clone")
            else {
                if (!mist.targetsAlwaysAllies) problems.push("ki clone back: Renewing Mist channelled on an enemy")
                if (mist.maxGlowOffsetPx > 0.5) problems.push(`ki clone back: Renewing Mist glow drawn ${mist.maxGlowOffsetPx} px away from the clone`)
                if (!(mist.strokesPerDraw > 0) || mist.maxStrokeStartOffsetPx > 0.5) problems.push(`ki clone back: Renewing Mist strokes start ${mist.maxStrokeStartOffsetPx} px away from the clone (${mist.strokesPerDraw} strokes per draw)`)
                if (mist.msAfterCast > 100) problems.push(`ki clone back: Renewing Mist first drawn ${mist.msAfterCast} ms after the cast`)
            }
        }
    }

    const combat = await page.evaluate(() => {
        const game = window.__gri65Game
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
                    if (!creature.__gri65Boss && creature.scaleY === creature.baseScale) (bodies[creature.name] ??= new Set()).add(`${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}`)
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
    return { units, resources, resourcesAfterRepeats, attacks, kiClone, capture: { ...captureState, stillFightingAfterCapture: stillFighting }, combat }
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
    const avatar = await historyAvatar(page, legacyNames.includes("chichi") ? "legacy" : "atlas")
    await page.getByRole("button", { name: "Continuar" }).click({ timeout: 180000 })
    await waitGame(page)
    return avatar
}

/**
 * Chichi's avatar as the run history renders it (`RecordItem`: `CharacterAvatar` in a level badge),
 * opened from the main menu of the reloaded page: the image file it loaded, whether it decoded, and
 * a capture of the circular avatar.
 */
async function historyAvatar(page, label) {
    await page.getByRole("button", { name: "Histórico" }).click({ timeout: 180000 })
    await page.getByRole("tab", { name: /^Runs/ }).click()
    const avatar = page.locator("#history-runs-panel article").first().locator("div", { has: page.locator('[title="chichi"]') }).last()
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
    const game = window.__gri65Game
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
        portrait: characterPortraitPath("chichi"),
        textures: Object.fromEntries(["dranho", "iago", "zombie", "skeleton", "maximus", "mordred", "chichi"].map((name) => {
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
    await page.evaluate(({ players, enemies }) => window.__gri65Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri65Game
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
    await page.waitForFunction(() => window.__gri65Game.scene.getScene("Game").state === "idle", null, { timeout: 60000 }).catch(() => undefined)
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
        const scene = window.__gri65Game.scene.getScene("Game")
        window.__gri65Roster(["iago", "dranho", "chichi"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const start = await page.evaluate(readRun)

    const cost = {}
    for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    // Reversal: every pilot back to its legacy visual.
    await page.evaluate(() => {
        const scene = window.__gri65Game.scene.getScene("Game")
        window.__gri65Roster(["iago", "dranho", "chichi"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    // A finished run in the history with this composition: its avatars are rendered after each reload.
    await page.evaluate(() => {
        const comp = JSON.parse(localStorage.getItem("characters") ?? "[]")
        const records = JSON.parse(localStorage.getItem("gamerecords") ?? "[]")
        records.unshift({ finishedAt: Date.now(), floor: 1, comp, augments: [], traits: [], runId: "gri65-history-avatar" })
        localStorage.setItem("gamerecords", JSON.stringify(records))
    })
    const beforeSwitch = await page.evaluate(readRun)
    const legacyAvatar = await switchVisuals(page, PILOTS.map((pilot) => pilot.name))
    const asLegacy = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")

    await page.evaluate(() => {
        const scene = window.__gri65Game.scene.getScene("Game")
        window.__gri65Roster(["iago", "dranho", "chichi"], ["skeleton", "zombie"])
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
    // Only Chichi goes back to her LPC sheet (and portrait); the other migrated creatures keep their atlas.
    if (!/^832x/.test(asLegacy.textures.chichi ?? "")) problems.push(`reversal: legacy Chichi sheet not loaded ${JSON.stringify(asLegacy.textures)}`)
    for (const name of ["dranho", "iago", "zombie", "skeleton", "maximus", "mordred"]) if (asLegacy.textures[name] !== start.textures[name]) problems.push(`reversal: ${name} changed visual with Chichi (${asLegacy.textures[name]} vs ${start.textures[name]})`)
    if (start.portrait !== "portraits/chichi-rig.webp" || asLegacy.portrait !== "portraits/chichi.webp" || backToAtlas.portrait !== "portraits/chichi-rig.webp") problems.push(`reversal: portrait ${start.portrait} -> ${asLegacy.portrait} -> ${backToAtlas.portrait}`)
    if (backToAtlas.textures.chichi !== ATLAS_PAGE || start.textures.chichi !== ATLAS_PAGE) problems.push(`reversal: Chichi atlas ${start.textures.chichi} -> ${backToAtlas.textures.chichi}, committed atlas ${ATLAS_PAGE}`)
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
writeFileSync(join(OUT, "chichi-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
