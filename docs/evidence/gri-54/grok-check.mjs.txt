// GRI-54 evidence: Grok on his rig atlas. Adapted from the GRI-63 script (Rukia), itself from GRI-36, GRI-38 and GRI-87.
// Runs against the Vite dev server of this checkout and uses the real preview manifest, Phaser
// loaders, game registries, round flow and debug menu. Writes grok-check.json and PNG captures.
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
    Object.defineProperty(window, "gri54Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

/** Grok's Arcade body against his sprite: no offset and the 64x64 frame (offset x, offset y, source size). */
const EXPECTED_GROK_BODY = "0.00,0.00,64x64"

const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // Copy the canvas right after Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const game = window.gri54Game
                game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
            })
    )
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) =>
    page.waitForFunction((scale) => {
        const scene = window.gri54Game?.scene.getScenes(true)[0]
        return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
    }, zoom)
const previewSprites = () =>
    page.evaluate(() =>
        window.gri54Game.scene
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
    const atlas = await (await fetch(new URL("assets/spritesheets/characters/grok-rig.json", base))).json()
    const atlasImpact = Object.fromEntries(Object.entries(atlas.clips).filter(([, clip]) => clip.impactFrame).map(([name, clip]) => [name, clip.impactFrame]))

    await page.setViewportSize({ width: 2600, height: 2000 })
    await page.goto(new URL("preview/creature-grok", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present), "preview sprites not aligned and paused on frame 1")
    await canvasShot("preview-grok-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2), "stepping did not move the paused animations")
    await button("2x").click()
    await waitPreview(2)
    await button("Alinhar no início").click()
    await canvasShot("preview-grok-2x")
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
    await canvasShot("preview-grok-impact")

    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    await canvasShot("preview-pilotos-1x")
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    const grokPilot = pilots.filter(({ texture }) => texture.endsWith("-grok"))
    assert.equal(grokPilot.length, 20)
    await canvasShot("preview-pilotos-impact")
    await button("2x").click()
    await waitPreview(2)
    await button("Ir ao impacto").click()
    await canvasShot("preview-pilotos-2x")
    await page.setViewportSize({ width: 1760, height: 1080 })
    return {
        grok: { legacy: legacy.length, atlas: rig.length, legacyOnImpact, atlasOnImpact, atlasImpact },
        pilots: { sprites: pilots.length, grok: grokPilot.length, textures: [...new Set(pilots.map(({ texture }) => texture))].sort() },
    }
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri54Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

/** Loads each visual in a probe scene (cache-busting URLs): one row per visual, in the format of the load-times.json sources. */
async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri54Game
        // Rows in the format of docs/evidence/gri-36/load-times.json sources (`<file>#load`): one per
        // visual, with the bytes the dev server served for its files, hashed like the committed ones.
        const results = []
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            const urls = new Set()
            let pages
            for (let sample = 0; sample < 7; sample++) {
                const prefix = `gri54-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap = (method) => (key, ...args) => {
                    if (method !== "json") textures.add(`${prefix}:${key}`)
                    for (const value of args) if (typeof value === "string" && value.includes("spritesheets/")) urls.add(value.split("?")[0])
                    scene.load[method](`${prefix}:${key}`, ...args.map((value) => typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value))
                }
                const visual = migratedCreatureVisual("grok", new Set(mode === "legacy" ? ["grok"] : []))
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
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:grok-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:grok-atlas-data`)
                game.scene.remove(prefix)
            }
            const files = {}
            for (const url of [...urls].sort()) {
                const bytes = await (await fetch(`/assets/${url}`, { cache: "no-store" })).arrayBuffer()
                const digest = await crypto.subtle.digest("SHA-256", bytes)
                files[url] = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
            }
            results.push({ creature: "grok", visual: mode, samples, medianMs: [...samples].sort((a, b) => a - b)[3], pages, files })
        }
        return results
    })
}

