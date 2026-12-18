// GRI-68 evidence: Freud on his rig atlas. Adapted from GRI-66 (Lalatina, left untouched: it documents
// GRI-66). Uses the actual Vite manifest, Phaser loaders and debug menu. Freud's legacy class plays two
// rows of the 128x128 `freud_attacking.png` (`FREUD_ATTACK_SHEET.rows`): the preview must show each row
// on the legacy side of its rig attack, with that row's frame count and impact frame.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "playwright"

const base = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const out = process.env.GF_OUT ?? "."
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const evidence = { browser: `Chromium ${browser.version()}`, renderer: "headless WebGL / SwiftShader", problems: [] }
const page = await browser.newPage({ viewport: { width: 1760, height: 1080 } })
page.setDefaultTimeout(180000)
page.on("pageerror", (error) => evidence.problems.push(String(error)))
page.on("response", (response) => { if (response.status() >= 400) evidence.problems.push(`${response.status()} ${response.url()}`) })
page.on("console", (message) => {
    if (["warning", "error"].includes(message.type()) && /missing.*(?:frame|texture|animation)|failed to process|already in use/i.test(message.text())) {
        evidence.problems.push(message.text())
    }
})
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, "removeCanvas", { configurable: true, set(value) {
        Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
        if (this.textures && this.anims && this.scene) games.push(this)
    } })
    Object.defineProperty(window, "gri68Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // The comparison is larger than the viewport. Copy the rendered canvas immediately after
    // Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(() => new Promise((resolve) => {
        const game = window.gri68Game
        game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
    }))
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) => page.waitForFunction((scale) => {
    const scene = window.gri68Game?.scene.getScenes(true)[0]
    return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
}, zoom)
const previewSprites = () => page.evaluate(() => window.gri68Game.scene.getScenes(true)[0].children.list
    .filter((object) => object.anims?.currentAnim).map((sprite) => ({
        texture: sprite.texture.key, animation: sprite.anims.currentAnim.key, index: sprite.anims.currentFrame.index,
        frames: sprite.anims.currentAnim.frames.map(({ textureFrame }) => textureFrame),
        paused: sprite.anims.isPaused, present: sprite.anims.currentAnim.frames.every(({ textureFrame }) => sprite.texture.has(textureFrame)),
    })))
const button = (name) => page.getByRole("button", { name, exact: true })

/** Freud's legacy attack contract, read from the module the game, the preview and the exporter share. */
async function attackSheet() {
    return page.evaluate(async () => {
        const { FREUD_ATTACK_SHEET } = await import("/src/game/creature/visual/LegacyAttackSheets.ts")
        return JSON.parse(JSON.stringify(FREUD_ATTACK_SHEET))
    })
}

/**
 * The canvas covers only the visible region (at most PREVIEW_MAX_CANVAS_SIZE per side, the smallest
 * MAX_VIEWPORT_DIMS of common devices); scrolling to the far corner must move the camera with it.
 */
async function checkScrolledViewport(name) {
    const result = await page.evaluate(async () => {
        const scroller = document.querySelector('[data-testid="preview-compare-scroll"]')
        const game = window.gri68Game
        const gl = game.renderer.gl
        scroller.scrollTo(scroller.scrollWidth, scroller.scrollHeight)
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const camera = game.scene.getScenes(true)[0].cameras.main
        const view = camera.worldView
        // Pilots are sorted by name: the zombie is the last column.
        const lastPilot = game.scene.getScenes(true)[0].children.list.filter((object) => object.anims?.currentAnim && object.texture.key.endsWith("-zombie"))
        const box = scroller.getBoundingClientRect()
        const shown = game.canvas.getBoundingClientRect()
        const area = { left: box.left + scroller.clientLeft, top: box.top + scroller.clientTop, width: scroller.clientWidth, height: scroller.clientHeight }
        return {
            canvasOnPage: { left: shown.left - area.left, top: shown.top - area.top, width: shown.width, height: shown.height },
            visibleArea: { width: area.width, height: area.height },
            grid: { width: scroller.scrollWidth, height: scroller.scrollHeight },
            canvas: { width: game.canvas.width, height: game.canvas.height },
            window: { width: window.innerWidth, height: window.innerHeight },
            deviceMaxViewport: gl ? [...gl.getParameter(gl.MAX_VIEWPORT_DIMS)] : null,
            scroll: { x: scroller.scrollLeft, y: scroller.scrollTop },
            camera: { x: camera.scrollX, y: camera.scrollY },
            lastPilotInView: lastPilot.some(({ x, y }) => view.contains(x, y)),
        }
    })
    assert(result.grid.width > 4096, `grid ${result.grid.width} px wide`)
    assert(result.canvas.width <= 4096 && result.canvas.height <= 4096, `canvas ${result.canvas.width}x${result.canvas.height}`)
    assert.deepEqual(result.camera, result.scroll)
    assert(result.camera.x + result.canvas.width >= result.grid.width - 1, `right edge: camera ${result.camera.x} + ${result.canvas.width} < ${result.grid.width}`)
    assert(result.camera.y + result.canvas.height >= result.grid.height - 1, `bottom edge: camera ${result.camera.y} + ${result.canvas.height} < ${result.grid.height}`)
    assert(result.lastPilotInView, "The last pilot column is not drawn after scrolling to the corner")
    const { canvasOnPage, visibleArea } = result
    assert(Math.abs(canvasOnPage.left) <= 1 && Math.abs(canvasOnPage.top) <= 1, `canvas is ${canvasOnPage.left},${canvasOnPage.top} px away from the visible scroll area`)
    assert(canvasOnPage.width >= visibleArea.width - 1 && canvasOnPage.height >= visibleArea.height - 1, `canvas ${canvasOnPage.width}x${canvasOnPage.height} does not cover ${visibleArea.width}x${visibleArea.height}`)
    await page.locator('[data-testid="preview-compare-scroll"]').screenshot({ path: join(out, `${name}.png`) })
    return result
}

