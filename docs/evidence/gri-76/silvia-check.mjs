// GRI-76 evidence: Silvia on her rig atlas. Adapted from the GRI-71 script (Ragnaros), which stays untouched.
// Runs against the Vite dev server of this checkout and uses the real preview manifest, Phaser
// loaders, game registries, round flow and debug menu. Writes silvia-check.json and PNG captures.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { chromium } from "playwright"

const base = process.env.GF_URL ?? "http://127.0.0.1:7176/"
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
    Object.defineProperty(window, "gri76Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

/** Silvia's Arcade body against her sprite: no offset and the 64x64 frame (offset x, offset y, source size). */
const EXPECTED_SILVIA_BODY = "0.00,0.00,64x64"

const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // Copy the canvas right after Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const game = window.gri76Game
                game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
            })
    )
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) =>
    page.waitForFunction((scale) => {
        const scene = window.gri76Game?.scene.getScenes(true)[0]
        return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
    }, zoom)
const previewSprites = () =>
    page.evaluate(() =>
        window.gri76Game.scene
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
    const atlas = await (await fetch(new URL("assets/spritesheets/characters/silvia.json", base))).json()
    const atlasImpact = Object.fromEntries(Object.entries(atlas.clips).filter(([, clip]) => clip.impactFrame).map(([name, clip]) => [name, clip.impactFrame]))

    await page.setViewportSize({ width: 2600, height: 2000 })
    await page.goto(new URL("preview/creature-silvia", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present), "preview sprites not aligned and paused on frame 1")
    await canvasShot("preview-silvia-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2), "stepping did not move the paused animations")
    await button("2x").click()
    await waitPreview(2)
    await button("Alinhar no início").click()
    await canvasShot("preview-silvia-2x")
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const rig = frames.filter(({ texture }) => texture.includes("atlas"))
    assert.equal(legacy.length, 20, "SVG legacy: 5 actions x 4 directions")
    assert.equal(rig.length, 20, "atlas: 5 actions x 4 directions")
    // silvia.svg lands attacking1 on its 5th frame and attacking2 on its 4th.
    const legacyImpact = { attacking1: 5, attacking2: 4 }
    const legacyOnImpact = legacy.filter(({ animation, index }) => isAttack(animation) && index === legacyImpact[/attacking[12]/.exec(animation)[0]]).length
    const atlasOnImpact = rig.filter(({ animation, index }) => {
        const match = /(attacking[12])[-_](up|left|down|right)/.exec(animation)
        return Boolean(match) && index === atlasImpact[`${match[1]}_${match[2]}`]
    }).length
    assert.equal(legacyOnImpact, 8)
    assert.equal(atlasOnImpact, 8)
    await canvasShot("preview-silvia-impact")

    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    await canvasShot("preview-pilotos-1x")
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    const silviaPilot = pilots.filter(({ texture }) => texture.endsWith("-silvia"))
    assert.equal(silviaPilot.length, 20)
    await canvasShot("preview-pilotos-impact")
    await button("2x").click()
    await waitPreview(2)
    await button("Ir ao impacto").click()
    await canvasShot("preview-pilotos-2x")
    await page.setViewportSize({ width: 1760, height: 1080 })
    return {
        silvia: { legacy: legacy.length, atlas: rig.length, legacyOnImpact, atlasOnImpact, atlasImpact },
        pilots: { sprites: pilots.length, silvia: silviaPilot.length, textures: [...new Set(pilots.map(({ texture }) => texture))].sort() },
    }
}

/**
 * The load measurements as rows of `docs/evidence/gri-36/load-times.json` evidence: one per visual,
 * with the SHA-256 of the files served (the atlas rows name the committed PNG and JSON they measured).
 */
async function loadRows(load) {
    const sha256 = async (path) => createHash("sha256").update(Buffer.from(await (await fetch(new URL(`assets/${path}`, base))).arrayBuffer())).digest("hex")
    const files = {
        atlas: ["spritesheets/characters/silvia.png", "spritesheets/characters/silvia.json"],
        legacy: ["spritesheets/characters/silvia.svg"],
    }
    const rows = []
    for (const visual of ["legacy", "atlas"]) {
        const hashes = {}
        for (const path of files[visual]) hashes[path] = await sha256(path)
        rows.push({ creature: "silvia", visual, medianMs: load[visual].medianMs, samples: load[visual].samples, files: hashes })
    }
    return rows
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri76Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

/** Loads each visual in a probe scene (cache-busting URLs) and measures the texture pages and the time. */
async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri76Game
        const results = {}
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            let pages
            for (let sample = 0; sample < 7; sample++) {
                const prefix = `gri76-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap =
                    (method) =>
                    (key, ...urls) => {
                        if (method !== "json") textures.add(`${prefix}:${key}`)
                        scene.load[method](`${prefix}:${key}`, ...urls.map((value) => (typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value)))
                    }
                const visual = migratedCreatureVisual("silvia", new Set(mode === "legacy" ? ["silvia"] : []))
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
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:silvia-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:silvia-atlas-data`)
                game.scene.remove(prefix)
            }
            results[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[3], pages }
        }
        return results
    })
}

