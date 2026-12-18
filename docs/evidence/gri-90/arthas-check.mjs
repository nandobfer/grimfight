// GRI-90 (Frostmourne): adapted from the GRI-57 check (itself from GRI-36 and GRI-87). Uses the actual Vite manifest, Phaser loaders and debug menu.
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
    Object.defineProperty(window, "gri90Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // The comparison is larger than the viewport. Copy the rendered canvas immediately after
    // Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(() => new Promise((resolve) => {
        const game = window.gri90Game
        game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
    }))
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) => page.waitForFunction((scale) => {
    const scene = window.gri90Game?.scene.getScenes(true)[0]
    return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
}, zoom)
const previewSprites = () => page.evaluate(() => window.gri90Game.scene.getScenes(true)[0].children.list
    .filter((object) => object.anims?.currentAnim).map((sprite) => ({
        texture: sprite.texture.key, animation: sprite.anims.currentAnim.key, index: sprite.anims.currentFrame.index,
        paused: sprite.anims.isPaused, present: sprite.anims.currentAnim.frames.every(({ textureFrame }) => sprite.texture.has(textureFrame)),
    })))
const button = (name) => page.getByRole("button", { name, exact: true })

/**
 * The canvas covers only the visible region (at most PREVIEW_MAX_CANVAS_SIZE per side, the smallest
 * MAX_VIEWPORT_DIMS of common devices); scrolling to the far corner must move the camera with it.
 */
async function checkScrolledViewport(name) {
    const result = await page.evaluate(async () => {
        const scroller = document.querySelector('[data-testid="preview-compare-scroll"]')
        const game = window.gri90Game
        const gl = game.renderer.gl
        scroller.scrollTo(scroller.scrollWidth, scroller.scrollHeight)
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const camera = game.scene.getScenes(true)[0].cameras.main
        const view = camera.worldView
        // The catalog grew since GRI-57: Arthas is no longer the last column, so check the last column itself.
        const sprites = game.scene.getScenes(true)[0].children.list.filter((object) => object.anims?.currentAnim)
        const lastX = Math.max(...sprites.map(({ x }) => x))
        const arthas = sprites.filter(({ x }) => x === lastX)
        // Where the page actually shows the canvas: it must cover the scroll area's visible box.
        const box = scroller.getBoundingClientRect()
        const shown = game.canvas.getBoundingClientRect()
        const area = { left: box.left + scroller.clientLeft, top: box.top + scroller.clientTop, width: scroller.clientWidth, height: scroller.clientHeight }
        return {
            canvasOnPage: { left: shown.left - area.left, top: shown.top - area.top, width: shown.width, height: shown.height },
            visibleArea: { width: area.width, height: area.height },
            grid: { width: scroller.scrollWidth, height: scroller.scrollHeight },
            canvas: { width: game.canvas.width, height: game.canvas.height },
            scroller: { width: scroller.getBoundingClientRect().width, clientWidth: scroller.clientWidth, clientHeight: scroller.clientHeight },
            window: { width: window.innerWidth, height: window.innerHeight },
            deviceMaxViewport: gl ? [...gl.getParameter(gl.MAX_VIEWPORT_DIMS)] : null,
            scroll: { x: scroller.scrollLeft, y: scroller.scrollTop },
            camera: { x: camera.scrollX, y: camera.scrollY },
            arthasInView: arthas.some(({ x, y }) => view.contains(x, y)),
        }
    })
    assert(result.grid.width > 4096, `grid ${result.grid.width} px wide`)
    assert(result.canvas.width <= 4096 && result.canvas.height <= 4096, `canvas ${result.canvas.width}x${result.canvas.height}`)
    assert.deepEqual(result.camera, result.scroll)
    // The far edge of the grid is reachable: the camera's right and bottom edges meet the grid's.
    assert(result.camera.x + result.canvas.width >= result.grid.width - 1, `right edge: camera ${result.camera.x} + ${result.canvas.width} < ${result.grid.width}`)
    assert(result.camera.y + result.canvas.height >= result.grid.height - 1, `bottom edge: camera ${result.camera.y} + ${result.canvas.height} < ${result.grid.height}`)
    assert(result.arthasInView, "the last column is not drawn after scrolling to the corner")
    const { canvasOnPage, visibleArea } = result
    assert(Math.abs(canvasOnPage.left) <= 1 && Math.abs(canvasOnPage.top) <= 1, `canvas is ${canvasOnPage.left},${canvasOnPage.top} px away from the visible scroll area`)
    assert(canvasOnPage.width >= visibleArea.width - 1 && canvasOnPage.height >= visibleArea.height - 1, `canvas ${canvasOnPage.width}x${canvasOnPage.height} does not cover ${visibleArea.width}x${visibleArea.height}`)
    // Capture what the page shows (the rendered scroll area), not the canvas buffer.
    await page.locator('[data-testid="preview-compare-scroll"]').screenshot({ path: join(out, `${name}.png`) })
    return result
}