async function checkPreview() {
    // Large enough to show the whole Freud grid at 2x on one canvas for the captures.
    await page.setViewportSize({ width: 4000, height: 2900 })
    await page.goto(new URL("preview/creature-freud", base).href, { waitUntil: "domcontentloaded" })
    const sheet = await attackSheet()
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present))
    await canvasShot("preview-freud-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2))
    await button("2x").click()
    await waitPreview(2)
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const atlas = frames.filter(({ texture }) => texture.includes("atlas"))
    // LPC has no casting row: 4 actions x 4 directions on the legacy side, 5 x 4 on the atlas side.
    assert.equal(legacy.length, 16)
    assert.equal(atlas.length, 20)
    // Each legacy attack shows its own row of the attack sheet, exactly the declared frames, on its impact.
    const rows = {}
    const directions = ["up", "left", "down", "right"]
    for (const action of ["attacking1", "attacking2"]) {
        const row = sheet.rows[action]
        const legacyAttack = legacy.filter(({ animation }) => animation.includes(`-${action}-`))
        assert.equal(legacyAttack.length, 4, `${action}: legacy sprites`)
        for (const sprite of legacyAttack) {
            assert(sprite.texture.endsWith("-attack"), `${sprite.animation} on ${sprite.texture}`)
            const column = directions.indexOf(sprite.animation.split("-").at(-1))
            const start = row.startingFrame + column * sheet.totalFramesPerRow
            assert.deepEqual(sprite.frames, Array.from({ length: row.usedFramesPerRow }, (_, index) => start + index), `${sprite.animation} frames`)
            assert.equal(sprite.index, row.impactFrame, `${sprite.animation} impact`)
        }
        const atlasAttack = atlas.filter(({ animation }) => animation.includes(`-${action}-`))
        assert.equal(atlasAttack.length, 4)
        for (const sprite of atlasAttack) {
            assert.equal(sprite.frames.length, row.usedFramesPerRow, `${sprite.animation} frame count`)
            assert.equal(sprite.index, row.impactFrame, `${sprite.animation} impact`)
        }
        rows[action] = { legacyRow: row, atlasFrames: atlasAttack[0].frames.length }
    }
    await canvasShot("preview-freud-impact-2x")
    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    assert.equal(pilots.length % 20, 0)
    assert(pilots.length >= 120, `${pilots.length} pilot sprites`)
    assert.equal(pilots.filter(({ texture }) => texture.endsWith("-freud")).length, 20)
    await canvasShot("preview-pilotos-impact")
    await page.setViewportSize({ width: 5200, height: 1800 })
    const viewports = {}
    for (const zoom of [2, 4]) {
        await button(`${zoom}x`).click()
        await waitPreview(zoom)
        viewports[`${zoom}x`] = await checkScrolledViewport(`preview-pilotos-${zoom}x-scrolled`)
        assert(viewports[`${zoom}x`].window.width > 4096, "window must be wider than the canvas limit")
    }
    await page.setViewportSize({ width: 1760, height: 1080 })
    return { legacy: legacy.length, atlas: atlas.length, pilots: pilots.length, rows, viewports }
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri68Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri68Game
        // Rows in the format of docs/evidence/gri-36/load-times.json sources (`<file>#load`): one per
        // visual, with the bytes the dev server served for its files, hashed like the committed ones.
        const results = []
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            const urls = new Set()
            let pages
            for (let sample = 0; sample < 5; sample++) {
                const prefix = `gri68-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap = (method) => (key, ...args) => {
                    if (method !== "json") textures.add(`${prefix}:${key}`)
                    for (const value of args) if (typeof value === "string" && value.includes("spritesheets/")) urls.add(value.split("?")[0])
                    scene.load[method](`${prefix}:${key}`, ...args.map((value) => typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value))
                }
                const visual = migratedCreatureVisual("freud", new Set(mode === "legacy" ? ["freud"] : []))
                visual.preload({ load: { atlas: wrap("atlas"), json: wrap("json"), spritesheet: wrap("spritesheet") } })
                await new Promise((resolve, reject) => {
                    const start = performance.now()
                    scene.load.once("complete", () => {
                        samples.push(Math.round(performance.now() - start))
                        pages = [...textures].map((key) => {
                            if (!game.textures.exists(key)) throw new Error(`Missing probe texture ${key}`)
                            const { width, height } = game.textures.get(key).source[0]
                            return { key: key.split(":")[1], width, height }
                        })
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:freud-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:freud-atlas-data`)
                game.scene.remove(prefix)
            }
            const files = {}
            for (const url of [...urls].sort()) {
                const bytes = await (await fetch(`/assets/${url}`, { cache: "no-store" })).arrayBuffer()
                const digest = await crypto.subtle.digest("SHA-256", bytes)
                files[url] = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
            }
            results.push({ creature: "freud", visual: mode, samples, medianMs: [...samples].sort((a, b) => a - b)[2], pages, files })
        }
        return results
    })
}