/** Grok x2 next to a migrated character and a legacy one, against migrated and legacy monsters. */
async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri54Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri54-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const grok = add("grok", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "grok").length
        const animationCount = () => [...game.anims.anims.keys()].filter((key) => key.startsWith("grok-")).length
        const resources = [textureCount(), animationCount()]
        add("grok", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Grok added resources")
        add("iago", 2)
        add("statikk", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
            unit.updateDepth()
        }
        window.gri54Grok = grok
        const source = game.textures.get("grok").source[0]
        return { resources, frame: grok.frame.name, texture: { width: source.width, height: source.height } }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri54Grok
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri54Game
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
 * Each strike in a running round with the real `landAttack` (nothing replaced): the other units keep
 * updating but cannot attack or cast, so the only damage the target takes is Grok's. Every frame of
 * the attack records the target's health; the drop must come once, on the impact frame, and bring
 * the damage text over the target and the hit FX on the target (`Game.onHitFx` with the target, and
 * the blood burst the shared particle pool emits for a normal hit: style, position handed to the
 * emitter and particle count). The wrappers only record and call through.
 */
async function checkStrikes() {
    const result = await page.evaluate(() => {
        const game = window.gri54Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri54Grok
        if (scene.state !== "fighting") throw new Error(`Strike check needs a running round, got ${scene.state}`)
        const tick = 1000 / 60
        const target = scene.enemyTeam.getChildren().find((enemy) => enemy.active)
        const others = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].filter((creature) => creature !== unit)
        const locks = others.map((creature) => [creature, creature.attackLocked, creature.manaLocked])
        for (const creature of others) {
            creature.attackLocked = true
            creature.manaLocked = true
            // An attack already running would still land: end it.
            creature.anims?.stop()
            creature.attacking = false
        }
        const variantFor = unit.getAttackingAnimation
        const hitFx = scene.onHitFx
        const fx = []
        scene.onHitFx = function (type, x, y, victim) {
            fx.push({ type, onTarget: victim === target, x: victim?.x ?? x, y: victim?.y ?? y })
            return hitFx.call(this, type, x, y, victim)
        }
        // What reaches the emitter: the pool's `burst` receives the style and the position it explodes at.
        const pool = scene.particleBursts
        if (!pool) throw new Error("The Game scene has no shared particle burst pool")
        const burst = pool.burst
        const blood = []
        pool.burst = function (style, x, y, baseCount) {
            const count = burst.call(this, style, x, y, baseCount)
            blood.push({ style, x, y, count })
            return count
        }
        const damageTexts = () => scene.children.list.filter((object) => object.front && object.visible)
        game.loop.sleep()
        let time = scene.time.now
        const results = []
        try {
            for (const variant of ["attacking1", "attacking2"]) {
                unit.getAttackingAnimation = () => variant
                // End the attack the fight left running first: its cleanup would clear the new one.
                unit.anims.stop()
                unit.attacking = false
                unit.target = target
                target.health = target.maxHealth
                const drops = []
                const takeDamage = target.takeDamage
                const taken = []
                target.takeDamage = function (damage, attacker, ...rest) {
                    const dealt = takeDamage.call(this, damage, attacker, ...rest)
                    taken.push({ by: attacker === unit ? "grok" : attacker?.name, damage: Math.round(damage), dealt: Math.round(dealt ?? 0), state: scene.state })
                    return dealt
                }
                unit.startAttack()
                const started = { attacking: unit.attacking, casting: unit.casting, attackLocked: unit.attackLocked, frozen: unit.frozen, targetActive: target.active }
                const startHealth = target.health
                let steps = 0
                for (let step = 0; step < 600 && unit.attacking; step++) {
                    steps++
                    const health = target.health
                    const shown = new Set(damageTexts())
                    const fxBefore = fx.length
                    const bloodBefore = blood.length
                    time += tick
                    game.headlessStep(time, tick)
                    if (target.health < health) {
                        const texts = damageTexts()
                            .filter((entry) => !shown.has(entry))
                            .map((entry) => ({ text: entry.front.text, dx: Math.round(entry.x - target.x), dy: Math.round(entry.y - target.y) }))
                        drops.push({
                            frame: unit.anims.currentFrame?.index,
                            damage: Math.round((health - target.health) * 100) / 100,
                            texts,
                            fx: fx.slice(fxBefore).map(({ x, y, ...hit }) => ({ ...hit, dx: Math.round(x - target.x), dy: Math.round(y - target.y) })),
                            blood: blood.slice(bloodBefore).map(({ style, x, y, count }) => ({ style, dx: Math.round(x - target.x), dy: Math.round(y - target.y), count })),
                        })
                    }
                }
                delete target.takeDamage
                results.push({ variant, target: target.name, expected: unit.getAttackAnimationImpactFrame(variant), started, steps, taken, startHealth: Math.round(startHealth), endHealth: Math.round(target.health), drops })
            }
        } finally {
            unit.getAttackingAnimation = variantFor
            scene.onHitFx = hitFx
            delete pool.burst
            for (const [creature, attackLocked, manaLocked] of locks) {
                creature.attackLocked = attackLocked
                creature.manaLocked = manaLocked
            }
            game.loop.wake()
        }
        return results
    })
    return result
}