async function checkPreview() {
    // Large enough to show the whole Arthas grid at 2x on one canvas for the captures.
    await page.setViewportSize({ width: 4000, height: 2900 })
    await page.goto(new URL("preview/creature-arthas", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present))
    await canvasShot("preview-arthas-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2))
    await button("2x").click()
    await waitPreview(2)
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const atlas = frames.filter(({ texture }) => texture.includes("atlas"))
    assert.equal(legacy.length, 16)
    assert.equal(atlas.length, 20)
    assert.equal(legacy.filter(({ animation, texture, index }) => /attacking[12]/.test(animation) && texture.endsWith("-attack") && index === 4).length, 8)
    assert.equal(atlas.filter(({ animation, index }) => /attacking[12]/.test(animation) && index === 7).length, 8)
    await canvasShot("preview-arthas-impact-2x")
    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    // Every migrated atlas (the catalog grew since GRI-57): 20 animations each.
    assert(pilots.length > 20 && pilots.length % 20 === 0, `${pilots.length} pilot cells`)
    assert.equal(pilots.filter(({ texture }) => texture.endsWith("-arthas")).length, 20)
    await canvasShot("preview-pilotos-impact")
    // A window wider than the canvas limit: the scroll area must stay within the canvas so the
    // last columns of the grid remain reachable.
    await page.setViewportSize({ width: 5200, height: 1800 })
    const viewports = {}
    for (const zoom of [2, 4]) {
        await button(`${zoom}x`).click()
        await waitPreview(zoom)
        viewports[`${zoom}x`] = await checkScrolledViewport(`preview-pilotos-${zoom}x-scrolled`)
        assert(viewports[`${zoom}x`].window.width > 4096, "window must be wider than the canvas limit")
    }
    await page.setViewportSize({ width: 1760, height: 1080 })
    return { legacy: legacy.length, atlas: atlas.length, pilots: pilots.length, impact: { legacy: 4, atlas: 7 }, viewports }
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri90Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri90Game
        const modes = ["atlas", "legacy"]
        const results = {}
        for (const mode of modes) {
            const samples = []
            let pages
            for (let sample = 0; sample < 5; sample++) {
                const prefix = `gri90-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap = (method) => (key, ...urls) => {
                    if (method !== "json") textures.add(`${prefix}:${key}`)
                    scene.load[method](`${prefix}:${key}`, ...urls.map((value) => typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value))
                }
                const visual = migratedCreatureVisual("arthas", new Set(mode === "legacy" ? ["arthas"] : []))
                visual.preload({ load: { atlas: wrap("atlas"), json: wrap("json"), spritesheet: wrap("spritesheet") } })
                await new Promise((resolve, reject) => {
                    const start = performance.now()
                    scene.load.once("complete", () => {
                        samples.push(Math.round(performance.now() - start))
                        pages = [...textures].map((key) => {
                            if (!game.textures.exists(key)) throw new Error(`Missing probe texture ${key}`)
                            const { width, height } = game.textures.get(key).source[0]
                            return { width, height }
                        })
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:arthas-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:arthas-atlas-data`)
                game.scene.remove(prefix)
            }
            results[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[2], pages }
        }
        return results
    })
}