async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri68Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri68-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.3 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const freud = add("freud", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "freud" || key === "freud_attacking").length
        const animationCount = () => game.anims.anims.keys().filter((key) => key.startsWith("freud-")).length
        const resources = [textureCount(), animationCount()]
        add("freud", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Freud added resources")
        // Already migrated (Arthas, Iago) and legacy (Fandral) characters in the same fight.
        add("arthas", 2)
        add("iago", 3)
        add("fandral", 4)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
        }
        window.gri68Freud = freud
        return { resources, frame: freud.frame.name, roster: players.getChildren().map((unit) => unit.name), enemies: enemies.getChildren().map((unit) => unit.name) }
    })
}

/**
 * Each variant through the game's attack path, stepped at 60 FPS: one impact on the configured frame,
 * a Soul Knife leaving Freud's position at that moment, and the same origin, size, depth and Arcade body
 * on every step of the throw (the overflowing trim never moves the creature).
 */
async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri68Freud
        const scene = unit.scene
        const target = scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri68Game
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const variant of ["attacking1", "attacking2"]) {
                const hits = []
                const knives = []
                unit.getAttackingAnimation = () => variant
                unit.target = target
                const targets = []
                unit.landAttack = function (...args) {
                    hits.push(unit.anims.currentFrame.index)
                    targets.push({ target: unit.target?.name ?? null, active: Boolean(unit.target?.active), self: unit.active })
                    const at = { x: Math.round(unit.x), y: Math.round(unit.y) }
                    // Every projectile adds itself to the scene in its constructor: record what the impact creates.
                    const existing = scene.add.existing
                    const added = []
                    scene.add.existing = function (object) {
                        added.push(object)
                        return existing.call(this, object)
                    }
                    try {
                        return land.apply(this, args)
                    } finally {
                        scene.add.existing = existing
                        for (const object of added) {
                            if (object.owner === unit) knives.push({ type: object.constructor.name, owner: true, x: Math.round(object.x), y: Math.round(object.y), unit: at })
                        }
                    }
                }
                unit.startAttack()
                let extent = 0
                for (let tick = 0; tick < 600 && unit.attacking; tick++) {
                    time += 1000 / 60
                    game.headlessStep(time, 1000 / 60)
                    extent = Math.max(extent, unit.frame.cutWidth)
                    const { x, y } = unit.body.offset
                    if (x !== before.x || y !== before.y || unit.body.sourceWidth !== before.w || unit.body.sourceHeight !== before.h || unit.width !== 64 || unit.height !== 64 || unit.originX !== 0.5 || unit.originY !== 0.75 || unit.depth !== depth) {
                        throw new Error(`Geometry changed during ${variant}`)
                    }
                }
                results.push({ variant, hits, expected: unit.getAttackAnimationImpactFrame(variant), frames: unit.anims.currentAnim?.frames.length ?? null, widestTrim: extent, knives, targets })
            }
        } finally {
            unit.getAttackingAnimation = variantFor
            unit.landAttack = land
            game.loop.wake()
        }
        return { before, depth, results }
    })
}

