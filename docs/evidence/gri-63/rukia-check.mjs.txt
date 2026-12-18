// GRI-63 evidence: Rukia on her rig atlas. Adapted from the GRI-36, GRI-38 and GRI-87 scripts.
// Runs against the Vite dev server of this checkout and uses the real preview manifest, Phaser
// loaders, game registries, round flow and debug menu. Writes rukia-check.json and PNG captures.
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
page.on("response", (response) => {
    if (response.status() >= 400) evidence.problems.push(`${response.status()} ${response.url()}`)
})
page.on("console", (message) => {
    if (["warning", "error"].includes(message.type()) && /missing.*(?:frame|texture|animation)|failed to process|already in use/i.test(message.text())) {
        evidence.problems.push(message.text())
    }
})
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
            if (this.textures && this.anims && this.scene) games.push(this)
        },
    })
    Object.defineProperty(window, "gri63Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

/** Rukia's Arcade body against her sprite: no offset and the 64x64 frame (offset x, offset y, source size). */
const EXPECTED_RUKIA_BODY = "0.00,0.00,64x64"

const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // Copy the canvas right after Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const game = window.gri63Game
                game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
            })
    )
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) =>
    page.waitForFunction((scale) => {
        const scene = window.gri63Game?.scene.getScenes(true)[0]
        return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
    }, zoom)
const previewSprites = () =>
    page.evaluate(() =>
        window.gri63Game.scene
            .getScenes(true)[0]
            .children.list.filter((object) => object.anims?.currentAnim)
            .map((sprite) => ({
                texture: sprite.texture.key,
                animation: sprite.anims.currentAnim.key,
                index: sprite.anims.currentFrame.index,
                paused: sprite.anims.isPaused,
                present: sprite.anims.currentAnim.frames.every(({ textureFrame }) => sprite.texture.has(textureFrame)),
            }))
    )
const button = (name) => page.getByRole("button", { name, exact: true })
const isAttack = (animation) => /attacking[12]/.test(animation)

async function checkPreview() {
    const atlas = await (await fetch(new URL("assets/spritesheets/characters/rukia-rig.json", base))).json()
    const atlasImpact = Object.fromEntries(Object.entries(atlas.clips).filter(([, clip]) => clip.impactFrame).map(([name, clip]) => [name, clip.impactFrame]))

    await page.setViewportSize({ width: 2600, height: 2000 })
    await page.goto(new URL("preview/creature-rukia", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present), "preview sprites not aligned and paused on frame 1")
    await canvasShot("preview-rukia-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2), "stepping did not move the paused animations")
    await button("2x").click()
    await waitPreview(2)
    await button("Alinhar no início").click()
    await canvasShot("preview-rukia-2x")
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const rig = frames.filter(({ texture }) => texture.includes("atlas"))
    assert.equal(legacy.length, 16, "LPC legacy: 4 actions x 4 directions (no casting row)")
    assert.equal(rig.length, 20, "atlas: 5 actions x 4 directions")
    const legacyOnImpact = legacy.filter(({ animation, index }) => isAttack(animation) && index === 5).length
    const atlasOnImpact = rig.filter(({ animation, index }) => {
        const match = /(attacking[12])[-_](up|left|down|right)/.exec(animation)
        return Boolean(match) && index === atlasImpact[`${match[1]}_${match[2]}`]
    }).length
    assert.equal(legacyOnImpact, 8)
    assert.equal(atlasOnImpact, 8)
    await canvasShot("preview-rukia-impact")

    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    await canvasShot("preview-pilotos-1x")
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    const rukiaPilot = pilots.filter(({ texture }) => texture.endsWith("-rukia"))
    assert.equal(rukiaPilot.length, 20)
    await canvasShot("preview-pilotos-impact")
    await button("2x").click()
    await waitPreview(2)
    await button("Ir ao impacto").click()
    await canvasShot("preview-pilotos-2x")
    await page.setViewportSize({ width: 1760, height: 1080 })
    return {
        rukia: { legacy: legacy.length, atlas: rig.length, legacyOnImpact, atlasOnImpact, atlasImpact },
        pilots: { sprites: pilots.length, rukia: rukiaPilot.length, textures: [...new Set(pilots.map(({ texture }) => texture))].sort() },
    }
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri63Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

/** Loads each visual in a probe scene (cache-busting URLs) and measures the texture pages and the time. */
async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri63Game
        const results = {}
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            let pages
            for (let sample = 0; sample < 7; sample++) {
                const prefix = `gri63-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap =
                    (method) =>
                    (key, ...urls) => {
                        if (method !== "json") textures.add(`${prefix}:${key}`)
                        scene.load[method](`${prefix}:${key}`, ...urls.map((value) => (typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value)))
                    }
                const visual = migratedCreatureVisual("rukia", new Set(mode === "legacy" ? ["rukia"] : []))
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
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:rukia-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:rukia-atlas-data`)
                game.scene.remove(prefix)
            }
            results[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[3], pages }
        }
        return results
    })
}

