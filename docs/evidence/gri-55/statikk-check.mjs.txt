// GRI-55 evidence: Statikk on his rig atlas. Adapted from GRI-68 (Freud, left untouched: it documents
// GRI-68). Uses the actual Vite manifest, Phaser loaders and debug menu. Statikk's legacy class plays two
// rows of the 128x128 `statikk_attacking.png` (`STATIKK_ATTACK_SHEET.rows`): the preview must show each row
// on the legacy side of its rig attack, with that row's frame count and impact frame. Guinsoo's Rage: every
// third landed attack launches a LightningBolt from Statikk's position.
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
    Object.defineProperty(window, "gri55Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // The comparison is larger than the viewport. Copy the rendered canvas immediately after
    // Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(() => new Promise((resolve) => {
        const game = window.gri55Game
        game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
    }))
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) => page.waitForFunction((scale) => {
    const scene = window.gri55Game?.scene.getScenes(true)[0]
    return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
}, zoom)
const previewSprites = () => page.evaluate(() => window.gri55Game.scene.getScenes(true)[0].children.list
    .filter((object) => object.anims?.currentAnim).map((sprite) => ({
        texture: sprite.texture.key, animation: sprite.anims.currentAnim.key, index: sprite.anims.currentFrame.index,
        frames: sprite.anims.currentAnim.frames.map(({ textureFrame }) => textureFrame),
        paused: sprite.anims.isPaused, present: sprite.anims.currentAnim.frames.every(({ textureFrame }) => sprite.texture.has(textureFrame)),
    })))
const button = (name) => page.getByRole("button", { name, exact: true })

/** Statikk's legacy attack contract, read from the module the game, the preview and the exporter share. */
async function attackSheet() {
    return page.evaluate(async () => {
        const { STATIKK_ATTACK_SHEET } = await import("/src/game/creature/visual/LegacyAttackSheets.ts")
        return JSON.parse(JSON.stringify(STATIKK_ATTACK_SHEET))
    })
}

/**
 * The canvas covers only the visible region (at most PREVIEW_MAX_CANVAS_SIZE per side, the smallest
 * MAX_VIEWPORT_DIMS of common devices); scrolling to the far corner must move the camera with it.
 */