/**
 * Mixed fight through the normal round flow: the round starts, the game steps on a fixed 60 FPS clock
 * and the AI chooses targets and attacks (Freud's mana stays locked: no cast). Records every Freud
 * attack (animation key, impact frames, duration from animation start to end), the Soul Knives he
 * throws, and the Arcade body position relative to the sprite on every step, attacks included.
 */
async function checkMixedFight() {
    const result = await page.evaluate(() => {
        const game = window.gri68Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri68Freud
        const tick = 1000 / 60
        const attacks = []
        let current
        let elapsed = 0
        let knives = 0
        // Every Soul Knife thrown, followed until it lands: the health its hit took from the target.
        const flights = []
        const flightTargets = new Map()
        const bodyRelative = new Set()
        const bodySizes = new Set()
        const land = unit.landAttack
        const finish = (status, extra = {}) => {
            if (!current) return
            attacks.push({
                ...current,
                status,
                durationMs: Math.round(elapsed - current.start),
                ...(status === "interrupted"
                    ? { legitimate: !current.target?.active || scene.state !== "fighting" || unit.casting || unit.frozen || current.target !== unit.target, targetActive: Boolean(current.target?.active) }
                    : {}),
                ...extra,
            })
            current = undefined
        }
        const onStart = (animation) => {
            if (current && animation.key !== current.key) finish("interrupted", { by: animation.key })
            if (!/-attacking/.test(animation.key)) return
            current = {
                key: animation.key,
                variant: animation.key.split("-")[1],
                start: elapsed,
                impacts: [],
                configuredImpact: unit.getAttackAnimationImpactFrame(animation.key.split("-")[1]),
                expectedMs: Math.round(1000 / unit.getAttackingSpeed()),
                target: unit.target,
            }
        }
        const onComplete = (animation) => {
            if (current && animation.key === current.key) finish("completed")
        }
        const onStop = (animation) => {
            if (current && animation.key === current.key) finish("interrupted", { by: "stop" })
        }
        unit.on("animationstart", onStart)
        unit.on("animationcomplete", onComplete)
        unit.on("animationstop", onStop)
        unit.landAttack = function (...args) {
            current?.impacts.push(this.anims.currentFrame?.index)
            const existing = scene.add.existing
            const added = []
            scene.add.existing = function (object) {
                added.push(object)
                return existing.call(this, object)
            }
            try {
                return land.apply(this, args)
            } finally {
                scene.add.existing = existing
                for (const knife of added.filter((object) => object.owner === unit && object.constructor.name === "SoulKnife")) {
                    knives += 1
                    const flight = { target: unit.target?.name ?? null, landed: false, lost: 0 }
                    flightTargets.set(flight, unit.target)
                    flights.push(flight)
                    const onHit = knife.onHit
                    knife.onHit = (target) => {
                        // The test keeps every unit at full health each step: read the loss of this hit alone.
                        const before = { health: target.health, maxHealth: target.maxHealth, generation: target.splitGeneration }
                        const result = onHit(target)
                        flight.landed = true
                        flight.lost = Math.round(before.health - target.health)
                        flight.hitTarget = target.name
                        // A Slime that splits on this hit resets its own health: the hit is real, the loss is not readable.
                        flight.targetSplit = target.splitGeneration !== before.generation || target.maxHealth !== before.maxHealth
                        return result
                    }
                }
            }
        }
        game.loop.sleep()
        let time = scene.time.now
        try {
            scene.requestStartRound()
            const completed = (variant) => attacks.filter((attack) => attack.status === "completed" && attack.variant === variant).length
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            for (let step = 0; step < 60 * 60 && (completed("attacking1") < 2 || completed("attacking2") < 2) && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
                if (!unit.active || !unit.body) break
                const scale = unit.scaleX
                bodyRelative.add(`${(unit.body.x - (unit.x - unit.displayOriginX * scale)).toFixed(2)},${(unit.body.y - (unit.y - unit.displayOriginY * scale)).toFixed(2)},${unit.originX},${unit.originY}`)
                bodySizes.add(`${unit.body.sourceWidth}x${unit.body.sourceHeight}`)
            }
            // Let the knives still in the air land (no new attack is counted after this point).
            const counted = flights.length
            for (let step = 0; step < 120 && flights.slice(0, counted).some((flight) => !flight.landed) && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
            }
            // A knife still in the air flew past a target that is gone (a Slime that split away or died).
            for (const flight of flights.slice(0, counted)) if (!flight.landed) flight.targetGone = !flightTargets.get(flight)?.active
            finish("open")
            return {
                state: scene.state,
                elapsedMs: Math.round(elapsed),
                attacks: attacks.map(({ target, ...attack }) => ({ ...attack, target: target?.name })),
                knives,
                flights: flights.slice(0, counted),
                bodyRelative: [...bodyRelative],
                bodySizes: [...bodySizes],
            }
        } finally {
            unit.off("animationstart", onStart)
            unit.off("animationcomplete", onComplete)
            unit.off("animationstop", onStop)
            unit.landAttack = land
            game.loop.wake()
        }
    })
    await shot("battle-freud")
    return result
}