/**
 * Berserker on the atlas: Grok at full health has no tint; once his health falls under the
 * class threshold his `update` tints the atlas sprite red. The texture, frame size, origin and body
 * stay those of the atlas, and a capture shows the red Grok next to the other units.
 */
async function checkBerserker() {
    const result = await page.evaluate(() => {
        const game = window.gri54Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri54Grok
        const tick = 1000 / 60
        const read = () => ({
            tinted: unit.isTinted,
            tint: unit.tintTopLeft,
            texture: unit.texture.key,
            frame: `${unit.frame.realWidth}x${unit.frame.realHeight}`,
            origin: [unit.originX, unit.originY],
            body: `${unit.body.sourceWidth}x${unit.body.sourceHeight}`,
        })
        game.loop.sleep()
        let time = scene.time.now
        try {
            unit.health = unit.maxHealth
            time += tick
            game.headlessStep(time, tick)
            const healthy = read()
            unit.health = Math.max(1, Math.round(unit.maxHealth * 0.1))
            time += tick
            game.headlessStep(time, tick)
            const berserk = read()
            return { healthy, berserk, attackSpeedMultiplier: unit.missingHealthMultiplier }
        } finally {
            game.loop.wake()
        }
    })
    await page.evaluate(
        () =>
            new Promise((resolve) => {
                window.gri54Game.events.once("postrender", () => resolve(true))
            })
    )
    await shot("berserker-tint")
    // Close-up of the tinted Grok on the arena (screen pixels around his sprite).
    const clip = await page.evaluate(() => {
        const unit = window.gri54Grok
        const canvas = window.gri54Game.canvas.getBoundingClientRect()
        const scale = canvas.width / window.gri54Game.scale.width
        const camera = unit.scene.cameras.main
        const x = canvas.left + (unit.x - camera.scrollX) * camera.zoom * scale
        const y = canvas.top + (unit.y - camera.scrollY) * camera.zoom * scale
        const size = 160 * camera.zoom * scale
        return { x: Math.max(0, x - size / 2), y: Math.max(0, y - size * 0.6), width: size, height: size }
    })
    await page.screenshot({ path: join(out, "berserker-tint-closeup.png"), clip })
    return result
}