async function checkScrolledViewport(name) {
    const result = await page.evaluate(async () => {
        const scroller = document.querySelector('[data-testid="preview-compare-scroll"]')
        const game = window.gri55Game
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
    // Large enough to show the whole Statikk grid at 2x on one canvas for the captures.
    await page.setViewportSize({ width: 4000, height: 2900 })
    await page.goto(new URL("preview/creature-statikk", base).href, { waitUntil: "domcontentloaded" })
    const sheet = await attackSheet()
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present))
    await canvasShot("preview-statikk-1x")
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
    await canvasShot("preview-statikk-impact-2x")
    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    assert.equal(pilots.length % 20, 0)
    assert(pilots.length >= 120, `${pilots.length} pilot sprites`)
    assert.equal(pilots.filter(({ texture }) => texture.endsWith("-statikk")).length, 20)
    await canvasShot("preview-pilotos-impact")
    // The pilot grid is wider than the canvas: the capture above stops before Statikk's column. Scroll the
    // grid so his up column is in view and capture his impact cells (attacking1 and attacking2 seen from behind).
    const statikkColumn = await page.evaluate(async () => {
        const scroller = document.querySelector('[data-testid="preview-compare-scroll"]')
        const scene = window.gri55Game.scene.getScenes(true)[0]
        const sprites = scene.children.list.filter((object) => object.anims?.currentAnim && object.texture.key.endsWith("-statikk"))
        const left = Math.min(...sprites.map(({ x }) => x))
        scroller.scrollTo(Math.max(0, left - 400), 0)
        for (let frame = 0; frame < 6; frame++) await new Promise((resolve) => requestAnimationFrame(resolve))
        const camera = scene.cameras.main
        const view = { x: camera.scrollX, right: camera.scrollX + camera.width, y: camera.scrollY, bottom: camera.scrollY + camera.height }
        // Each direction is a block of the grid laid side by side: the first block (up) holds his leftmost column.
        const column = sprites.filter(({ x }) => x - left < 100)
        const attacks = column.filter((sprite) => /-attacking[12]-/.test(sprite.anims.currentAnim.key))
        return {
            scroll: scroller.scrollLeft,
            view,
            column: column.map((sprite) => sprite.anims.currentAnim.key),
            inView: column.every(({ x }) => x >= view.x && x <= view.right),
            attacks: attacks.length,
            atImpact: attacks.every((sprite) => sprite.anims.isPaused && sprite.anims.currentFrame.index === 3),
        }
    })
    assert(statikkColumn.inView, `Statikk's pilot column is not in view: ${JSON.stringify(statikkColumn)}`)
    assert.equal(statikkColumn.column.length, 5, JSON.stringify(statikkColumn.column))
    assert(statikkColumn.column.every((key) => key.endsWith("-up")), JSON.stringify(statikkColumn.column))
    assert.equal(statikkColumn.attacks, 2)
    assert(statikkColumn.atImpact, "Statikk's pilot attacks are not paused on the impact frame")
    await canvasShot("preview-pilotos-impact-statikk")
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
    await page.waitForFunction(() => window.gri55Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri55Game
        // Rows in the format of docs/evidence/gri-36/load-times.json sources (`<file>#load`): one per
        // visual, with the bytes the dev server served for its files, hashed like the committed ones.
        const results = []
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            const urls = new Set()
            let pages
            for (let sample = 0; sample < 5; sample++) {
                const prefix = `gri55-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap = (method) => (key, ...args) => {
                    if (method !== "json") textures.add(`${prefix}:${key}`)
                    for (const value of args) if (typeof value === "string" && value.includes("spritesheets/")) urls.add(value.split("?")[0])
                    scene.load[method](`${prefix}:${key}`, ...args.map((value) => typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value))
                }
                const visual = migratedCreatureVisual("statikk", new Set(mode === "legacy" ? ["statikk"] : []))
                visual.preload({ load: { atlas: wrap("atlas"), json: wrap("json"), spritesheet: wrap("spritesheet") } })
                await new Promise((resolve, reject) => {
                    const start = performance.now()
                    scene.load.once("complete", () => {
                        // Any failure inside the listener rejects the probe, so the run never hangs and still writes its report.
                        try {
                            samples.push(Math.round(performance.now() - start))
                            pages = [...textures].map((key) => {
                                if (!game.textures.exists(key)) throw new Error(`Missing probe texture ${key}`)
                                const { width, height } = game.textures.get(key).source[0]
                                return { key: key.split(":")[1], width, height }
                            })
                            if (mode === "atlas") {
                                const data = scene.cache.json.get(`${prefix}:statikk-atlas-data`)
                                if (!data || typeof data.animations !== "object" || data.animations === null) throw new Error(`Missing probe atlas metadata ${prefix}:statikk-atlas-data`)
                                if (Object.keys(data.animations).length !== 20) throw new Error("Unexpected atlas metadata")
                            }
                            resolve()
                        } catch (error) {
                            reject(error)
                        }
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:statikk-atlas-data`)
                game.scene.remove(prefix)
            }
            const files = {}
            for (const url of [...urls].sort()) {
                const bytes = await (await fetch(`/assets/${url}`, { cache: "no-store" })).arrayBuffer()
                const digest = await crypto.subtle.digest("SHA-256", bytes)
                files[url] = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
            }
            results.push({ creature: "statikk", visual: mode, samples, medianMs: [...samples].sort((a, b) => a - b)[2], pages, files })
        }
        return results
    })
}

/**
 * `solo`: Statikk alone against a single Skeleton straight ahead, so the only enemy on the lightning's
 * path is the one he aims at (the aimed-hit check of Guinsoo's Rage). `flank`: the same Skeleton ahead,
 * plus a Zombie off to his side, out of the path from Statikk to the Skeleton.
 */