/** Silvia x2 next to a migrated character and a legacy one, against migrated and legacy monsters. */
async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri76Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri76-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const silvia = add("silvia", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "silvia").length
        const animationCount = () => [...game.anims.anims.keys()].filter((key) => key.startsWith("silvia-")).length
        const resources = [textureCount(), animationCount()]
        add("silvia", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Silvia added resources")
        add("iago", 2)
        add("fandral", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
            unit.updateDepth()
        }
        window.gri76Silvia = silvia
        const source = game.textures.get("silvia").source[0]
        return { resources, frame: silvia.frame.name, texture: { width: source.width, height: source.height } }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri76Silvia
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri76Game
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
 * Mixed fight through the normal round flow on a fixed 60 FPS clock: the AI chooses targets and
 * attacks. Records every Silvia attack (impact frames, duration), every Chains of the Matriarch (the
 * casting animation and its rate, where each chain leaves from relative to her sprite, the frame she
 * shows then, and whether the target was pulled) and the Arcade body every step.
 */
async function checkMixedFight() {
    const result = await page.evaluate(async () => {
        const { SILVIA_HAND_OFFSETS } = await import("/src/game/creature/classes/SilviaChains.ts")
        const game = window.gri76Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri76Silvia
        const tick = 1000 / 60
        const attacks = []
        const casts = []
        let current
        let elapsed = 0
        const bodyRelative = new Set()
        const bodySizes = new Set()
        const land = unit.landAttack
        const cast = unit.castAbility
        const pull = unit.pullTargetToFront
        const finish = (status, extra = {}) => {
            if (!current) return
            attacks.push({
                ...current,
                status,
                durationMs: Math.round(elapsed - current.start),
                ...(status === "interrupted"
                    ? {
                          // A new target (taunt, retarget) restarts the strike on it: the old one never lands.
                          legitimate: !current.target?.active || unit.target !== current.target || scene.state !== "fighting" || unit.casting || unit.frozen,
                          why: { targetActive: Boolean(current.target?.active), targetHealth: Math.round(current.target?.health ?? -1), targetNow: unit.target === current.target, state: scene.state, casting: unit.casting, frozen: unit.frozen, attacking: unit.attacking, unitHealth: Math.round(unit.health), anim: unit.anims.currentAnim?.key },
                      }
                    : {}),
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
        // Each chain hitbox is a zone created at the chain's origin: measured against the sprite and
        // against the hand points of the class for the facing she casts with.
        unit.castAbility = function (...args) {
            const add = this.scene.add
            const zone = add.zone
            const starts = []
            add.zone = function (x, y, ...rest) {
                starts.push({ dx: Math.round((x - unit.x) * 10) / 10, dy: Math.round((y - unit.y) * 10) / 10 })
                return zone.call(this, x, y, ...rest)
            }
            try {
                const value = cast.apply(this, args)
                if (value !== false) {
                    const offsets = SILVIA_HAND_OFFSETS[this.facing]
                    casts.push({
                        at: Math.round(elapsed),
                        facing: this.facing,
                        animation: this.anims.currentAnim?.key,
                        frameRate: this.anims.frameRate,
                        frames: this.anims.currentAnim?.frames.length,
                        repeat: this.anims.repeat,
                        frame: this.frame.name,
                        starts,
                        expected: [offsets[-1], offsets[1]].map(({ x, y }) => ({ dx: x, dy: y })),
                        pulled: 0,
                    })
                }
                return value
            } finally {
                add.zone = zone
            }
        }
        unit.pullTargetToFront = function (...args) {
            if (casts.length) casts.at(-1).pulled++
            return pull.apply(this, args)
        }
        game.loop.sleep()
        let time = scene.time.now
        try {
            scene.requestStartRound()
            const completedVariants = () => new Set(attacks.filter((attack) => attack.status === "completed").map((attack) => attack.variant))
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            const enough = () => casts.length >= 2 && casts.some((entry) => entry.pulled > 0)
            for (let step = 0; step < 60 * 60 && (completedVariants().size < 2 || !enough()) && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                // A cast every few seconds once both strikes were seen, so the fight shows the chains too.
                if (completedVariants().size === 2 && step % 120 === 0 && !unit.casting) unit.gainMana(unit.maxMana)
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
                if (!unit.active || !unit.body) break
                const scale = unit.scaleX
                bodyRelative.add(`${(Math.round((unit.body.x - (unit.x - unit.displayOriginX * scale)) * 100) / 100 + 0).toFixed(2)},${(Math.round((unit.body.y - (unit.y - unit.displayOriginY * scale)) * 100) / 100 + 0).toFixed(2)},${unit.originX},${unit.originY}`)
                bodySizes.add(`${unit.body.sourceWidth}x${unit.body.sourceHeight}`)
            }
            finish("open")
            return {
                state: scene.state,
                elapsedMs: Math.round(elapsed),
                attacks: attacks.map(({ target, ...attack }) => ({ ...attack, target: target?.name })),
                casts,
                bodyRelative: [...bodyRelative],
                bodySizes: [...bodySizes],
            }
        } finally {
            unit.off("animationstart", onStart)
            unit.off("animationcomplete", onComplete)
            unit.off("animationstop", onStop)
            unit.landAttack = land
            unit.castAbility = cast
            unit.pullTargetToFront = pull
            game.loop.wake()
        }
    })
    await shot("battle-silvia")
    return result
}

/**
 * The Chains of the Matriarch against one isolated enemy, in an active round on a fixed 60 FPS clock,
 * through the class's own ability path. Records where the chains start, every stroke the FX draws
 * (the points handed to the graphic, per step), the hit on the target (health before and after, the
 * label and the damage text placed over it) and where the pull leaves the target.
 */
async function checkChainsIsolated() {
    const result = await page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const { SILVIA_HAND_OFFSETS, getSilviaPullDestination } = await import("/src/game/creature/classes/SilviaChains.ts")
        const game = window.gri76Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const unit = CharacterRegistry.create("silvia", scene, "gri76-isolated")
        players.add(unit)
        unit.refreshStats()
        unit.body.reset(width * 0.4, height * 0.6)
        unit.updateDepth()
        const target = MonsterRegistry.create("skeleton", scene)
        enemies.add(target)
        target.refreshStats()
        target.body.reset(width * 0.4 + 150, height * 0.6)
        target.updateDepth()
        const round = (value) => Math.round(value * 10) / 10

        // Damage texts are pooled containers placed with `setPosition` (`showDamageText`): recorded while
        // the target takes damage, as in the GRI-74 evidence.
        const probe = scene.add.container(0, 0)
        const containerProto = Object.getPrototypeOf(probe)
        probe.destroy()
        const realSetPosition = containerProto.setPosition
        let capturing = null
        containerProto.setPosition = function (x, y, ...rest) {
            const value = realSetPosition.call(this, x, y, ...rest)
            const front = this.list?.at?.(-1)
            if (capturing && front && typeof front.text === "string") capturing.texts.push({ text: front.text, x: round(x), y: round(y) })
            return value
        }
        const hits = []
        const takeDamage = target.takeDamage
        target.takeDamage = function (damage, source, type, crit, emit, label, ...rest) {
            const before = this.health
            const at = { x: round(this.x), y: round(this.y) }
            capturing = { texts: [] }
            const seen = capturing
            try {
                return takeDamage.call(this, damage, source, type, crit, emit, label, ...rest)
            } finally {
                capturing = null
                if (source === unit) hits.push({ label: label ?? null, type, healthBefore: Math.round(before), healthAfter: Math.round(this.health), at, texts: seen.texts })
            }
        }
        // The strokes the Graphics of the chains really emits: the path built with beginPath/moveTo/lineTo
        // counts only when `strokePath` runs on it. The Graphics is the one the cast creates.
        const strokes = []
        let step = 0
        const add = scene.add
        const graphics = add.graphics
        let chainGraphic = null
        add.graphics = function (...args) {
            const graphic = graphics.apply(this, args)
            if (unit.casting && !chainGraphic) {
                chainGraphic = graphic
                let path = []
                const { beginPath, moveTo, lineTo, strokePath } = graphic
                graphic.beginPath = function (...rest) {
                    path = []
                    return beginPath.apply(this, rest)
                }
                graphic.moveTo = function (x, y, ...rest) {
                    path = [{ x: round(x), y: round(y) }]
                    return moveTo.call(this, x, y, ...rest)
                }
                graphic.lineTo = function (x, y, ...rest) {
                    path.push({ x: round(x), y: round(y) })
                    return lineTo.call(this, x, y, ...rest)
                }
                graphic.strokePath = function (...rest) {
                    const value = strokePath.apply(this, rest)
                    if (path.length > 1) strokes.push({ step, anchor: { x: round(target.x), y: round(target.y - 18) }, points: path })
                    return value
                }
            }
            return graphic
        }
        // The pull tween on the target (the only thing allowed to move it once it is held in place).
        const tweens = scene.tweens
        const addTween = tweens.add
        const pullTweens = []
        tweens.add = function (config, ...rest) {
            const tween = addTween.call(this, config, ...rest)
            if (config?.targets === target && typeof config.x === "number" && typeof config.y === "number") {
                const entry = { step, to: { x: round(config.x), y: round(config.y) }, duration: config.duration, ended: null }
                pullTweens.push(entry)
                tween.on("stop", () => (entry.ended ??= "stop"))
                tween.on("complete", () => (entry.ended ??= "complete"))
            }
            return tween
        }
        const zone = add.zone
        const starts = []
        add.zone = function (x, y, ...rest) {
            if (unit.casting) starts.push({ x: round(x), y: round(y) })
            return zone.call(this, x, y, ...rest)
        }
        const tick = 1000 / 60
        game.loop.sleep()
        let time = scene.time.now
        const advance = () => {
            unit.health = unit.maxHealth
            target.health = target.maxHealth
            time += tick
            step++
            game.headlessStep(time, tick)
        }
        try {
            scene.requestStartRound()
            for (let wait = 0; wait < 120 && scene.state !== "fighting"; wait++) advance()
            const state = scene.state
            // Neither creature may walk on its own while the pull is measured: the round start cleared
            // `moveLocked`, so it is set now. Only the pull tween can move the target from here on.
            for (const creature of [unit, target]) {
                creature.stopMoving()
                creature.moveLocked = true
            }
            const before = { x: round(target.x), y: round(target.y) }
            const castAt = step
            const cast = unit.castAbility()
            const facing = unit.facing
            const castFrom = { x: round(unit.x), y: round(unit.y) }
            let hitStep
            let beforeHit = before
            let drift = 0
            let destination = null
            for (let wait = 0; wait < 400; wait++) {
                const held = { x: round(target.x), y: round(target.y) }
                // The tween manager runs on the wall clock (not on the stepped game time), so once the
                // pull starts every step also lets a real frame pass, until the tween ends.
                if (pullTweens.length) await new Promise((resolve) => setTimeout(resolve, tick))
                advance()
                if (hitStep === undefined && hits.some((hit) => hit.label === unit.abilityName)) {
                    hitStep = step
                    beforeHit = held
                    destination = getSilviaPullDestination({ x: unit.x, y: unit.y }, held, unit.facing)
                    destination = { x: round(destination.x), y: round(destination.y) }
                }
                if (hitStep === undefined) drift = Math.max(drift, Math.hypot(target.x - before.x, target.y - before.y))
                if (hitStep !== undefined && pullTweens.length && pullTweens.every((entry) => entry.ended)) break
                // No pull started within half a second of the hit: nothing else will move the held target.
                if (hitStep !== undefined && !pullTweens.length && step - hitStep > 30) break
            }
            return {
                state,
                cast: cast !== false,
                abilityName: unit.abilityName,
                facing,
                castFrom,
                expectedStarts: [-1, 1].map((side) => ({ x: round(castFrom.x + SILVIA_HAND_OFFSETS[facing][side].x), y: round(castFrom.y + SILVIA_HAND_OFFSETS[facing][side].y) })),
                starts,
                castAt,
                hitStep: hitStep ?? null,
                hits,
                strokes,
                targetBefore: before,
                targetBeforeHit: beforeHit,
                driftBeforeHit: round(drift),
                pullDestination: destination,
                pullTweens,
                targetAfter: { x: round(target.x), y: round(target.y) },
                silviaAt: { x: round(unit.x), y: round(unit.y) },
            }
        } finally {
            containerProto.setPosition = realSetPosition
            target.takeDamage = takeDamage
            tweens.add = addTween
            add.graphics = graphics
            add.zone = zone
            game.loop.wake()
        }
    })
    await shot("chains-isolated")
    return result
}

/**
 * Asserts the isolated chains: the cast in an active round, both chains from the class points, a
 * continuous stroke from each launch point growing toward the target, one hit of the ability with
 * its damage text over the target, and the pull bringing the target closer. Returns the summary
 * kept in the evidence (the raw strokes are long).
 */
function summarizeChains(chains) {
    const label = (text) => `${text}: ${JSON.stringify({ ...chains, strokes: chains.strokes.length })}`
    assert.equal(chains.state, "fighting", label("not in an active round"))
    assert(chains.cast, label("the ability did not cast"))
    assert.deepEqual(chains.starts, chains.expectedStarts, label("chains not launched from the class points"))
    // Strokes: every one starts on a launch point and is continuous (no jump between its points).
    assert(chains.strokes.length >= 6, label("too few strokes drawn"))
    const heads = new Map()
    for (const stroke of chains.strokes) {
        const [first] = stroke.points
        const start = chains.starts.find((point) => Math.hypot(point.x - first.x, point.y - first.y) <= 0.5)
        assert(start, label(`stroke at step ${stroke.step} does not start on a launch point: ${JSON.stringify(first)}`))
        for (let index = 1; index < stroke.points.length; index++) {
            const [a, b] = [stroke.points[index - 1], stroke.points[index]]
            assert(Math.hypot(b.x - a.x, b.y - a.y) <= 16, label(`stroke at step ${stroke.step} jumps between ${JSON.stringify(a)} and ${JSON.stringify(b)}`))
        }
        const head = stroke.points.at(-1)
        const key = `${start.x},${start.y}`
        const distances = heads.get(key) ?? []
        distances.push(Math.hypot(head.x - stroke.anchor.x, head.y - stroke.anchor.y))
        heads.set(key, distances)
    }
    assert.equal(heads.size, 2, label("not both chains were drawn"))
    const reach = [...heads.entries()].map(([start, distances]) => ({ start, first: Math.round(distances[0]), last: Math.round(distances.at(-1)), strokes: distances.length }))
    for (const chain of reach) assert(chain.last < chain.first / 2, label(`chain from ${chain.start} did not grow toward the target: ${JSON.stringify(chain)}`))
    // The hit: one hit of the ability, the target loses health and its damage text appears over it.
    const abilityHits = chains.hits.filter((hit) => hit.label === chains.abilityName)
    assert.equal(abilityHits.length, 1, label("the chains did not hit exactly once"))
    const [hit] = abilityHits
    assert.equal(hit.type, "dark", label("the chains did not deal dark damage"))
    const lost = hit.healthBefore - hit.healthAfter
    assert(lost > 0, label("the target lost no health"))
    assert.equal(hit.texts.length, 1, label("no single damage text on the hit"))
    assert(Math.abs(Number(hit.texts[0].text) - lost) <= 1, label("the damage text does not match the health lost"))
    assert(Math.abs(hit.texts[0].x - hit.at.x) <= 4 && hit.texts[0].y < hit.at.y, label("the damage text is not over the target"))
    // The pull: the target is held in place (no walking), so until the hit it never moves; the pull
    // tween then takes it from where it stood to the destination in front of Silvia, and only it does.
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
    assert(chains.driftBeforeHit <= 0.5, label("the held target moved before the hit"))
    assert.equal(chains.pullTweens.length, 1, label("no single pull tween on the target"))
    assert.deepEqual(chains.pullTweens[0].to, chains.pullDestination, label("the pull tween does not go to the expected destination"))
    assert.equal(chains.pullTweens[0].ended, "complete", label("the pull tween did not complete"))
    assert(distance(chains.targetAfter, chains.pullDestination) <= 1, label("the target did not end on the pull destination"))
    assert(distance(chains.targetBeforeHit, chains.pullDestination) > 20, label("the destination is where the target already stood"))
    return {
        state: chains.state,
        facing: chains.facing,
        starts: chains.starts,
        expectedStarts: chains.expectedStarts,
        strokes: chains.strokes.length,
        reach,
        hitAfterSteps: chains.hitStep - chains.castAt,
        hit: { ...hit, lost },
        pull: {
            before: Math.round(distance(chains.targetBefore, chains.castFrom)),
            after: Math.round(distance(chains.targetAfter, chains.silviaAt)),
            driftBeforeHit: chains.driftBeforeHit,
            from: chains.targetBeforeHit,
            destination: chains.pullDestination,
            end: chains.targetAfter,
        },
    }
}

/**
 * Both basic attacks against one isolated, held enemy in an active round on a fixed 60 FPS clock,
 * through the real attack path (animation frame -> landAttack -> takeDamage). Every step records the
 * target's health and Silvia's animation frame, every hit the frame it landed on and the damage text
 * placed over the target. The target's health is only restored between the two attacks.
 */
async function checkBasicAttacksIsolated() {
    const result = await page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri76Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const unit = CharacterRegistry.create("silvia", scene, "gri76-basic")
        players.add(unit)
        unit.refreshStats()
        unit.body.reset(width * 0.4, height * 0.6)
        const target = MonsterRegistry.create("skeleton", scene)
        enemies.add(target)
        target.refreshStats()
        target.body.reset(width * 0.4 + 30, height * 0.6)
        const round = (value) => Math.round(value * 10) / 10
        const probe = scene.add.container(0, 0)
        const containerProto = Object.getPrototypeOf(probe)
        probe.destroy()
        const realSetPosition = containerProto.setPosition
        let capturing = null
        containerProto.setPosition = function (x, y, ...rest) {
            const value = realSetPosition.call(this, x, y, ...rest)
            const front = this.list?.at?.(-1)
            if (capturing && front && typeof front.text === "string") capturing.texts.push({ text: front.text, x: round(x), y: round(y) })
            return value
        }
        const attacks = []
        let current = null
        const takeDamage = target.takeDamage
        target.takeDamage = function (damage, source, type, crit, emit, label, ...rest) {
            const before = this.health
            const at = { x: round(this.x), y: round(this.y) }
            capturing = { texts: [] }
            const seen = capturing
            try {
                return takeDamage.call(this, damage, source, type, crit, emit, label, ...rest)
            } finally {
                capturing = null
                if (source === unit && current) current.hits.push({ frame: unit.anims.currentFrame?.index ?? null, healthBefore: Math.round(before), healthAfter: Math.round(this.health), at, texts: seen.texts })
            }
        }
        const tick = 1000 / 60
        game.loop.sleep()
        let time = scene.time.now
        const advance = () => {
            time += tick
            game.headlessStep(time, tick)
        }
        try {
            scene.requestStartRound()
            for (let wait = 0; wait < 120 && scene.state !== "fighting"; wait++) advance()
            const state = scene.state
            // The round start places both on the board: the target is put right in front of her, in
            // reach of her strikes, and both are held there.
            target.body.reset(unit.x, unit.y - 30)
            for (const creature of [unit, target]) {
                creature.stopMoving()
                creature.moveLocked = true
            }
            // The skeleton may strike back; it must not take Silvia out, and she never casts here.
            target.attackLocked = true
            for (let wait = 0; wait < 900 && attacks.filter((attack) => attack.done).length < 2; wait++) {
                unit.health = unit.maxHealth
                unit.mana = 0
                if (unit.attacking && !current) {
                    target.health = target.maxHealth
                    const key = unit.anims.currentAnim?.key ?? ""
                    const variant = key.includes("attacking2") ? "attacking2" : "attacking1"
                    current = { key, variant, impact: unit.getAttackAnimationImpactFrame(variant), hits: [], healthByFrame: [], done: false }
                    attacks.push(current)
                }
                if (current) current.healthByFrame.push({ frame: unit.anims.currentFrame?.index ?? null, health: Math.round(target.health) })
                advance()
                if (current && !unit.attacking) {
                    current.healthByFrame.push({ frame: null, health: Math.round(target.health) })
                    current.done = true
                    current = null
                }
            }
            return { state, attacks }
        } finally {
            containerProto.setPosition = realSetPosition
            target.takeDamage = takeDamage
            game.loop.wake()
        }
    })
    await shot("attacks-isolated")
    return result
}