/** Rukia x2 next to a migrated character and a legacy one, against migrated and legacy monsters. */
async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri63Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri63-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const rukia = add("rukia", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "rukia").length
        const animationCount = () => [...game.anims.anims.keys()].filter((key) => key.startsWith("rukia-")).length
        const resources = [textureCount(), animationCount()]
        add("rukia", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Rukia added resources")
        add("iago", 2)
        add("fandral", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
            unit.updateDepth()
        }
        window.gri63Rukia = rukia
        const source = game.textures.get("rukia").source[0]
        return { resources, frame: rukia.frame.name, texture: { width: source.width, height: source.height } }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri63Rukia
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri63Game
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const variant of ["attacking1", "attacking2"]) {
                const hits = []
                unit.getAttackingAnimation = () => variant
                unit.landAttack = () => hits.push(unit.anims.currentFrame.index)
                const start = time
                unit.startAttack()
                let end = time
                for (let tick = 0; tick < 600 && unit.attacking; tick++) {
                    time += 1000 / 60
                    game.headlessStep(time, 1000 / 60)
                    end = time
                    const { x, y } = unit.body.offset
                    if (x !== before.x || y !== before.y || unit.body.sourceWidth !== before.w || unit.body.sourceHeight !== before.h || unit.width !== 64 || unit.height !== 64 || unit.originX !== 0.5 || unit.originY !== 0.75 || unit.depth !== depth) {
                        throw new Error(`Geometry changed during ${variant}`)
                    }
                }
                results.push({ variant, hits, expected: unit.getAttackAnimationImpactFrame(variant), durationMs: Math.round(end - start), expectedMs: Math.round(1000 / unit.getAttackingSpeed()) })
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
 * One Frozen Blades cast, isolated in the round the mixed fight started: the other units keep
 * updating (depth on its grid row included) but cannot cast, and nobody dies. Real frames: the tween
 * chain advances with the game loop.
 *
 * - Every frame of the cast: texture, frame size, origin, Arcade body relative to the sprite, depth
 *   against the grid row.
 * - Every dash, at its arrival (the `move` event of the tween): the animation and frame shown, the
 *   facing, Rukia's position, the enemy struck (and where it is), the `Game.onHitFx` calls for those
 *   hits and what they put on screen: the ColdHit sprite and the hit particles, with their position
 *   and the first render that shows them.
 * - A capture of the frame rendered right after the second impact, with its hit FX on screen.
 */
async function checkFrozenBlades() {
    await page.evaluate((mutate) => {
        const game = window.gri63Game
        const unit = window.gri63Rukia
        const scene = unit.scene
        if (scene.state !== "fighting") throw new Error(`Frozen Blades check needs a running round, got ${scene.state}`)
        const enemies = scene.enemyTeam.getChildren()
        const units = [...scene.playerTeam.getChildren(), ...enemies]
        const others = units.filter((creature) => creature !== unit)
        unit.target = enemies[0]
        const record = { samples: [], dashes: [], strayHits: 0, animationsBefore: [...game.anims.anims.keys()].length, captured: false, done: false }
        window.gri63Blades = record
        const restore = []
        let frame = 0
        let order = 0
        let striking

        // Isolation: the other units still act, but no other ability can fire during the cast.
        for (const creature of others) {
            const locked = creature.manaLocked
            creature.manaLocked = true
            restore.push(() => (creature.manaLocked = locked))
        }
        // Nobody dies during the cast: health is refilled every frame, but several hits in one frame
        // could still be lethal, and `Creature.die` lowers the depth by one row (a run once showed
        // that as a depth off the grid row). A lethal hit is recorded and the unit is refilled.
        record.preventedDeaths = []
        for (const creature of units) {
            creature.die = function () {
                record.preventedDeaths.push({ unit: creature === unit ? "rukia" : creature.name, frame })
                creature.health = creature.maxHealth
            }
            restore.push(() => delete creature.die)
        }
        const onHitFx = scene.onHitFx
        scene.onHitFx = function (type, x, y, target) {
            const result = onHitFx.call(this, type, x, y, target)
            if (striking) {
                striking.fx.push({
                    type,
                    // Where the game draws it: on the target when one is given (`Game.onHitFx`).
                    x: Math.round(target?.x || x),
                    y: Math.round(target?.y || y),
                    target: target?.name,
                    frame,
                    order: order++,
                    created: Boolean(result),
                })
            }
            return result
        }
        restore.push(() => (scene.onHitFx = onHitFx))

        // What the player sees, not only the calls: the ColdHit sprites added to the scene by those
        // hits and the particles the physical hit bursts (blood, or bone on a skeleton), each followed
        // until the first render that shows it.
        let renders = 0
        const addExisting = scene.add.existing
        scene.add.existing = function (object) {
            const result = addExisting.call(this, object)
            if (striking && object?.texture?.key === "ice2") striking.shown.push({ kind: "cold", sprite: object, target: striking.hits.at(-1), rendersAtImpact: renders })
            return result
        }
        restore.push(() => (scene.add.existing = addExisting))
        const burstEmitters = () => [...(scene.particleBursts?.emitters?.entries() ?? [])]
        // Pooled damage numbers of `showDamageText`: containers holding a `front` and a `back` text.
        const damageNumbers = () => scene.children.list.filter((child) => child.front && child.back && typeof child.front.text === "string")
        const numberState = (entry) => `${entry.visible}|${entry.front.text}|${entry.x}|${entry.y}|${entry.alpha}`
        const camera = scene.cameras.main
        // The checks of the renderer itself: `willRender` (visible, alpha, scale, camera filter) and
        // the camera view for the sprite; for each particle, the WebGL particle renderer skips it when
        // its alpha or a scale is zero, so at least one particle of the burst must pass that test.
        const drawnByCamera = (sprite) => {
            const view = camera.worldView
            const bounds = sprite.getBounds()
            const overlaps = bounds.right > view.x && bounds.x < view.right && bounds.bottom > view.y && bounds.y < view.bottom
            return sprite.willRender(camera) && bounds.width > 0 && bounds.height > 0 && overlaps
        }
        const particleDrawn = (emitter, particle) => particle.alpha > 0 && particle.scaleX !== 0 && particle.scaleY !== 0 && camera.worldView.contains(emitter.x + particle.x, emitter.y + particle.y)
        // Mutation switches (GF_MUTATE) prove the checks: they hide the output in the first render after
        // its impact only, as a ColdHit growing from scale 0 or a burst born transparent would.
        const onPreRender = () => {
            for (const dash of record.dashes) {
                for (const output of dash.shown) {
                    if (output.firstRender !== undefined || output.mutated) continue
                    if (output.kind === "cold" && mutate === "cold-scale-zero") {
                        const { scaleX, scaleY } = output.sprite
                        output.sprite.setScale(0)
                        output.mutated = () => output.sprite.setScale(scaleX, scaleY)
                    }
                    if (output.kind !== "cold" && mutate === "particles-alpha-zero") {
                        // The burst emitters have no alpha ramp, so the particle keeps whatever alpha it
                        // has: keep the real one and give it back after this render.
                        const alphas = output.particles.map((particle) => particle.alpha)
                        for (const particle of output.particles) particle.alpha = 0
                        output.mutated = () => output.particles.forEach((particle, index) => (particle.alpha = alphas[index]))
                    }
                }
            }
        }
        if (mutate) {
            game.events.on("prerender", onPreRender)
            restore.push(() => game.events.off("prerender", onPreRender))
        }
        const onRender = () => {
            renders += 1
            for (const dash of record.dashes) {
                for (const output of dash.shown) {
                    if (output.firstRender !== undefined) continue
                    if (output.kind === "cold") {
                        const sprite = output.sprite
                        if (sprite.active && scene.children.exists(sprite) && sprite.frame?.name !== undefined && drawnByCamera(sprite)) {
                            output.firstRender = renders
                            output.at = [sprite.x, sprite.y]
                            output.textureFrame = sprite.frame.name
                            output.animation = sprite.anims?.currentAnim?.key
                        }
                    } else {
                        const emitter = output.emitter
                        const drawn = emitter.active && emitter.willRender(camera) ? output.particles.filter((particle) => emitter.alive.includes(particle) && particleDrawn(emitter, particle)) : []
                        if (drawn.length) {
                            output.firstRender = renders
                            output.visibleParticles = drawn.length
                        }
                    }
                    // The mutated output gets its normal look back once that render is over.
                    if (typeof output.mutated === "function") {
                        output.mutated()
                        output.mutated = true
                    }
                }
            }
        }
        game.events.on("postrender", onRender)
        restore.push(() => game.events.off("postrender", onRender))

        for (const enemy of enemies) {
            const takeDamage = enemy.takeDamage
            enemy.takeDamage = function (...args) {
                if (args[1] !== unit || args[5] !== unit.abilityName) return takeDamage.apply(this, args)
                const dash = record.dashes.at(-1)
                if (!dash || dash.frame !== frame) {
                    record.strayHits += 1
                    return takeDamage.apply(this, args)
                }
                striking = dash
                // A slime that is splitting ignores every hit before any feedback (`Slime.takeDamage`
                // returns 0 with no damage text, no hit FX and no burst): a game rule, recorded as such.
                const hit = { enemy: enemy.name, id: enemy.id ?? enemy.name, type: args[2], x: enemy.x, y: enemy.y, order: order++, ignored: Boolean(enemy.isSplitting) }
                dash.hits.push(hit)
                const before = new Set(burstEmitters().flatMap(([, emitter]) => emitter.alive))
                // Health and the damage number the player sees for this hit (`showDamageText` reuses
                // pooled containers: the ones it shows during this call are visible with a changed state).
                const healthBefore = enemy.health
                const shieldBefore = enemy.shield ?? 0
                const numbersBefore = new Map(damageNumbers().map((entry) => [entry, numberState(entry)]))
                let result
                try {
                    result = takeDamage.apply(this, args)
                    return result
                } finally {
                    hit.dealt = result
                    hit.healthLost = healthBefore - enemy.health
                    hit.shieldBefore = shieldBefore
                    hit.numbers = damageNumbers()
                        .filter((entry) => entry.visible && numberState(entry) !== numbersBefore.get(entry))
                        .map((entry) => ({ text: entry.front.text, dx: Math.round(entry.x - enemy.x), dy: Math.round(entry.y - enemy.y) }))
                    // The physical hit bursts particles (`onNormalHit`) through the shared emitters.
                    for (const [style, emitter] of burstEmitters()) {
                        const particles = emitter.alive.filter((particle) => !before.has(particle))
                        if (!particles.length) continue
                        dash.shown.push({
                            kind: "particles",
                            style,
                            emitter,
                            target: hit,
                            particles,
                            emittedAt: particles.map((particle) => [emitter.x + particle.x, emitter.y + particle.y]),
                            rendersAtImpact: renders,
                        })
                    }
                    striking = undefined
                    if (record.dashes.length === 2 && !record.captured) {
                        // Copy the frame rendered with this impact, right after Phaser draws it (the
                        // loop keeps running: no sleep, so the rest of the chain is untouched).
                        record.captured = true
                        game.events.once("postrender", () => {
                            record.capture = game.canvas.toDataURL("image/png").split(",")[1]
                        })
                    }
                }
            }
            restore.push(() => (enemy.takeDamage = takeDamage))
        }
        // Only the tweens of this cast count as dashes: the chain of `Rukia.castAbility` and the dash
        // back started from its end. Other moves with coordinates (an Assassin leap, a knockback) and
        // other tweens on her are not part of the ability.
        const abilityPoints = []
        let chainEnded = false
        let returnPoint
        let inChainEnd = false
        const tweens = scene.tweens
        const chain = tweens.chain
        tweens.chain = function (config) {
            const end = (callback) =>
                function (...args) {
                    chainEnded = true
                    inChainEnd = true
                    try {
                        return callback?.apply(this, args)
                    } finally {
                        inChainEnd = false
                    }
                }
            const created = chain.call(this, { ...config, onComplete: end(config.onComplete), onStop: end(config.onStop) })
            const add = created.add
            created.add = function (list) {
                for (const tween of list) if (typeof tween.x === "number") abilityPoints.push({ x: tween.x, y: tween.y })
                return add.call(this, list)
            }
            tweens.chain = chain
            return created
        }
        const addTween = tweens.add
        tweens.add = function (config) {
            if (inChainEnd && config?.targets === unit && !returnPoint) {
                returnPoint = { x: config.x, y: config.y }
                abilityPoints.push(returnPoint)
            }
            return addTween.call(this, config)
        }
        restore.push(() => {
            tweens.chain = chain
            tweens.add = addTween
        })
        const consumed = new Set()
        const onMove = (_creature, x, y) => {
            if (typeof x !== "number") return
            const point = abilityPoints.find((candidate) => !consumed.has(candidate) && candidate.x === x && candidate.y === y)
            if (!point) {
                record.otherMoves = (record.otherMoves ?? 0) + 1
                return
            }
            consumed.add(point)
            const animation = unit.anims.currentAnim
            record.dashes.push({
                frame,
                order: order++,
                point: [Math.round(x), Math.round(y)],
                at: [Math.round(unit.x), Math.round(unit.y)],
                animation: animation?.key,
                shownFrame: unit.frame.name,
                frameInAnimation: Boolean(animation?.frames.some(({ textureFrame }) => textureFrame === unit.frame.name)),
                facing: unit.facing,
                hits: [],
                fx: [],
                shown: [],
            })
        }
        unit.on("move", onMove)
        // The depth her own update (`Creature.updateDepth`) left: the grid row she was on, except on
        // row 0, which that method skips (`if (currentRow && ...)`), so the depth stays where it was.
        // Starts with her depth before the cast. Nothing else may change her depth during the chain.
        let depthRow = unit.depth
        const updateDepth = unit.updateDepth
        unit.updateDepth = function (...args) {
            const result = updateDepth.apply(this, args)
            depthRow = this.depth
            return result
        }
        restore.push(() => delete unit.updateDepth)
        const start = performance.now()
        // Arcade body against the sprite's top-left corner: offset, raw size and size on screen.
        const bodyOf = () => {
            const scale = unit.scaleX
            const offsetX = (Math.round((unit.body.x - (unit.x - unit.displayOriginX * scale)) * 100) / 100 + 0).toFixed(2)
            const offsetY = (Math.round((unit.body.y - (unit.y - unit.displayOriginY * scale)) * 100) / 100 + 0).toFixed(2)
            return `${offsetX},${offsetY},${unit.body.sourceWidth}x${unit.body.sourceHeight},${Math.round(unit.body.width)}x${Math.round(unit.body.height)}`
        }
        record.restBody = bodyOf()
        const onUpdate = () => {
            frame += 1
            for (const creature of units) if (creature.active) creature.health = creature.maxHealth
            const row = scene.grid.worldToCell(unit.x, unit.y)?.row
            record.samples.push({
                texture: unit.texture.key,
                size: `${unit.width}x${unit.height}`,
                origin: `${unit.originX},${unit.originY}`,
                body: bodyOf(),
                row: row ?? null,
                depthRow,
                depth: unit.depth,
                x: Math.round(unit.x),
                y: Math.round(unit.y),
            })
            // Finished: the chain ended and the dash back (when there is one) arrived.
            const finished = chainEnded && (!returnPoint || consumed.has(returnPoint))
            record.progress = { frame, chainEnded, returnPoint: Boolean(returnPoint), returned: Boolean(returnPoint && consumed.has(returnPoint)), casting: unit.casting }
            if (finished && !unit.casting && performance.now() - start > 200) {
                scene.events.off("postupdate", onUpdate)
                unit.off("move", onMove)
                for (const undo of restore) undo()
                record.animationsAfter = [...game.anims.anims.keys()].length
                record.done = true
            }
        }
        // The frame number moves on after each update, so a dash and the hits of its `onComplete` share one.
        scene.events.on("postupdate", onUpdate)
        unit.castAbility()
    }, process.env.GF_MUTATE ?? "")
    // The frame rendered right after the second impact (copied in that frame), then the rest of the chain.
    await page.waitForFunction(() => Boolean(window.gri63Blades.capture), null, { timeout: 30000 })
    writeFileSync(join(out, "frozen-blades.png"), Buffer.from(await page.evaluate(() => window.gri63Blades.capture), "base64"))
    await page.waitForFunction(() => window.gri63Blades.done, null, { timeout: 30000 }).catch(async (error) => {
        const state = await page.evaluate(() => {
            const blades = window.gri63Blades
            const unit = window.gri63Rukia
            return { dashes: blades.dashes.length, otherMoves: blades.otherMoves ?? 0, samples: blades.samples.length, progress: blades.progress, captured: Boolean(blades.capture), casting: unit.casting, tweens: unit.scene.tweens.getTweensOf(unit).length, state: unit.scene.state, sleeping: window.gri63Game.loop.sleeping, running: window.gri63Game.loop.running }
        })
        throw new Error(`${error.message}: ${JSON.stringify(state)}`)
    })
    // Live sprites and particles do not cross into Node: keep only what the checks read.
    const record = await page.evaluate(() => {
        const { capture, ...blades } = window.gri63Blades
        void capture
        return {
            ...blades,
            dashes: blades.dashes.map((dash) => ({
                ...dash,
                shown: dash.shown.map(({ kind, style, target, rendersAtImpact, firstRender, at, emittedAt, textureFrame, animation, visibleParticles }) => ({
                    kind,
                    style,
                    target: { enemy: target?.enemy, x: target?.x, y: target?.y },
                    rendersAtImpact,
                    firstRender,
                    at,
                    emittedAt,
                    textureFrame,
                    animation,
                    visibleParticles,
                })),
            })),
        }
    })

    const striking = record.dashes.filter(({ hits }) => hits.length > 0)
    const dashes = record.dashes.map((dash, index) => {
        const target = dash.hits[0]
        return {
            dash: index + 1,
            point: dash.point,
            at: dash.at,
            animation: dash.animation,
            shownFrame: dash.shownFrame,
            frameInAnimation: dash.frameInAnimation,
            facing: dash.facing,
            directionShown: /-(up|left|down|right)$/.exec(dash.animation ?? "")?.[1] ?? null,
            target: target ? { enemy: target.enemy, x: Math.round(target.x), y: Math.round(target.y) } : null,
            distanceToTarget: target ? Math.round(Math.hypot(dash.at[0] - target.x, dash.at[1] - target.y)) : null,
            hits: dash.hits.map(({ type }) => type),
            ignoredHits: dash.hits.filter(({ ignored }) => ignored).map(({ type }) => type),
            landedHits: dash.hits.filter(({ ignored }) => !ignored).map(({ type }) => type),
            // Each hit: damage dealt, health the enemy lost and the damage numbers shown on it.
            damage: dash.hits.map(({ type, ignored, dealt, healthLost, shieldBefore, numbers }) => ({ type, ignored, dealt, healthLost: Math.round(healthLost * 100) / 100, shieldBefore, numbers })),
            fx: dash.fx.map(({ type, x, y, target: fxTarget, frame, created }) => ({ type, x, y, target: fxTarget, sameFrameAsImpact: frame === dash.frame, created })),
            fxAfterImpact: dash.fx.every(({ order }) => order > dash.order),
            // On screen: the ColdHit sprite and the burst particles, their position against the enemy
            // struck and the render that first shows them (1 = the render right after the impact).
            shown: dash.shown.map((output) => {
                const from = (point) => Math.round(Math.hypot(point[0] - output.target.x, point[1] - output.target.y) * 100) / 100
                return output.kind === "cold"
                    ? { kind: "ColdHit", target: output.target.enemy, offsetPx: output.at ? from(output.at) : null, firstRenderAfterImpact: output.firstRender === undefined ? null : output.firstRender - output.rendersAtImpact, animation: output.animation, textureFrame: output.textureFrame }
                    : { kind: `${output.style} particles`, target: output.target.enemy, particles: output.emittedAt.length, maxEmissionOffsetPx: Math.max(...output.emittedAt.map(from)), firstRenderAfterImpact: output.firstRender === undefined ? null : output.firstRender - output.rendersAtImpact, visibleParticles: output.visibleParticles }
            }),
        }
    })
    const summary = {
        dashes,
        strayHits: record.strayHits,
        preventedDeaths: record.preventedDeaths,
        samples: record.samples.length,
        textures: [...new Set(record.samples.map(({ texture }) => texture))],
        sizes: [...new Set(record.samples.map(({ size }) => size))],
        origins: [...new Set(record.samples.map(({ origin }) => origin))],
        bodies: [...new Set(record.samples.map(({ body }) => body))],
        // The tween moves the sprite after the creature's own update set its depth, so a frame may
        // show the row where that update found her, one step behind (the same for every visual and
        // for every tweened creature); never any other depth.
        depthOnRow: record.samples.filter(({ row, depth }) => row === null || depth === row).length,
        depthOnUpdateRow: record.samples.filter(({ row, depth, depthRow }) => row !== null && depth !== row && depth === depthRow).length,
        depthElsewhere: record.samples.filter(({ row, depth, depthRow }) => row !== null && depth !== row && depth !== depthRow).length,
        depthElsewhereSamples: record.samples.filter(({ row, depth, depthRow }) => row !== null && depth !== row && depth !== depthRow),
        positions: new Set(record.samples.map(({ x, y }) => `${x},${y}`)).size,
        animationsBefore: record.animationsBefore,
        animationsAfter: record.animationsAfter,
    }
    evidence.frozenBlades = summary

    // Five striking dashes, then the dash back next to the original target (also a `move`, no hit).
    assert.equal(record.dashes.length, 6, "Frozen Blades dashes five times and returns")
    assert.equal(striking.length, 5, "five dashes strike")
    assert.equal(record.dashes.at(-1).hits.length, 0, "the dash back strikes nobody")
    assert.equal(record.strayHits, 0, "every ability hit lands in the frame of its dash")
    for (const dash of dashes.slice(0, 5)) {
        const label = `dash ${dash.dash}`
        // Arrival: Rukia stands on the dash point, next to the enemy she strikes.
        assert(Math.hypot(dash.at[0] - dash.point[0], dash.at[1] - dash.point[1]) <= 1.5, `${label}: ${dash.at} is not on its dash point ${dash.point}`)
        assert(dash.distanceToTarget <= 110, `${label}: ${dash.distanceToTarget} px from the enemy struck`)
        // One physical and one cold hit, both on that enemy.
        assert.deepEqual([...dash.hits].sort(), ["cold", "normal"], `${label}: hits ${dash.hits}`)
        // Each landed hit takes health from that enemy and shows its number on it; an ignored hit
        // (splitting slime) takes nothing and shows nothing.
        for (const hit of dash.damage) {
            const what = `${label} ${hit.type}`
            if (hit.ignored) {
                assert.equal(hit.healthLost, 0, `${what}: an ignored hit took ${hit.healthLost} health`)
                assert.deepEqual(hit.numbers, [], `${what}: an ignored hit showed ${JSON.stringify(hit.numbers)}`)
                continue
            }
            assert(hit.dealt > 0, `${what}: dealt ${hit.dealt}`)
            assert(hit.healthLost > 0, `${what}: the enemy lost ${hit.healthLost} health`)
            // Without a shield, the health lost is the damage dealt.
            if (!hit.shieldBefore) assert(Math.abs(hit.healthLost - hit.dealt) < 0.01, `${what}: lost ${hit.healthLost} health for ${hit.dealt} damage`)
            assert.equal(hit.numbers.length, 1, `${what}: ${hit.numbers.length} damage numbers`)
            assert.equal(hit.numbers[0].text, String(Math.round(hit.dealt)), `${what}: number ${hit.numbers[0].text} for ${hit.dealt} damage`)
            assert(Math.abs(hit.numbers[0].dx) <= 2 && hit.numbers[0].dy === -18, `${what}: number drawn at ${hit.numbers[0].dx},${hit.numbers[0].dy} from the enemy`)
        }
        // Shown on the atlas: a Rukia animation in her current facing, on one of its own frames.
        assert(dash.animation?.startsWith("rukia-"), `${label}: animation ${dash.animation}`)
        assert.equal(dash.directionShown, dash.facing, `${label}: shows ${dash.directionShown} while facing ${dash.facing}`)
        assert(dash.frameInAnimation, `${label}: frame ${dash.shownFrame} is not a frame of ${dash.animation}`)
        // The hit FX: emitted by the hits that landed, in the impact frame, on the enemy struck. A hit
        // the game ignored (a splitting slime) shows nothing at all.
        const landed = dash.landedHits
        assert.deepEqual(dash.fx.map(({ type }) => type).sort(), [...landed].sort(), `${label}: fx ${JSON.stringify(dash.fx)} for the landed hits ${landed}`)
        for (const fx of dash.fx) {
            assert(fx.sameFrameAsImpact, `${label}: ${fx.type} FX in another frame than the impact`)
            assert.equal(fx.target, dash.target.enemy, `${label}: ${fx.type} FX on ${fx.target}`)
            assert.deepEqual([fx.x, fx.y], [dash.target.x, dash.target.y], `${label}: ${fx.type} FX away from the enemy struck`)
        }
        assert(dash.fxAfterImpact, `${label}: FX before the arrival`)
        // What is shown: one ColdHit sprite for the landed cold hit and one particle burst for the landed
        // physical hit, on the enemy struck, both visible in the very render that follows the impact.
        const cold = dash.shown.filter(({ kind }) => kind === "ColdHit")
        const bursts = dash.shown.filter(({ kind }) => kind.endsWith("particles"))
        assert.equal(cold.length, landed.includes("cold") ? 1 : 0, `${label}: ${cold.length} ColdHit sprites`)
        for (const sprite of cold) {
            assert.equal(sprite.animation, "cold-hit", `${label}: ColdHit plays ${sprite.animation}`)
            assert(sprite.offsetPx !== null && sprite.offsetPx <= 1, `${label}: ColdHit drawn ${sprite.offsetPx} px from the enemy struck`)
            assert.equal(sprite.firstRenderAfterImpact, 1, `${label}: ColdHit first shown ${sprite.firstRenderAfterImpact} renders after the impact`)
        }
        assert.equal(bursts.length, landed.includes("normal") ? 1 : 0, `${label}: ${bursts.length} particle bursts`)
        for (const burst of bursts) {
            assert.equal(burst.kind, dash.target.enemy === "skeleton" ? "bone particles" : "blood particles", `${label}: ${burst.kind} on ${dash.target.enemy}`)
            assert(burst.particles > 0 && burst.maxEmissionOffsetPx <= 1, `${label}: particles emitted up to ${burst.maxEmissionOffsetPx} px from the enemy struck`)
            assert.equal(burst.firstRenderAfterImpact, 1, `${label}: particles first shown ${burst.firstRenderAfterImpact} renders after the impact`)
        }
    }
    // The FX checks must have something to check: at least one dash with both hits landed.
    assert(dashes.slice(0, 5).some(({ landedHits }) => landedHits.length === 2), "no dash landed both hits")
    assert.deepEqual(summary.textures, ["rukia"])
    assert.deepEqual(summary.sizes, ["64x64"])
    assert.deepEqual(summary.origins, ["0.5,0.75"])
    // The Arcade body keeps the geometry it has at rest, on every frame of the chain: no offset
    // against the sprite and the 64x64 size the README declares.
    // (`offsetX,offsetY,source WxH,on-screen WxH`; the on-screen size follows her scale).
    summary.restBody = record.restBody
    assert(record.restBody.startsWith(`${EXPECTED_RUKIA_BODY},`), `body at rest: ${record.restBody}, expected ${EXPECTED_RUKIA_BODY}`)
    const offBody = record.samples.filter(({ body }) => body !== record.restBody)
    assert.equal(offBody.length, 0, `body away from ${record.restBody} on ${offBody.length} frames: ${[...new Set(offBody.map(({ body }) => body))]}`)
    assert.equal(summary.depthElsewhere, 0, "depth left the grid row during the dashes")
    assert(summary.positions > record.dashes.length, "the dashes did not move the sprite")
    assert.equal(summary.animationsAfter, summary.animationsBefore)
    return summary
}

/**
 * Mixed fight through the normal round flow on a fixed 60 FPS clock: the AI chooses targets, attacks
 * and casts. Records every Rukia attack (impact frames, duration) and the Arcade body every step.
 */
async function checkMixedFight() {
    const result = await page.evaluate(() => {
        const game = window.gri63Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri63Rukia
        const tick = 1000 / 60
        const attacks = []
        let current
        let elapsed = 0
        let casts = 0
        const bodyRelative = new Set()
        const bodySizes = new Set()
        const land = unit.landAttack
        const cast = unit.castAbility
        const finish = (status, extra = {}) => {
            if (!current) return
            attacks.push({
                ...current,
                status,
                durationMs: Math.round(elapsed - current.start),
                ...(status === "interrupted" ? { legitimate: !current.target?.active || scene.state !== "fighting" || unit.casting || unit.frozen } : {}),
                ...extra,
            })
            current = undefined
        }
        const onStart = (animation) => {
            if (current && animation.key !== current.key) finish("interrupted", { by: animation.key })
            if (!/-attacking/.test(animation.key)) return
            const variant = animation.key.split("-")[1]
            current = { key: animation.key, variant, start: elapsed, impacts: [], configuredImpact: unit.getAttackAnimationImpactFrame(variant), expectedMs: Math.round(1000 / unit.getAttackingSpeed()), target: unit.target }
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
        game.loop.sleep()
        let time = scene.time.now
        try {
            scene.requestStartRound()
            unit.mana = unit.maxMana * 0.9
            const completedVariants = () => new Set(attacks.filter((attack) => attack.status === "completed").map((attack) => attack.variant))
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            for (let step = 0; step < 60 * 60 && (completedVariants().size < 2 || casts < 1) && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
                if (!unit.active || !unit.body) break
                const scale = unit.scaleX
                bodyRelative.add(`${(Math.round((unit.body.x - (unit.x - unit.displayOriginX * scale)) * 100) / 100 + 0).toFixed(2)},${(Math.round((unit.body.y - (unit.y - unit.displayOriginY * scale)) * 100) / 100 + 0).toFixed(2)},${unit.originX},${unit.originY}`)
                bodySizes.add(`${unit.body.sourceWidth}x${unit.body.sourceHeight}`)
            }
            finish("open")
            return { state: scene.state, elapsedMs: Math.round(elapsed), attacks: attacks.map(({ target, ...attack }) => ({ ...attack, target: target?.name })), casts, bodyRelative: [...bodyRelative], bodySizes: [...bodySizes] }
        } finally {
            unit.off("animationstart", onStart)
            unit.off("animationcomplete", onComplete)
            unit.off("animationstop", onStop)
            unit.landAttack = land
            unit.castAbility = cast
            game.loop.wake()
        }
    })
    await shot("battle-rukia")
    return result
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/rukia${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
    await portrait.waitFor()
    await portrait.evaluate((img) => img.decode())
    const result = await portrait.evaluate((img) => ({ src: img.getAttribute("src").split("?")[0], width: img.width }))
    await page.getByRole("dialog").screenshot({ path: join(out, `history-${mode}.png`) })
    await button("Fechar histórico").click()
    await button("Fechar Menu").click()
    return result
}

async function switchVisual() {
    await button("Open debug menu").click()
    await page.getByLabel("rukia (LPC)", { exact: true }).click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

const snapshot = () =>
    page.evaluate(() => {
        const game = window.gri63Game
        const scene = game.scene.getScene("Game")
        const source = game.textures.get("rukia").source[0]
        return {
            team: scene.playerTeam
                .getChildren()
                .map((unit) => unit.getDto())
                .sort((a, b) => a.id.localeCompare(b.id)),
            floor: scene.floor,
            gold: scene.playerGold,
            lives: scene.playerLives,
            bench: localStorage.getItem("bench"),
            store: localStorage.getItem("store"),
            rukiaTexture: `${source.width}x${source.height}`,
            legacyChoice: localStorage.getItem("legacy-creature-visuals"),
        }
    })

try {
    console.log("Preview")
    evidence.preview = await checkPreview()
    console.log("Load, combat and Frozen Blades")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() =>
        localStorage.setItem("gamerecords", JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: "rukia", id: "gri63-record", level: 1, items: [] }], traits: [] }]))
    )
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    evidence.load = await probeLoad()
    assert.equal(evidence.load.atlas.pages.length, 1)
    assert.equal(evidence.load.legacy.pages.length, 1)
    evidence.battle = await prepareBattle()
    assert.deepEqual(evidence.battle.resources, [1, 20])
    assert.equal(evidence.battle.frame, "idle_down_0")
    evidence.attacks = await checkAttacks()
    for (const attack of evidence.attacks.results) assert.deepEqual(attack.hits, [attack.expected], `${attack.variant} hits ${attack.hits}`)
    evidence.fight = await checkMixedFight()
    evidence.frozenBlades = await checkFrozenBlades()
    const { fight } = evidence
    for (const variant of ["attacking1", "attacking2"]) {
        assert(fight.attacks.some((attack) => attack.variant === variant && attack.status === "completed"), `no completed ${variant} in the fight`)
    }
    for (const attack of fight.attacks) {
        if (attack.status === "completed") {
            assert.deepEqual(attack.impacts, [attack.configuredImpact], `${attack.key}: impacts ${attack.impacts}`)
        } else if (attack.status === "interrupted") {
            assert(attack.impacts.length <= 1, `${attack.key}: impacts ${attack.impacts}`)
            if (attack.impacts.length === 0) assert(attack.legitimate, `${attack.key} interrupted before its impact by ${attack.by}`)
        }
    }
    fight.summary = Object.fromEntries(
        ["attacking1", "attacking2"].map((variant) => {
            const of = fight.attacks.filter((attack) => attack.variant === variant)
            return [variant, { completed: of.filter((attack) => attack.status === "completed").length, interrupted: of.filter((attack) => attack.status === "interrupted").length }]
        })
    )
    delete fight.attacks
    assert(fight.casts >= 1, "Rukia did not cast Frozen Blades in the fight")
    // Every step of the fight: no body offset against the sprite, origin on the feet and the 64x64 body.
    assert.deepEqual(fight.bodyRelative, ["0.00,0.00,0.5,0.75"], `body moved relative to the sprite: ${JSON.stringify(fight.bodyRelative)}`)
    assert.deepEqual(fight.bodySizes, [EXPECTED_RUKIA_BODY.split(",")[2]])

    console.log("Reversal")
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    await prepareBattle()
    evidence.portrait = { atlas: await captureHistory("atlas") }
    const before = await snapshot()
    await shot("reversal-atlas")
    await switchVisual()
    const legacy = await snapshot()
    await shot("reversal-legacy")
    evidence.portrait.legacy = await captureHistory("legacy")
    await switchVisual()
    const back = await snapshot()
    for (const after of [legacy, back]) {
        assert.deepEqual(after.team, before.team)
        for (const key of ["floor", "gold", "lives", "bench", "store"]) assert.equal(after[key], before[key], key)
    }
    assert.equal(legacy.rukiaTexture, "832x3456")
    assert.equal(back.rukiaTexture, before.rukiaTexture)
    evidence.reversal = {
        textures: { before: before.rukiaTexture, legacy: legacy.rukiaTexture, back: back.rukiaTexture },
        legacyChoice: { legacy: legacy.legacyChoice, back: back.legacyChoice },
        sameTeam: true,
        sameFloorGoldLives: [before.floor, before.gold, before.lives],
        sameBenchAndStore: true,
    }
    assert.deepEqual(evidence.problems, [])
} catch (error) {
    evidence.problems.push(error.stack ?? String(error))
    await shot("failure").catch(() => undefined)
    console.error(error)
} finally {
    writeFileSync(join(out, "rukia-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