async function prepareBattle({ solo = false, flank = false } = {}) {
    return page.evaluate(async ({ solo, flank }) => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri55Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri55-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.3 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const statikk = add("statikk", 0)
        if (solo || flank) {
            const unit = MonsterRegistry.create("skeleton", scene)
            enemies.add(unit)
            unit.body.reset(statikk.x, statikk.y - height * 0.15)
            if (flank) {
                // Beside Statikk, farther than the Skeleton and never between them.
                const side = MonsterRegistry.create("zombie", scene)
                enemies.add(side)
                side.body.reset(statikk.x + width * 0.3, statikk.y)
            }
            window.gri55Statikk = statikk
            return { roster: players.getChildren().map((unit) => unit.name), enemies: enemies.getChildren().map((unit) => unit.name) }
        }
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "statikk" || key === "statikk_attacking").length
        const animationCount = () => game.anims.anims.keys().filter((key) => key.startsWith("statikk-")).length
        const resources = [textureCount(), animationCount()]
        add("statikk", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Statikk added resources")
        // Already migrated (Arthas, Iago) and still legacy characters in the same fight: Grok on his LPC
        // sheet and Nala on her SVG sheet (neither is in RIG_ATLAS_MIGRATIONS).
        add("arthas", 2)
        add("iago", 3)
        add("grok", 4)
        add("nala", 5)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
        }
        window.gri55Statikk = statikk
        const { CreatureVisualRegistry } = await import("/src/game/creature/visual/CreatureVisualRegistry.ts")
        // The visual each fighter plays, read from the registry and from the texture the sprite shows.
        const visuals = Object.fromEntries(players.getChildren().map((unit) => [unit.name, {
            definition: CreatureVisualRegistry.get(unit.name)?.constructor.name ?? null,
            texture: unit.texture.key,
            atlasFrames: unit.texture.frameTotal,
            textureType: game.textures.get(unit.texture.key).source[0]?.image?.constructor.name ?? null,
        }]))
        return { resources, frame: statikk.frame.name, roster: players.getChildren().map((unit) => unit.name), enemies: enemies.getChildren().map((unit) => unit.name), visuals }
    }, { solo, flank })
}

/**
 * Three attacks (attacking1, attacking2, attacking1) through the game's attack path, stepped at 60 FPS:
 * one impact on the configured frame of each, the chain lightning leaving Statikk's position on the third
 * impact only, and the same origin, size, depth and Arcade body on every step of the swing (the
 * overflowing trim never moves the creature).
 */