/**
 * Asserts both isolated basic attacks: each one lands exactly once, on its configured impact frame;
 * the target's health is unchanged on every frame before it, drops on that frame and stays there
 * until the attack ends; a single damage text with the health lost appears over the target.
 */
function summarizeBasicAttacks(result) {
    const label = (text) => `${text}: ${JSON.stringify(result)}`
    assert.equal(result.state, "fighting", label("not in an active round"))
    const done = result.attacks.filter((attack) => attack.done)
    assert.deepEqual([...new Set(done.map((attack) => attack.variant))].sort(), ["attacking1", "attacking2"], label("both attacks did not complete"))
    return done.map((attack) => {
        assert.equal(attack.hits.length, 1, label(`${attack.key}: not exactly one hit`))
        const [hit] = attack.hits
        assert.equal(hit.frame, attack.impact, label(`${attack.key}: hit on frame ${hit.frame}, impact is ${attack.impact}`))
        const lost = hit.healthBefore - hit.healthAfter
        assert(lost > 0, label(`${attack.key}: the target lost no health`))
        const start = attack.healthByFrame[0].health
        const before = attack.healthByFrame.filter((entry) => entry.frame !== null && entry.frame < attack.impact)
        const after = attack.healthByFrame.slice(attack.healthByFrame.findIndex((entry) => entry.frame !== null && entry.frame > attack.impact))
        assert(before.length > 0 && before.every((entry) => entry.health === start), label(`${attack.key}: health changed before the impact frame`))
        assert(after.length > 0 && after.every((entry) => entry.health === hit.healthAfter), label(`${attack.key}: health changed after the impact`))
        assert.equal(hit.texts.length, 1, label(`${attack.key}: no single damage text`))
        assert(Math.abs(Number(hit.texts[0].text) - lost) <= 1, label(`${attack.key}: the damage text does not match the health lost`))
        assert(Math.abs(hit.texts[0].x - hit.at.x) <= 4 && hit.texts[0].y < hit.at.y, label(`${attack.key}: the damage text is not over the target`))
        return { key: attack.key, impact: attack.impact, hitFrame: hit.frame, stepsBeforeImpact: before.length, healthBefore: start, healthAfter: hit.healthAfter, lost, text: hit.texts[0].text }
    })
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/silvia${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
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
    await page.getByLabel("silvia (SVG)", { exact: true }).click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

const snapshot = () =>
    page.evaluate(() => {
        const game = window.gri76Game
        const scene = game.scene.getScene("Game")
        const source = game.textures.get("silvia").source[0]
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
            silviaTexture: `${source.width}x${source.height}`,
            legacyChoice: localStorage.getItem("legacy-creature-visuals"),
        }
    })

try {
    console.log("Preview")
    evidence.preview = await checkPreview()
    console.log("Load, combat and chains")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() =>
        localStorage.setItem("gamerecords", JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: "silvia", id: "gri76-record", level: 1, items: [] }], traits: [] }]))
    )
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    evidence.load = await probeLoad()
    evidence.loadRows = await loadRows(evidence.load)
    assert.equal(evidence.load.atlas.pages.length, 1)
    assert.equal(evidence.load.legacy.pages.length, 1)
    evidence.battle = await prepareBattle()
    assert.deepEqual(evidence.battle.resources, [1, 20])
    assert.equal(evidence.battle.frame, "idle_down_0")
    evidence.attacks = await checkAttacks()
    for (const attack of evidence.attacks.results) assert.deepEqual(attack.hits, [attack.expected], `${attack.variant} hits ${attack.hits}`)
    evidence.fight = await checkMixedFight()
    const { fight } = evidence
    for (const variant of ["attacking1", "attacking2"]) {
        assert(fight.attacks.some((attack) => attack.variant === variant && attack.status === "completed"), `no completed ${variant} in the fight`)
    }
    for (const attack of fight.attacks) {
        if (attack.status === "completed") {
            assert.deepEqual(attack.impacts, [attack.configuredImpact], `${attack.key}: impacts ${attack.impacts}`)
        } else if (attack.status === "interrupted") {
            assert(attack.impacts.length <= 1, `${attack.key}: impacts ${attack.impacts}`)
            if (attack.impacts.length === 0) assert(attack.legitimate, `${attack.key} interrupted before its impact by ${attack.by}: ${JSON.stringify(attack)}`)
        }
    }
    fight.summary = Object.fromEntries(
        ["attacking1", "attacking2"].map((variant) => {
            const of = fight.attacks.filter((attack) => attack.variant === variant)
            return [variant, { completed: of.filter((attack) => attack.status === "completed").length, interrupted: of.filter((attack) => attack.status === "interrupted").length }]
        })
    )
    delete fight.attacks
    // Chains of the Matriarch: the casting loop at the class rate, both chains from the hand points.
    assert(fight.casts.length >= 2, `Silvia cast ${fight.casts.length} times in the fight`)
    assert(fight.casts.some((entry) => entry.pulled > 0), "no chain pulled its target")
    for (const entry of fight.casts) {
        const label = `cast at ${entry.at} ms: ${JSON.stringify(entry)}`
        assert.equal(entry.animation, `silvia-casting-${entry.facing}`, label)
        assert.equal(entry.frameRate, 12, label)
        assert.equal(entry.frames, 7, label)
        assert.equal(entry.repeat, -1, label)
        assert.deepEqual(entry.starts, entry.expected, label)
        assert(/^casting_/.test(entry.frame), label)
    }
    // Every step of the fight: no body offset against the sprite, origin on the feet and the 64x64 body.
    assert.deepEqual(fight.bodyRelative, ["0.00,0.00,0.5,0.75"], `body moved relative to the sprite: ${JSON.stringify(fight.bodyRelative)}`)
    assert.deepEqual(fight.bodySizes, [EXPECTED_SILVIA_BODY.split(",")[2]])

    console.log("Chains against an isolated target")
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    evidence.chains = summarizeChains(await checkChainsIsolated())

    console.log("Basic attacks against an isolated target")
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    evidence.basicAttacks = summarizeBasicAttacks(await checkBasicAttacksIsolated())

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
    assert.equal(legacy.silviaTexture, "576x1280")
    assert.equal(back.silviaTexture, before.silviaTexture)
    evidence.reversal = {
        textures: { before: before.silviaTexture, legacy: legacy.silviaTexture, back: back.silviaTexture },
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
    writeFileSync(join(out, "silvia-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