async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri90Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri90-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const arthas = add("arthas", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "arthas" || key === "arthas_attacking").length
        const animationCount = () => game.anims.anims.keys().filter((key) => key.startsWith("arthas-")).length
        const resources = [textureCount(), animationCount()]
        add("arthas", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Arthas added resources")
        add("iago", 2)
        add("fandral", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
        }
        window.gri90Arthas = arthas
        return { resources, frame: arthas.frame.name }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri90Arthas
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri90Game
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const variant of ["attacking1", "attacking2"]) {
                const hits = []
                unit.getAttackingAnimation = () => variant
                unit.landAttack = () => hits.push(unit.anims.currentFrame.index)
                unit.startAttack()
                let extent = 0
                for (let tick = 0; tick < 600 && unit.attacking; tick++) {
                    time += 1000 / 60
                    game.headlessStep(time, 1000 / 60)
                    // GRI-90: how far the trimmed frame paints past the 64x64 logical frame, on any side.
                    const trim = unit.frame.data?.spriteSourceSize ?? unit.frame.customData?.spriteSourceSize
                    if (trim) extent = Math.max(extent, -trim.x, -trim.y, trim.x + trim.w - 64, trim.y + trim.h - 64)
                    const { x, y } = unit.body.offset
                    if (x !== before.x || y !== before.y || unit.body.sourceWidth !== before.w || unit.body.sourceHeight !== before.h || unit.width !== 64 || unit.height !== 64 || unit.originX !== 0.5 || unit.originY !== 0.75 || unit.depth !== depth) {
                        throw new Error(`Geometry changed during ${variant}`)
                    }
                }
                results.push({ variant, hits, expected: unit.getAttackAnimationImpactFrame(variant), overflowPx: extent })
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
 * and the AI chooses targets, attacks and casts. Records every Arthas attack (animation key, impact
 * frames, duration from animation start to end), the Frost Strike casts with their effects, and the
 * Arcade body position relative to the sprite on every step, attacks included.
 */
async function checkMixedFight() {
    const result = await page.evaluate(() => {
        const game = window.gri90Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri90Arthas
        const tick = 1000 / 60
        const attacks = []
        let current
        let elapsed = 0
        let casts = 0
        let frostEffects = 0
        const bodyRelative = new Set()
        const bodySizes = new Set()
        const land = unit.landAttack
        const cast = unit.castAbility
        const existing = scene.add.existing
        // Every attack is recorded from its start until it completes or is interrupted (another
        // animation starts, or the animation stops). An interruption is legitimate only when the
        // attack can no longer land: target gone, round over, a cast in progress or a frozen unit.
        const finish = (status, extra = {}) => {
            if (!current) return
            attacks.push({
                ...current,
                status,
                durationMs: Math.round(elapsed - current.start),
                ...(status === "interrupted"
                    ? { legitimate: !current.target?.active || scene.state !== "fighting" || unit.casting || unit.frozen, targetActive: Boolean(current.target?.active), casting: Boolean(unit.casting) }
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
            return land.apply(this, args)
        }
        unit.castAbility = function (...args) {
            casts += 1
            return cast.apply(this, args)
        }
        scene.add.existing = function (object) {
            if (["ice_slash", "ice1"].includes(object.texture?.key)) frostEffects += 1
            return existing.call(this, object)
        }
        game.loop.sleep()
        let time = scene.time.now
        try {
            scene.requestStartRound()
            // Nudge only the resource: the cast itself comes from the normal mana flow of the fight.
            unit.mana = unit.maxMana * 0.9
            const completedVariants = () => new Set(attacks.filter((attack) => attack.status === "completed").map((attack) => attack.variant))
            // Units are kept alive so the fight lasts until both variants and a cast were seen; the
            // AI, targeting, attacks and the mana flow run untouched.
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            for (let step = 0; step < 60 * 60 && (completedVariants().size < 2 || casts < 1) && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
                if (!unit.active || !unit.body) break
                const scale = unit.scaleX
                // Rounded before printing, so a float residue (-0.001) does not read as another offset ("-0.00").
                const offset = (value) => ((Math.round(value * 100) / 100) || 0).toFixed(2)
                bodyRelative.add(`${offset(unit.body.x - (unit.x - unit.displayOriginX * scale))},${offset(unit.body.y - (unit.y - unit.displayOriginY * scale))},${unit.originX},${unit.originY}`)
                bodySizes.add(`${unit.body.sourceWidth}x${unit.body.sourceHeight}`)
            }
            finish("open")
            return {
                state: scene.state,
                elapsedMs: Math.round(elapsed),
                attacks: attacks.map(({ target, ...attack }) => ({ ...attack, target: target?.name })),
                casts,
                frostEffects,
                bodyRelative: [...bodyRelative],
                bodySizes: [...bodySizes],
            }
        } finally {
            unit.off("animationstart", onStart)
            unit.off("animationcomplete", onComplete)
            unit.off("animationstop", onStop)
            unit.landAttack = land
            unit.castAbility = cast
            scene.add.existing = existing
            game.loop.wake()
        }
    })
    await shot("battle-arthas")
    return result
}

async function captureSwing(glow) {
    const state = await page.evaluate((activeGlow) => {
        const unit = window.gri90Arthas
        const restore = unit.update
        unit.update = () => undefined
        if (activeGlow) unit.addGlow(0x66ddff, 1)
        unit.play("arthas-attacking1-left")
        const impact = unit.getAttackAnimationImpactFrame("attacking1")
        unit.anims.pause(unit.anims.currentAnim.frames[impact - 1])
        window.gri90RestoreSwing = () => {
            unit.update = restore
            unit.removeAuraGlow()
            unit.idle()
        }
        return { frame: unit.frame.name, glow: Boolean(unit.auraGlow), pipeline: unit.pipeline.name }
    }, glow)
    try { await shot(glow ? "swing-glow" : "swing") }
    finally { await page.evaluate(() => window.gri90RestoreSwing()) }
    return state
}

/**
 * GRI-90: Frostmourne raised in the casting loop paints past the logical frame (owner decision D2). Plays the
 * casting clip in every direction on the game's fixed clock and checks the geometry stays put while the
 * trimmed frames grow past 64 px; captures the frame where the blade rises highest, facing up.
 */
async function checkCasting() {
    const result = await page.evaluate(() => {
        const unit = window.gri90Arthas
        const game = window.gri90Game
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const restore = unit.update
        unit.update = () => undefined
        const directions = {}
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const direction of ["up", "left", "down", "right"]) {
                unit.play({ key: `arthas-casting-${direction}`, repeat: 0 })
                let top = 0
                let frames = 0
                for (let tick = 0; tick < 240 && unit.anims.isPlaying; tick++) {
                    time += 1000 / 60
                    game.headlessStep(time, 1000 / 60)
                    top = Math.min(top, unit.frame.data?.spriteSourceSize?.y ?? 0, unit.frame.customData?.spriteSourceSize?.y ?? 0)
                    frames = Math.max(frames, unit.anims.currentFrame?.index ?? 0)
                    const { x, y } = unit.body.offset
                    if (x !== before.x || y !== before.y || unit.body.sourceWidth !== before.w || unit.body.sourceHeight !== before.h || unit.width !== 64 || unit.height !== 64 || unit.originX !== 0.5 || unit.originY !== 0.75 || unit.depth !== depth) {
                        throw new Error(`Geometry changed while casting ${direction}`)
                    }
                }
                directions[direction] = { frames, topOffset: top }
            }
        } finally {
            unit.update = restore
            unit.idle()
            game.loop.wake()
        }
        return { directions }
    })
    await page.evaluate(() => {
        const unit = window.gri90Arthas
        unit.update = () => undefined
        unit.play("arthas-casting-up")
        unit.anims.pause(unit.anims.currentAnim.frames[3])
    })
    try { await shot("cast-up") }
    finally {
        await page.evaluate(() => {
            const unit = window.gri90Arthas
            delete unit.update
            unit.idle()
        })
    }
    return result
}

/** GRI-90: the impact frame of both strikes in the four directions, in the game. */
async function captureImpacts() {
    const frames = []
    for (const variant of ["attacking1", "attacking2"]) {
        for (const direction of ["up", "left", "down", "right"]) {
            frames.push(await page.evaluate(([action, facing]) => {
                const unit = window.gri90Arthas
                unit.update = () => undefined
                unit.play(`arthas-${action}-${facing}`)
                unit.anims.pause(unit.anims.currentAnim.frames[unit.getAttackAnimationImpactFrame(action) - 1])
                return { action, facing, frame: unit.frame.name }
            }, [variant, direction]))
            await page.evaluate(() => new Promise((resolve) => window.gri90Game.events.once("postrender", () => resolve(true))))
            const clip = await page.evaluate(() => {
                const unit = window.gri90Arthas
                const camera = unit.scene.cameras.main
                const canvas = window.gri90Game.canvas.getBoundingClientRect()
                const scale = canvas.width / window.gri90Game.scale.width
                return { x: canvas.left + (unit.x - camera.scrollX - 96) * scale, y: canvas.top + (unit.y - camera.scrollY - 112) * scale, width: 192 * scale, height: 192 * scale }
            })
            await page.screenshot({ path: join(out, `impact-${variant}-${direction}.png`), clip })
        }
    }
    await page.evaluate(() => {
        const unit = window.gri90Arthas
        delete unit.update
        unit.idle()
    })
    return frames
}

async function checkFrostStrike() {
    const fx = await page.evaluate(() => {
        const unit = window.gri90Arthas
        const scene = unit.scene
        const game = window.gri90Game
        const enemies = scene.enemyTeam.getChildren()
        unit.target = enemies[0]
        const original = scene.add.existing
        const fx = []
        let elapsed = 0
        scene.add.existing = function (object) {
            const result = original.call(this, object)
            if (["ice_slash", "ice1"].includes(object.texture?.key)) {
                fx.push({ key: object.texture.key, atEnemy: enemies.some(({ x, y }) => x === object.x && y === object.y),
                    atTarget: object.x === unit.target.x && object.y === unit.target.y, elapsed: Math.round(elapsed) })
            }
            return result
        }
        // Advance the game's actual clock in fixed steps, like checkAttacks. Wall-clock frame
        // jumps from software rendering must not be counted as extra delay in the ability.
        game.loop.sleep()
        let time = scene.time.now
        const tick = 1000 / 60
        try {
            unit.castAbility()
            if (fx.length !== 1) throw new Error("Frost Strike must start with one immediate effect")
            while (fx.length === 1 && elapsed < 1000) {
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
            }
            elapsed = 0
            unit.castAbility()
            unit.castAbility()
            return fx
        } finally {
            scene.add.existing = original
            game.loop.wake()
        }
    })
    assert.deepEqual(fx.map(({ key }) => key), ["ice_slash", "ice_slash", "ice_slash", "ice1", "ice1", "ice1"])
    assert(fx.every(({ atEnemy }) => atEnemy))
    assert(fx.slice(0, 3).every(({ atTarget }) => atTarget))
    assert(Math.abs(fx[1].elapsed - 500) <= 34, `Second frost slash appeared after ${fx[1].elapsed} ms`)
    return fx
}

/**
 * GRI-90 (review F2): the Frost Strike hit area. The second cast (the wide strike) is fired at the target with one
 * enemy just inside the edge of the effect's Arcade body and one just outside it; the enemies hold still and the
 * game steps on its fixed clock until the effect ends. Records the hit area (the body), the drawn extent of the
 * rotated ice slash, every enemy's body and which ones took Frost Strike damage, and checks that exactly the enemies
 * whose body overlaps the effect's body were hit. The blade's length plays no part in it.
 */
async function checkFrostStrikeArea() {
    const result = await page.evaluate(() => {
        const unit = window.gri90Arthas
        const scene = unit.scene
        const game = window.gri90Game
        const enemies = scene.enemyTeam.getChildren().filter((enemy) => enemy.active).slice(0, 3)
        if (enemies.length < 3) throw new Error("Frost Strike area check needs three enemies")
        const [target, inside, outside] = enemies
        unit.target = target
        const original = scene.add.existing
        let effect
        scene.add.existing = function (object) {
            if (object.texture?.key === "ice_slash") effect = object
            return original.call(this, object)
        }
        const frozen = enemies.map((enemy) => ({ enemy, update: enemy.update, moves: enemy.body.moves }))
        const hits = new Map()
        const takeDamage = enemies.map((enemy) => enemy.takeDamage)
        enemies.forEach((enemy, index) => {
            enemy.update = () => undefined
            enemy.body.moves = false
            enemy.takeDamage = function (damage, attacker, type, crit, ability, source, ...rest) {
                if (attacker === unit && source === unit.abilityName) hits.set(enemy, (hits.get(enemy) ?? 0) + 1)
                return takeDamage[index].call(this, damage, attacker, type, crit, ability, source, ...rest)
            }
        })
        const bodyRect = (body) => ({ x: Math.round(body.x * 10) / 10, y: Math.round(body.y * 10) / 10, w: body.width, h: body.height })
        const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
        game.loop.sleep()
        let time = scene.time.now
        const tick = 1000 / 60
        try {
            for (const enemy of enemies) enemy.health = enemy.maxHealth
            // Out of the way until the effect's body is known, so the first step cannot reach them.
            for (const enemy of [inside, outside]) enemy.body.reset(enemy.x + 600, enemy.y)
            unit.castsCount = 1
            unit.castAbility()
            if (!effect) throw new Error("Frost Strike spawned no ice slash")
            // One step so the effect's body takes the scaled frame size, then place the enemies around its edge.
            time += tick
            game.headlessStep(time, tick)
            const area = bodyRect(effect.body)
            const enemyBody = bodyRect(inside.body)
            const center = { x: area.x + area.w / 2, y: area.y + area.h / 2 }
            const margin = 4
            // The enemy body's center sits `margin` px inside (or outside) the area's right (left) edge.
            inside.body.reset(inside.x + (area.x + area.w - margin + enemyBody.w / 2) - (enemyBody.x + enemyBody.w / 2), inside.y + center.y - (enemyBody.y + enemyBody.h / 2))
            const outsideBody = bodyRect(outside.body)
            outside.body.reset(outside.x + (area.x - margin - outsideBody.w / 2) - (outsideBody.x + outsideBody.w / 2), outside.y + center.y - (outsideBody.y + outsideBody.h / 2))
            const placed = enemies.map((enemy) => ({ name: enemy.name, body: bodyRect(enemy.body) }))
            const drawn = { width: Math.round(effect.displayWidth), height: Math.round(effect.displayHeight), rotationDeg: Math.round((effect.rotation * 180) / Math.PI), scale: effect.scaleX }
            const halfDiagonal = Math.hypot(drawn.width, drawn.height) / 2
            // Review round 2: where the ice slash is actually visible. Reads the alpha of every frame of the effect's
            // animation from its texture, places the visible pixels (alpha >= VISIBLE_ALPHA) with the effect's origin,
            // scale and rotation, and measures them against the hit area and the enemies' bodies, at the rotation the
            // effect drew (random per cast) and at two controlled rotations.
            const VISIBLE_ALPHA = 32
            const texture = game.textures.get(effect.texture.key)
            const contexts = new Map()
            const framePixels = (frame) => {
                let context = contexts.get(frame.sourceIndex)
                if (!context) {
                    const image = texture.getSourceImage(frame.sourceIndex)
                    const canvas = document.createElement("canvas")
                    canvas.width = image.width
                    canvas.height = image.height
                    context = canvas.getContext("2d", { willReadFrequently: true })
                    context.drawImage(image, 0, 0)
                    contexts.set(frame.sourceIndex, context)
                }
                return context.getImageData(frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight)
            }
            const frameNames = effect.anims.currentAnim.frames.map(({ textureFrame }) => textureFrame)
            const localFrames = frameNames.map((name) => {
                const frame = texture.get(name)
                const { data, width, height } = framePixels(frame)
                const points = []
                for (let v = 0; v < height; v++) for (let u = 0; u < width; u++) {
                    if (data[(v * width + u) * 4 + 3] < VISIBLE_ALPHA) continue
                    points.push((frame.x + u + 0.5 - frame.realWidth * effect.originX) * effect.scaleX, (frame.y + v + 0.5 - frame.realHeight * effect.originY) * effect.scaleY)
                }
                return { name, points }
            })
            const inRect = (x, y, rect) => x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h
            const measure = (rotation) => {
                const cos = Math.cos(rotation)
                const sin = Math.sin(rotation)
                let visible = 0
                let insideArea = 0
                let reach = 0
                const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
                const onEnemy = placed.map(() => 0)
                let widest = { frame: frameNames[0], visible: 0 }
                for (const { name, points } of localFrames) {
                    let count = 0
                    for (let index = 0; index < points.length; index += 2) {
                        const lx = points[index]
                        const ly = points[index + 1]
                        const x = effect.x + lx * cos - ly * sin
                        const y = effect.y + lx * sin + ly * cos
                        count += 1
                        if (inRect(x, y, area)) insideArea += 1
                        reach = Math.max(reach, Math.hypot(x - effect.x, y - effect.y))
                        bounds.minX = Math.min(bounds.minX, x)
                        bounds.minY = Math.min(bounds.minY, y)
                        bounds.maxX = Math.max(bounds.maxX, x)
                        bounds.maxY = Math.max(bounds.maxY, y)
                        placed.forEach(({ body }, enemy) => { if (inRect(x, y, body)) onEnemy[enemy] += 1 })
                    }
                    visible += count
                    if (count > widest.visible) widest = { frame: name, visible: count }
                }
                const round = (value) => Math.round(value * 10) / 10
                return {
                    rotationDeg: Math.round((rotation * 180) / Math.PI),
                    visiblePixels: visible,
                    insideHitArea: Math.round((visible ? insideArea / visible : 0) * 1000) / 1000,
                    reachFromCenter: round(reach),
                    bounds: { x: round(bounds.minX), y: round(bounds.minY), w: round(bounds.maxX - bounds.minX), h: round(bounds.maxY - bounds.minY) },
                    visibleOnEnemy: onEnemy,
                    widestFrame: widest.frame,
                }
            }
            const visibleSlash = {
                alphaThreshold: VISIBLE_ALPHA,
                frames: frameNames.length,
                drawnRotation: measure(effect.rotation),
                controlled: [measure(0), measure(Math.PI / 4)],
            }
            for (let step = 0; step < 240 && effect.active; step++) {
                time += tick
                game.headlessStep(time, tick)
            }
            const roles = ["target", "inside", "outside"]
            return {
                area,
                drawn: { ...drawn, x: effect.x, y: effect.y, rotation: effect.rotation, frameReachFromCenter: Math.round(halfDiagonal) },
                visibleSlash,
                enemies: placed.map((entry, index) => ({
                    role: roles[index],
                    ...entry,
                    overlapsArea: overlaps(entry.body, area),
                    hits: hits.get(enemies[index]) ?? 0,
                    slashVisibleOnBody: visibleSlash.drawnRotation.visibleOnEnemy[index] > 0,
                })),
                effectEnded: !effect.active,
            }
        } finally {
            scene.add.existing = original
            frozen.forEach(({ enemy, update, moves }, index) => {
                enemy.update = update
                enemy.takeDamage = takeDamage[index]
                if (enemy.body) enemy.body.moves = moves
                enemy.health = enemy.maxHealth
            })
            unit.castsCount = 0
            game.loop.wake()
        }
    })
    assert(result.effectEnded, "the Frost Strike effect did not end")
    for (const enemy of result.enemies) {
        assert.equal(enemy.hits > 0, enemy.overlapsArea, `${enemy.role}: hit ${enemy.hits} time(s), overlaps the hit area: ${enemy.overlapsArea}`)
        assert(enemy.hits <= 1, `${enemy.role} was hit ${enemy.hits} times by one strike`)
    }
    assert.deepEqual(result.enemies.map(({ role, hits }) => [role, hits > 0]), [["target", true], ["inside", true], ["outside", false]])
    const { visibleSlash } = result
    for (const measured of [visibleSlash.drawnRotation, ...visibleSlash.controlled]) {
        assert(measured.visiblePixels > 0, `no visible ice slash at ${measured.rotationDeg} degrees`)
        // The target sits in the middle of the strike: the slash is visible over it at any rotation.
        assert(measured.visibleOnEnemy[0] > 0, `the slash is not visible over the target at ${measured.rotationDeg} degrees`)
    }
    // Review round 3: at the controlled 45 degrees the fan reaches the enemy on the inner edge of the hit area. Only the
    // presence of visible pixels is required (no count, and no match between art and hit area at other rotations), so
    // a slash art that shrinks inside the same frames and stops reaching that edge turns this red.
    const fortyFive = visibleSlash.controlled.find(({ rotationDeg }) => rotationDeg === 45)
    assert(fortyFive, "no measure at the controlled 45 degrees")
    assert(fortyFive.visibleOnEnemy[1] > 0, "at 45 degrees the slash no longer reaches the enemy on the inner edge of the hit area")
    result.overlay = await captureFrostStrikeOverlay(result)
    return result
}

/**
 * Capture of the edge scenario: the widest frame of the ice slash at the rotation it drew, with the hit area
 * (yellow), the bodies of the enemies that took damage (green) and of the one that did not (red).
 */
async function captureFrostStrikeOverlay(result) {
    const clip = await page.evaluate(({ area, drawn, enemies, frame }) => {
        const game = window.gri90Game
        const scene = game.scene.getScene("Game")
        const slash = scene.add.sprite(drawn.x, drawn.y, "ice_slash", frame).setScale(drawn.scale).setRotation(drawn.rotation).setDepth(1e6)
        const lines = scene.add.graphics().setDepth(1e6 + 1)
        lines.lineStyle(2, 0xffd54a, 1).strokeRect(area.x, area.y, area.w, area.h)
        for (const { body, hits } of enemies) lines.lineStyle(2, hits > 0 ? 0x4cff7a : 0xff4c4c, 1).strokeRect(body.x, body.y, body.w, body.h)
        window.gri90Overlay = [slash, lines]
        const camera = scene.cameras.main
        const canvas = game.canvas.getBoundingClientRect()
        const scale = canvas.width / game.scale.width
        const left = Math.min(area.x, ...enemies.map(({ body }) => body.x)) - 24
        const top = Math.min(area.y, ...enemies.map(({ body }) => body.y), drawn.y - drawn.frameReachFromCenter) - 24
        const right = Math.max(area.x + area.w, ...enemies.map(({ body }) => body.x + body.w)) + 24
        const bottom = Math.max(area.y + area.h, drawn.y + drawn.frameReachFromCenter) + 24
        return {
            x: Math.max(0, canvas.left + (left - camera.scrollX) * scale),
            y: Math.max(0, canvas.top + (top - camera.scrollY) * scale),
            width: (right - left) * scale,
            height: (bottom - top) * scale,
        }
    }, { area: result.area, drawn: result.drawn, enemies: result.enemies, frame: result.visibleSlash.drawnRotation.widestFrame })
    await page.evaluate(() => new Promise((resolve) => window.gri90Game.events.once("postrender", () => resolve(true))))
    try {
        await page.screenshot({ path: join(out, "frost-strike-area.png"), clip })
    } finally {
        await page.evaluate(() => {
            for (const object of window.gri90Overlay ?? []) object.destroy()
            delete window.gri90Overlay
        })
    }
    return { frame: result.visibleSlash.drawnRotation.widestFrame, file: "frost-strike-area.png" }
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/arthas${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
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
    await page.getByLabel("arthas (LPC)").click()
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
        finishedAt: Date.now(), floor: 12, comp: [{ name: "arthas", id: "gri90-record", level: 1, items: [] }], traits: [],
    }])))
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    evidence.load = await probeLoad()
    assert.equal(evidence.load.atlas.pages.length, 1)
    assert.equal(evidence.load.legacy.pages.length, 2)
    evidence.battle = await prepareBattle()
    assert.deepEqual(evidence.battle.resources, [1, 20])
    evidence.attacks = await checkAttacks()
    for (const attack of evidence.attacks.results) {
        assert.deepEqual(attack.hits, [attack.expected])
        assert(attack.overflowPx > 0, `${attack.variant} stays inside the logical frame`)
    }
    evidence.swings = [await captureSwing(false), await captureSwing(true)]
    evidence.impacts = await captureImpacts()
    evidence.casting = await checkCasting()
    for (const [direction, cast] of Object.entries(evidence.casting.directions)) assert(cast.frames > 1, `casting ${direction} did not play`)
    assert(Object.values(evidence.casting.directions).some(({ topOffset }) => topOffset < 0), "Frostmourne never rises past the frame while casting")
    evidence.frostStrike = await checkFrostStrike()
    evidence.frostStrikeArea = await checkFrostStrikeArea()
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
            // An interrupted attack never lands twice, and before its impact only a legitimate reason may stop it.
            assert(attack.impacts.length <= 1, `${attack.key}: impacts ${attack.impacts}`)
            if (attack.impacts.length === 0) assert(attack.legitimate, `${attack.key} interrupted before its impact by ${attack.by} with the target alive`)
        }
    }
    fight.summary = Object.fromEntries(["attacking1", "attacking2"].map((variant) => {
        const of = fight.attacks.filter((attack) => attack.variant === variant)
        return [variant, { completed: of.filter((attack) => attack.status === "completed").length, interrupted: of.filter((attack) => attack.status === "interrupted").length }]
    }))
    assert(fight.casts >= 1 && fight.frostEffects >= 1, "Arthas did not cast Frost Strike in the fight")
    assert.equal(fight.bodyRelative.length, 1, `body moved relative to the sprite: ${JSON.stringify(fight.bodyRelative)}`)
    assert.deepEqual(fight.bodySizes, ["64x64"])
    // Start a separate prepared run for the reversal so combat rewards do not enter the comparison.
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    await prepareBattle()
    evidence.portrait = { atlas: await captureHistory("atlas") }
    const snapshot = () => page.evaluate(() => {
        const game = window.gri90Game
        const scene = game.scene.getScene("Game")
        return {
            team: scene.playerTeam.getChildren().map((unit) => unit.getDto()).sort((a, b) => a.id.localeCompare(b.id)),
            floor: scene.floor, gold: scene.playerGold, lives: scene.playerLives,
            bench: localStorage.getItem("bench"), store: localStorage.getItem("store"),
            legacyAttackTexture: game.textures.exists("arthas_attacking"),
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
    writeFileSync(join(out, "arthas-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