async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri55Statikk
        const scene = unit.scene
        const target = scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        unit.attacksCount = 0
        const game = window.gri55Game
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const variant of ["attacking1", "attacking2", "attacking1"]) {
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
 * and the AI chooses targets and attacks (Statikk's mana stays locked: no cast). Records every Statikk
 * attack (animation key, impact frames, duration from animation start to end), the chain lightnings he
 * launches, and the Arcade body position relative to the sprite on every step, attacks included.
 */
/** `lightnings`: run until that many lightnings landed a hit, instead of three completed attacks of each variant. */
async function checkMixedFight({ lightnings = 0, capture = "battle-statikk", aimAt = null } = {}) {
    const result = await page.evaluate(({ lightnings, aimAt }) => {
        const game = window.gri55Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri55Statikk
        const tick = 1000 / 60
        const attacks = []
        let current
        let elapsed = 0
        let knives = 0
        // Every chain lightning launched (Guinsoo's Rage): where it left and on which frame.
        const flights = []
        const bodyRelative = new Set()
        const bodySizes = new Set()
        const land = unit.landAttack
        // `aimAt`: Statikk's target choice is pinned to that enemy (only the aim is controlled; the
        // projectile, its collisions and the damage still run on the game's real path).
        const closest = unit.getClosestEnemy
        if (aimAt) unit.getClosestEnemy = function () {
            const pinned = scene.enemyTeam.getChildren().find((enemy) => enemy.name === aimAt && enemy.active)
            return pinned ?? closest.call(this)
        }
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
                for (const bolt of added.filter((object) => object.owner === unit && object.constructor.name === "LightningBolt")) {
                    knives += 1
                    const flight = { target: unit.target?.name ?? null, impact: this.anims.currentFrame?.index, from: { x: Math.round(bolt.x), y: Math.round(bolt.y) }, unit: { x: Math.round(unit.x), y: Math.round(unit.y) }, hits: [] }
                    flights.push(flight)
                    // The bolt flies on its real path; every link it lands is attributed to this flight.
                    const onHit = bolt.onHit
                    bolt.onHit = function (...hitArgs) {
                        const previous = currentFlight
                        currentFlight = flight
                        try { return onHit.apply(this, hitArgs) } finally { currentFlight = previous }
                    }
                }
            }
        }
        // Guinsoo's Rage hits: the damage each enemy takes from Statikk's ability, the health it lost and
        // the hit effect drawn on it, recorded inside the real damage path.
        let currentFlight
        const restoreDamage = []
        const hitFx = scene.onHitFx
        let fxOn
        scene.onHitFx = function (type, x, y, owner) {
            if (fxOn && owner === fxOn.target) fxOn.fx = { type, x: Math.round(x), y: Math.round(y), atTarget: Math.round(x) === Math.round(owner.x) && Math.round(y) === Math.round(owner.y) }
            return hitFx.apply(this, arguments)
        }
        for (const enemy of scene.enemyTeam.getChildren()) {
            const takeDamage = enemy.takeDamage
            enemy.takeDamage = function (...args) {
                if (args[1] !== unit || args[5] !== unit.abilityName || !currentFlight) return takeDamage.apply(this, args)
                const record = { target: this, before: this.health }
                fxOn = record
                try {
                    const dealt = takeDamage.apply(this, args)
                    currentFlight.hits.push({ target: this.name, source: args[5], dealt: Math.round(dealt), lost: Math.round(record.before - this.health), fx: record.fx ?? null })
                    return dealt
                } finally { fxOn = undefined }
            }
            restoreDamage.push(() => { enemy.takeDamage = takeDamage })
        }
        game.loop.sleep()
        let time = scene.time.now
        try {
            scene.requestStartRound()
            const completed = (variant) => attacks.filter((attack) => attack.status === "completed" && attack.variant === variant).length
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            const done = () => (lightnings ? flights.filter((flight) => flight.hits.length > 0).length >= lightnings : completed("attacking1") >= 3 && completed("attacking2") >= 3)
            for (let step = 0; step < 60 * 60 && !done() && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
                if (!unit.active || !unit.body) break
                const scale = unit.scaleX
                // Rounded to hundredths, with a float residue near zero (-0.00) read as 0.00.
                const relative = (value) => (Math.abs(value) < 0.005 ? 0 : value).toFixed(2)
                bodyRelative.add(`${relative(unit.body.x - (unit.x - unit.displayOriginX * scale))},${relative(unit.body.y - (unit.y - unit.displayOriginY * scale))},${unit.originX},${unit.originY}`)
                bodySizes.add(`${unit.body.sourceWidth}x${unit.body.sourceHeight}`)
            }
            const counted = flights.length
            // Let the lightnings still in flight reach their target (no new attack is counted after this point).
            for (let step = 0; step < 120 && flights.slice(0, counted).some((flight) => flight.hits.length === 0) && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
            }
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
            unit.getClosestEnemy = closest
            scene.onHitFx = hitFx
            for (const restore of restoreDamage) restore()
            game.loop.wake()
        }
    }, { lightnings, aimAt })
    await shot(capture)
    return result
}