async function checkMixedFight() {
    const result = await page.evaluate(() => {
        const game = window.gri54Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri54Grok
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
            const completedVariants = () => new Set(attacks.filter((attack) => attack.status === "completed").map((attack) => attack.variant))
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            // Depth against the grid row at every step, as GRI-36 checks the pilots: the row at the
            // end of the step, or the one Grok started it on while crossing a row boundary
            // (`updateDepth` runs during the step). Row 0 is a real row, as in `Creature.updateDepth`:
            // only a point off the grid (`row === undefined`) keeps the last depth and is counted
            // apart. The crossing step alone cannot prove the new depth (it also accepts the row he
            // left), so the fight runs until a later step starts and ends on the new row with the
            // depth of that row (`confirmedAfterChange`).
            const depth = { samples: 0, gridRow: 0, notUpdatedByGame: 0, rows: new Set(), rowChanges: 0, confirmedAfterChange: [], mismatches: [] }
            let lastRow
            let leftRow
            for (let step = 0; step < 60 * 60 && (completedVariants().size < 2 || depth.confirmedAfterChange.length < 1) && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                const rowBefore = scene.grid.worldToCell(unit.x, unit.y)?.row
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
                if (!unit.active || !unit.body) break
                const row = scene.grid.worldToCell(unit.x, unit.y)?.row
                if (row === undefined) depth.notUpdatedByGame += 1
                else {
                    depth.samples += 1
                    depth.rows.add(row)
                    if (lastRow !== undefined && row !== lastRow) {
                        depth.rowChanges += 1
                        leftRow = lastRow
                    }
                    lastRow = row
                    const crossing = rowBefore !== undefined && rowBefore !== row
                    if (unit.depth === row || (crossing && unit.depth === rowBefore)) depth.gridRow += 1
                    else depth.mismatches.push({ step, row, rowBefore, depth: unit.depth, y: Math.round(unit.y) })
                    // A whole step on the new row, after the crossing: only its own depth passes.
                    if (leftRow !== undefined && rowBefore === row && row !== leftRow && unit.depth === row && depth.confirmedAfterChange.length < 5) {
                        depth.confirmedAfterChange.push({ step, from: leftRow, row, depth: unit.depth })
                    }
                }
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
                depth: { ...depth, rows: [...depth.rows].sort((a, b) => a - b), mismatches: depth.mismatches.slice(0, 10) },
            }
        } finally {
            unit.off("animationstart", onStart)
            unit.off("animationcomplete", onComplete)
            unit.off("animationstop", onStop)
            unit.landAttack = land
            unit.castAbility = cast
            game.loop.wake()
        }
    })
    await shot("battle-grok")
    return result
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/grok${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
    await portrait.waitFor()
    await portrait.evaluate((img) => img.decode())
    const result = await portrait.evaluate((img) => ({ src: img.getAttribute("src").split("?")[0], width: img.width }))
    await page.getByRole("dialog").screenshot({ path: join(out, `history-${mode}.png`) })
    await button("Fechar histórico").click()
    await button("Fechar Menu").click()
    // Wait for the menu to fade out so the next capture shows the arena.
    await button("Fechar Menu").waitFor({ state: "detached" })
    await page.waitForTimeout(500)
    return result
}

async function switchVisual() {
    await button("Open debug menu").click()
    await page.getByLabel("grok (LPC)", { exact: true }).click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

const snapshot = () =>
    page.evaluate(() => {
        const game = window.gri54Game
        const scene = game.scene.getScene("Game")
        const source = game.textures.get("grok").source[0]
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
            grokTexture: `${source.width}x${source.height}`,
            legacyChoice: localStorage.getItem("legacy-creature-visuals"),
        }
    })