async function captureThrow(action, glow) {
    const state = await page.evaluate(({ action, activeGlow }) => {
        const unit = window.gri68Freud
        const restore = unit.update
        unit.update = () => undefined
        if (activeGlow) unit.addGlow(0xff66ff, 1)
        unit.play(`freud-${action}-left`)
        const impact = unit.getAttackAnimationImpactFrame(action)
        unit.anims.pause(unit.anims.currentAnim.frames[impact - 1])
        window.gri68RestoreThrow = () => {
            unit.update = restore
            unit.removeAuraGlow()
            unit.idle()
        }
        return { action, frame: unit.frame.name, glow: Boolean(unit.auraGlow), pipeline: unit.pipeline.name }
    }, { action, activeGlow: glow })
    try { await shot(`throw-${action}${glow ? "-glow" : ""}`) }
    finally { await page.evaluate(() => window.gri68RestoreThrow()) }
    return state
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/freud${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
    await portrait.waitFor()
    await portrait.evaluate((img) => img.decode())
    const result = await portrait.evaluate((img) => ({ src: img.getAttribute("src"), width: img.width }))
    await page.getByRole("dialog").screenshot({ path: join(out, `${mode}-history.png`) })
    await button("Fechar histórico").click()
    await button("Fechar Menu").click()
    return result
}

async function switchToLegacy() {
    await button("Open debug menu").click()
    await page.getByLabel("freud (LPC)").click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

try {
    console.log("Preview")
    evidence.preview = await checkPreview()
    console.log("Load, combat and reversal")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() => localStorage.setItem("gamerecords", JSON.stringify([{
        finishedAt: Date.now(), floor: 12, comp: [{ name: "freud", id: "gri68-record", level: 1, items: [] }], traits: [],
    }])))
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    evidence.load = await probeLoad()
    const loadRow = (visual) => evidence.load.find((row) => row.visual === visual)
    assert.equal(loadRow("atlas").pages.length, 1)
    assert.deepEqual(Object.keys(loadRow("atlas").files), ["spritesheets/characters/freud-rig.json", "spritesheets/characters/freud-rig.png"])
    // The legacy visual loads the LPC page and the 128x128 attack sheet.
    assert.equal(loadRow("legacy").pages.length, 2)
    assert.deepEqual(Object.keys(loadRow("legacy").files), ["spritesheets/characters/freud.png", "spritesheets/characters/freud_attacking.png"])
    evidence.battle = await prepareBattle()
    assert.deepEqual(evidence.battle.resources, [1, 20])
    evidence.attacks = await checkAttacks()
    for (const attack of evidence.attacks.results) {
        assert.deepEqual(attack.hits, [attack.expected])
        // The throw (no slash trail) may stay inside the 64x64 frame; it never passes the 64 px draw margins.
        assert(attack.widestTrim > 0 && attack.widestTrim <= 64 + 2 * 64, `${attack.variant}: widest trim ${attack.widestTrim}`)
        assert.equal(attack.knives.length, 1, `${attack.variant}: ${attack.knives.length} Soul Knives`)
        const [knife] = attack.knives
        assert.equal(knife.type, "SoulKnife")
        assert(knife.owner, "Soul Knife owner")
        assert.deepEqual({ x: knife.x, y: knife.y }, knife.unit, `${attack.variant}: Soul Knife left from ${knife.x},${knife.y}, Freud at ${knife.unit.x},${knife.unit.y}`)
    }
    evidence.throws = [await captureThrow("attacking1", false), await captureThrow("attacking2", false), await captureThrow("attacking1", true)]
    evidence.fight = await checkMixedFight()
    const { fight } = evidence
    assert.equal(fight.state, "fighting")
    for (const variant of ["attacking1", "attacking2"]) {
        assert(fight.attacks.some((attack) => attack.variant === variant && attack.status === "completed"), `no completed ${variant} in the fight`)
    }
    for (const attack of fight.attacks) {
        if (attack.status === "completed") {
            assert.deepEqual(attack.impacts, [attack.configuredImpact], `${attack.key}: impacts ${attack.impacts}`)
            assert(Math.abs(attack.durationMs - attack.expectedMs) <= 2 * (1000 / 60) + 1, `${attack.key} lasted ${attack.durationMs} ms, expected ${attack.expectedMs}`)
        } else if (attack.status === "interrupted") {
            assert(attack.impacts.length <= 1, `${attack.key}: impacts ${attack.impacts}`)
            if (attack.impacts.length === 0) assert(attack.legitimate, `${attack.key} interrupted before its impact by ${attack.by} with the target alive`)
        }
    }
    fight.summary = Object.fromEntries(["attacking1", "attacking2"].map((variant) => {
        const of = fight.attacks.filter((attack) => attack.variant === variant)
        return [variant, { completed: of.filter((attack) => attack.status === "completed").length, interrupted: of.filter((attack) => attack.status === "interrupted").length }]
    }))
    const landed = fight.attacks.reduce((sum, attack) => sum + attack.impacts.length, 0)
    assert(fight.knives >= landed, `${fight.knives} Soul Knives for ${landed} impacts`)
    // Every knife thrown during the counted attacks hit an enemy and took health from it, unless that hit
    // split a Slime (which resets its health) or its target was already gone (a split or dead Slime).
    const thrown = fight.flights
    const fair = (flight) => (flight.landed ? flight.lost > 0 || flight.targetSplit : flight.targetGone)
    assert(thrown.length > 0 && thrown.every(fair), `Soul Knives that did not land or deal damage: ${JSON.stringify(thrown.filter((flight) => !fair(flight)))}`)
    assert(thrown.filter((flight) => flight.landed && flight.lost > 0).length >= thrown.length / 2, `too few Soul Knives dealt damage: ${JSON.stringify(thrown)}`)
    assert.equal(fight.bodyRelative.length, 1, `body moved relative to the sprite: ${JSON.stringify(fight.bodyRelative)}`)
    assert.deepEqual(fight.bodySizes, ["64x64"])
    // A separate prepared run for the reversal so combat rewards do not enter the comparison.
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    await prepareBattle()
    evidence.portrait = { atlas: await captureHistory("atlas") }
    const snapshot = () => page.evaluate(() => {
        const game = window.gri68Game
        const scene = game.scene.getScene("Game")
        return {
            team: scene.playerTeam.getChildren().map((unit) => unit.getDto()).sort((a, b) => a.id.localeCompare(b.id)),
            floor: scene.floor, gold: scene.playerGold, lives: scene.playerLives,
            bench: localStorage.getItem("bench"), store: localStorage.getItem("store"),
            legacyAttackTexture: game.textures.exists("freud_attacking"),
        }
    })
    const before = await snapshot()
    console.log("Switching from atlas to legacy")
    await switchToLegacy()
    const after = await snapshot()
    assert.deepEqual(after.team, before.team)
    assert.equal(after.floor, before.floor)
    for (const key of ["gold", "lives", "bench", "store"]) assert.equal(after[key], before[key])
    assert.equal(before.legacyAttackTexture, false)
    assert.equal(after.legacyAttackTexture, true)
    evidence.reversal = { sameTeam: true, sameFloor: true, sameGold: true, sameLives: true, sameBench: true, sameStore: true, legacyAttackTexture: true }
    await shot("reversal-legacy")
    evidence.portrait.legacy = await captureHistory("legacy")
    assert.deepEqual(evidence.problems, [])
} catch (error) {
    evidence.problems.push(error.stack ?? String(error))
    await shot("failure").catch(() => undefined)
    console.error(error)
} finally {
    writeFileSync(join(out, "freud-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