async function captureThrow(action, glow) {
    const state = await page.evaluate(({ action, activeGlow }) => {
        const unit = window.gri55Statikk
        const restore = unit.update
        unit.update = () => undefined
        if (activeGlow) unit.addGlow(0xff66ff, 1)
        unit.play(`statikk-${action}-left`)
        const impact = unit.getAttackAnimationImpactFrame(action)
        unit.anims.pause(unit.anims.currentAnim.frames[impact - 1])
        window.gri55RestoreSwing = () => {
            unit.update = restore
            unit.removeAuraGlow()
            unit.idle()
        }
        return { action, frame: unit.frame.name, glow: Boolean(unit.auraGlow), pipeline: unit.pipeline.name }
    }, { action, activeGlow: glow })
    try { await shot(`swing-${action}${glow ? "-glow" : ""}`) }
    finally { await page.evaluate(() => window.gri55RestoreSwing()) }
    return state
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/statikk${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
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
    await page.getByLabel("statikk (LPC)").click()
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
        finishedAt: Date.now(), floor: 12, comp: [{ name: "statikk", id: "gri55-record", level: 1, items: [] }], traits: [],
    }])))
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    evidence.load = await probeLoad()
    const loadRow = (visual) => evidence.load.find((row) => row.visual === visual)
    assert.equal(loadRow("atlas").pages.length, 1)
    assert.deepEqual(Object.keys(loadRow("atlas").files), ["spritesheets/characters/statikk-rig.json", "spritesheets/characters/statikk-rig.png"])
    // The legacy visual loads the LPC page and the 128x128 attack sheet.
    assert.equal(loadRow("legacy").pages.length, 2)
    assert.deepEqual(Object.keys(loadRow("legacy").files), ["spritesheets/characters/statikk.png", "spritesheets/characters/statikk_attacking.png"])
    evidence.battle = await prepareBattle()
    assert.deepEqual(evidence.battle.resources, [1, 20])
    // Statikk on his atlas next to characters still on legacy sheets: Grok (LPC PNG) and Nala (SVG).
    const { visuals } = evidence.battle
    assert.equal(visuals.statikk.definition, "JsonAtlasCreatureVisualDefinition")
    assert.equal(visuals.arthas.definition, "JsonAtlasCreatureVisualDefinition")
    assert.equal(visuals.grok.definition, "SpritesheetCreatureVisualDefinition")
    assert.equal(visuals.nala.definition, "SvgSpritesheetCreatureVisualDefinition")
    evidence.attacks = await checkAttacks()
    for (const [index, attack] of evidence.attacks.results.entries()) {
        assert.deepEqual(attack.hits, [attack.expected])
        // The golden slash arcs pass the 64x64 frame but never the 64 px draw margins.
        assert(attack.widestTrim > 64 && attack.widestTrim <= 64 + 2 * 64, `${attack.variant}: widest trim ${attack.widestTrim}`)
        // Guinsoo's Rage: the lightning leaves on the third attack only, from Statikk, at the impact.
        assert.equal(attack.knives.length, index === 2 ? 1 : 0, `attack ${index + 1} (${attack.variant}): ${attack.knives.length} lightning bolts`)
        if (index !== 2) continue
        const [knife] = attack.knives
        assert.equal(knife.type, "LightningBolt")
        assert(knife.owner, "lightning bolt owner")
        assert.deepEqual({ x: knife.x, y: knife.y }, knife.unit, `${attack.variant}: lightning left from ${knife.x},${knife.y}, Statikk at ${knife.unit.x},${knife.unit.y}`)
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
    // Guinsoo's Rage in the round: a lightning for (at most) every third landed attack, never more.
    assert(fight.knives >= 1 && fight.knives <= Math.floor(landed / 3), `${fight.knives} lightning bolts for ${landed} impacts`)
    // Each lightning flew its real path and hit: its first link struck an enemy, took
    // health under the ability's name and drew the hit effect on that enemy. The chain links that follow
    // are recorded as they happened (their damage halves at each link; balance is out of scope here).
    for (const [index, flight] of fight.flights.entries()) {
        assert.deepEqual(flight.from, flight.unit, `lightning ${index + 1} left from ${JSON.stringify(flight.from)}, Statikk at ${JSON.stringify(flight.unit)}`)
        assert(flight.hits.length >= 1, `lightning ${index + 1} hit nothing: ${JSON.stringify(flight)}`)
        const [hit] = flight.hits
        // A projectile strikes the first enemy on its path: usually the aimed target, sometimes one in between.
        assert(evidence.battle.enemies.includes(hit.target), `lightning ${index + 1} first hit ${hit.target}`)
        flight.firstHitAimed = hit.target === flight.target
        assert.equal(hit.source, "Guinsoo's Rage")
        assert(hit.dealt > 0 && hit.lost > 0, `lightning ${index + 1} on ${hit.target}: dealt ${hit.dealt}, lost ${hit.lost}`)
        assert(hit.fx?.atTarget, `lightning ${index + 1} on ${hit.target}: hit effect ${JSON.stringify(hit.fx)}`)
    }
    assert.equal(fight.bodyRelative.length, 1, `body moved relative to the sprite: ${JSON.stringify(fight.bodyRelative)}`)
    assert.deepEqual(fight.bodySizes, ["64x64"])
    // Guinsoo's Rage against a single enemy straight ahead: with nothing else on the path, every lightning
    // must fly its real path and strike the very target Statikk aimed at, taking its health under the
    // ability's name with the hit effect on it.
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    evidence.soloBattle = await prepareBattle({ solo: true })
    assert.deepEqual(evidence.soloBattle.enemies, ["skeleton"])
    evidence.solo = await checkMixedFight({ lightnings: 2, capture: "battle-statikk-solo" })
    const { solo } = evidence
    const soloLanded = solo.flights.filter((flight) => flight.hits.length > 0)
    assert(soloLanded.length >= 2, `solo: ${soloLanded.length} lightnings hit: ${JSON.stringify(solo.flights)}`)
    for (const [index, flight] of solo.flights.entries()) {
        assert.equal(flight.target, "skeleton", `solo lightning ${index + 1} aimed at ${flight.target}`)
        assert.deepEqual(flight.from, flight.unit, `solo lightning ${index + 1} left from ${JSON.stringify(flight.from)}, Statikk at ${JSON.stringify(flight.unit)}`)
        assert(flight.hits.length >= 1, `solo lightning ${index + 1} missed its target: ${JSON.stringify(flight)}`)
        const [hit] = flight.hits
        assert.equal(hit.target, flight.target, `solo lightning ${index + 1} first hit ${hit.target}, aimed at ${flight.target}`)
        assert.equal(hit.source, "Guinsoo's Rage")
        assert(hit.dealt > 0 && hit.lost > 0, `solo lightning ${index + 1}: dealt ${hit.dealt}, lost ${hit.lost}`)
        assert(hit.fx?.atTarget, `solo lightning ${index + 1}: hit effect ${JSON.stringify(hit.fx)}`)
    }
    // Guinsoo's Rage with a second enemy off the path: the Skeleton ahead is the aimed target and a Zombie
    // stands to Statikk's side. The lightning flies on the real physics; every lightning aimed at the
    // Skeleton must strike the Skeleton first (health lost under the ability's name, hit effect on it),
    // never divert to the Zombie only because another enemy is on the field.
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    evidence.flankBattle = await prepareBattle({ flank: true })
    assert.deepEqual([...evidence.flankBattle.enemies].sort(), ["skeleton", "zombie"])
    evidence.flank = await checkMixedFight({ lightnings: 2, capture: "battle-statikk-flank", aimAt: "skeleton" })
    const flankAimed = evidence.flank.flights.filter((flight) => flight.target === "skeleton")
    assert(flankAimed.length >= 2, `flank: ${flankAimed.length} lightnings aimed at the Skeleton: ${JSON.stringify(evidence.flank.flights)}`)
    for (const [index, flight] of evidence.flank.flights.entries()) {
        assert.equal(flight.target, "skeleton", `flank lightning ${index + 1} aimed at ${flight.target}`)
        assert.deepEqual(flight.from, flight.unit, `flank lightning ${index + 1} left from ${JSON.stringify(flight.from)}, Statikk at ${JSON.stringify(flight.unit)}`)
        assert(flight.hits.length >= 1, `flank lightning ${index + 1} hit nothing: ${JSON.stringify(flight)}`)
        const [hit] = flight.hits
        assert.equal(hit.target, "skeleton", `flank lightning ${index + 1} first hit ${hit.target}, aimed at the Skeleton`)
        assert.equal(hit.source, "Guinsoo's Rage")
        assert(hit.dealt > 0 && hit.lost > 0, `flank lightning ${index + 1}: dealt ${hit.dealt}, lost ${hit.lost}`)
        assert(hit.fx?.atTarget, `flank lightning ${index + 1}: hit effect ${JSON.stringify(hit.fx)}`)
    }
    // A separate prepared run for the reversal so combat rewards do not enter the comparison.
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    await prepareBattle()
    evidence.portrait = { atlas: await captureHistory("atlas") }
    const snapshot = () => page.evaluate(() => {
        const game = window.gri55Game
        const scene = game.scene.getScene("Game")
        return {
            team: scene.playerTeam.getChildren().map((unit) => unit.getDto()).sort((a, b) => a.id.localeCompare(b.id)),
            floor: scene.floor, gold: scene.playerGold, lives: scene.playerLives,
            bench: localStorage.getItem("bench"), store: localStorage.getItem("store"),
            legacyAttackTexture: game.textures.exists("statikk_attacking"),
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
    writeFileSync(join(out, "statikk-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