try {
    console.log("Preview")
    evidence.preview = await checkPreview()
    console.log("Load, combat and Berserker")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() =>
        localStorage.setItem("gamerecords", JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: "grok", id: "gri54-record", level: 1, items: [] }], traits: [] }]))
    )
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    evidence.load = await probeLoad()
    const loadRow = (visual) => evidence.load.find((row) => row.visual === visual)
    assert.equal(loadRow("atlas").pages.length, 1)
    assert.deepEqual(Object.keys(loadRow("atlas").files), ["spritesheets/characters/grok-rig.json", "spritesheets/characters/grok-rig.png"])
    assert.equal(loadRow("legacy").pages.length, 1)
    assert.deepEqual(Object.keys(loadRow("legacy").files), ["spritesheets/characters/grok.png"])
    evidence.battle = await prepareBattle()
    assert.deepEqual(evidence.battle.resources, [1, 20])
    assert.equal(evidence.battle.frame, "idle_down_0")
    evidence.attacks = await checkAttacks()
    for (const attack of evidence.attacks.results) assert.deepEqual(attack.hits, [attack.expected], `${attack.variant} hits ${attack.hits}`)
    evidence.fight = await checkMixedFight()
    evidence.strikes = await checkStrikes()
    for (const strike of evidence.strikes) {
        assert.equal(strike.drops.length, 1, `${strike.variant}: the target lost health ${strike.drops.length} times`)
        assert.deepEqual(strike.taken.map(({ by }) => by), ["grok"], `${strike.variant}: damage from ${JSON.stringify(strike.taken)}`)
        const [drop] = strike.drops
        assert.equal(drop.frame, strike.expected, `${strike.variant}: damage on frame ${drop.frame}`)
        assert(drop.damage > 0 && strike.endHealth < strike.startHealth, `${strike.variant}: no damage`)
        // The damage text appears over the target with the damage dealt (whole number, as shown).
        assert(drop.texts.some(({ text, dx, dy }) => Math.abs(Number(text) - drop.damage) <= 1 && Math.abs(dx) <= 24 && dy <= 0 && dy >= -40), `${strike.variant}: damage text ${JSON.stringify(drop.texts)}`)
        // The hit FX is on the target: Game.onHitFx with the target, and the blood burst at its position.
        assert(drop.fx.some((hit) => hit.onTarget && hit.type === "normal" && hit.dx === 0 && hit.dy === 0), `${strike.variant}: hit FX ${JSON.stringify(drop.fx)}`)
        // One blood burst handed to the emitter at the target's position, with particles.
        assert.equal(drop.blood.length, 1, `${strike.variant}: bursts ${JSON.stringify(drop.blood)}`)
        const [burst] = drop.blood
        assert.deepEqual([burst.style, burst.dx, burst.dy], ["blood", 0, 0], `${strike.variant}: burst ${JSON.stringify(burst)}`)
        assert(burst.count > 0, `${strike.variant}: the blood burst emitted no particles`)
    }
    evidence.berserker = await checkBerserker()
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
    // Berserker is passive: `castAbility` calls (his max mana is 0) are recorded, never asserted.
    const { berserker } = evidence
    assert.equal(berserker.healthy.tinted, false, "Grok is tinted at full health")
    assert.equal(berserker.berserk.tinted, true, "Berserker did not tint the atlas sprite")
    assert.equal(berserker.berserk.tint, 0xff0000)
    for (const state of [berserker.healthy, berserker.berserk]) assert.deepEqual([state.texture, state.frame, state.origin, state.body], ["grok", "64x64", [0.5, 0.75], "64x64"])
    // Every step of the fight: no body offset against the sprite, origin on the feet and the 64x64 body.
    assert.deepEqual(fight.bodyRelative, ["0.00,0.00,0.5,0.75"], `body moved relative to the sprite: ${JSON.stringify(fight.bodyRelative)}`)
    assert.deepEqual(fight.bodySizes, [EXPECTED_GROK_BODY.split(",")[2]])
    // Every step on the grid: drawn at the depth of his grid row, across at least one row change.
    assert(fight.depth.samples > 0, "no depth sample in the fight")
    assert(fight.depth.rowChanges >= 1 && fight.depth.rows.length >= 2, `Grok never changed rows: ${JSON.stringify(fight.depth.rows)}`)
    // After the crossing, a whole step on the new row drawn at that row's depth (not the row he left).
    assert(fight.depth.confirmedAfterChange.length >= 1, "no step after the row change confirms the depth of the new row")
    for (const sample of fight.depth.confirmedAfterChange) assert(sample.depth === sample.row && sample.row !== sample.from, `bad confirmation: ${JSON.stringify(sample)}`)
    assert.equal(fight.depth.gridRow, fight.depth.samples, `drawn off his grid row: ${JSON.stringify(fight.depth.mismatches)}`)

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
    assert.equal(legacy.grokTexture, "832x3456")
    assert.equal(back.grokTexture, before.grokTexture)
    evidence.reversal = {
        textures: { before: before.grokTexture, legacy: legacy.grokTexture, back: back.grokTexture },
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
    writeFileSync(join(out, "grok-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
