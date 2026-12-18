// GRI-83 evidence: Rodolfo on his rig atlas. Adapted from the GRI-76 script (Silvia), which stays untouched.
// Runs against the Vite dev server of this checkout and uses the real preview manifest, Phaser
// loaders, game registries, round flow and debug menu. Writes rodolfo-check.json and PNG captures.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { chromium } from "playwright"

const base = process.env.GF_URL ?? "http://127.0.0.1:7183/"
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
    Object.defineProperty(window, "gri83Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // Copy the canvas right after Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const game = window.gri83Game
                game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
            })
    )
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) =>
    page.waitForFunction((scale) => {
        const scene = window.gri83Game?.scene.getScenes(true)[0]
        return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
    }, zoom)
const previewSprites = () =>
    page.evaluate(() =>
        window.gri83Game.scene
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
    const atlas = await (await fetch(new URL("assets/spritesheets/characters/rodolfo.json", base))).json()
    const atlasImpact = Object.fromEntries(
        Object.entries(atlas.clips)
            .filter(([, clip]) => clip.impactFrame)
            .map(([name, clip]) => [name, clip.impactFrame])
    )

    await page.setViewportSize({ width: 2600, height: 2000 })
    await page.goto(new URL("preview/creature-rodolfo", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(
        first.every(({ paused, index, present }) => paused && index === 1 && present),
        "preview sprites not aligned and paused on frame 1"
    )
    await canvasShot("preview-rodolfo-1x")
    await button("Próximo quadro").click()
    assert(
        (await previewSprites()).some(({ index }) => index === 2),
        "stepping did not move the paused animations"
    )
    await canvasShot("preview-rodolfo-stepped")
    await button("2x").click()
    await waitPreview(2)
    await button("Alinhar no início").click()
    await canvasShot("preview-rodolfo-2x")
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const rig = frames.filter(({ texture }) => texture.includes("atlas"))
    assert.equal(legacy.length, 20, "SVG legacy: 5 actions x 4 directions")
    assert.equal(rig.length, 20, "atlas: 5 actions x 4 directions")
    // rodolfo.svg lands attacking1 on its 5th frame and attacking2 on its 4th.
    const legacyImpact = { attacking1: 5, attacking2: 4 }
    const legacyOnImpact = legacy.filter(({ animation, index }) => isAttack(animation) && index === legacyImpact[/attacking[12]/.exec(animation)[0]]).length
    const atlasOnImpact = rig.filter(({ animation, index }) => {
        const match = /(attacking[12])[-_](up|left|down|right)/.exec(animation)
        return Boolean(match) && index === atlasImpact[`${match[1]}_${match[2]}`]
    }).length
    assert.equal(legacyOnImpact, 8)
    assert.equal(atlasOnImpact, 8)
    await canvasShot("preview-rodolfo-impact")
    await button("4x").click()
    await waitPreview(4)
    await button("Alinhar no início").click()
    await canvasShot("preview-rodolfo-4x")
    for (let i = 0; i < 3; i++) await button("Próximo quadro").click()
    await canvasShot("preview-rodolfo-casting")

    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    const rodolfoPilot = pilots.filter(({ texture }) => texture.endsWith("-rodolfo"))
    assert.equal(rodolfoPilot.length, 20)
    // The combined canvas is wider than the WebGL viewport. Locate Rodolfo by texture,
    // then center the camera on his actual column rather than assuming catalog order.
    await page.evaluate(() => {
        const scene = window.gri83Game.scene.getScenes(true)[0]
        const sprite = scene.children.list.find((obj) => obj.anims?.currentAnim && obj.texture.key.endsWith("-rodolfo"))
        scene.cameras.main.scrollX = sprite.x - scene.cameras.main.width / 2
    })
    await canvasShot("preview-pilotos-rodolfo")
    await page.setViewportSize({ width: 1760, height: 1080 })
    return {
        rodolfo: { legacy: legacy.length, atlas: rig.length, legacyOnImpact, atlasOnImpact, atlasImpact },
        pilots: { sprites: pilots.length, rodolfo: rodolfoPilot.length, textures: [...new Set(pilots.map(({ texture }) => texture))].sort() },
    }
}

/**
 * The load measurements as rows of `docs/evidence/gri-36/load-times.json` evidence: one per visual,
 * with the SHA-256 of the files served (the atlas rows name the committed PNG and JSON they measured).
 */
async function loadRows(load) {
    const sha256 = async (path) =>
        createHash("sha256")
            .update(Buffer.from(await (await fetch(new URL(`assets/${path}`, base))).arrayBuffer()))
            .digest("hex")
    const files = {
        atlas: ["spritesheets/characters/rodolfo.png", "spritesheets/characters/rodolfo.json"],
        legacy: ["spritesheets/characters/rodolfo.svg"],
    }
    const rows = []
    for (const visual of ["legacy", "atlas"]) {
        const hashes = {}
        for (const path of files[visual]) hashes[path] = await sha256(path)
        rows.push({ creature: "rodolfo", visual, medianMs: load[visual].medianMs, samples: load[visual].samples, files: hashes })
    }
    return rows
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri83Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

/** Loads each visual in a probe scene (cache-busting URLs) and measures the texture pages and the time. */
async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri83Game
        const results = {}
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            let pages
            for (let sample = 0; sample < 7; sample++) {
                const prefix = `gri83-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap =
                    (method) =>
                    (key, ...urls) => {
                        if (method !== "json") textures.add(`${prefix}:${key}`)
                        scene.load[method](
                            `${prefix}:${key}`,
                            ...urls.map((value) => (typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value))
                        )
                    }
                const visual = migratedCreatureVisual("rodolfo", new Set(mode === "legacy" ? ["rodolfo"] : []))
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
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:rodolfo-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:rodolfo-atlas-data`)
                game.scene.remove(prefix)
            }
            results[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[3], pages }
        }
        return results
    })
}

/** Rodolfo x2 next to a migrated character and a legacy one, against migrated and legacy monsters. */
async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri83Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri83-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const rodolfo = add("rodolfo", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "rodolfo").length
        const animationCount = () => [...game.anims.anims.keys()].filter((key) => key.startsWith("rodolfo-")).length
        const resources = [textureCount(), animationCount()]
        add("rodolfo", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Rodolfo added resources")
        add("iago", 2)
        add("edno", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
            unit.updateDepth()
        }
        window.gri83Rodolfo = rodolfo
        const source = game.textures.get("rodolfo").source[0]
        return { resources, frame: rodolfo.frame.name, texture: { width: source.width, height: source.height } }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri83Rodolfo
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri83Game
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
                    if (
                        x !== before.x ||
                        y !== before.y ||
                        unit.body.sourceWidth !== before.w ||
                        unit.body.sourceHeight !== before.h ||
                        unit.width !== 64 ||
                        unit.height !== 64 ||
                        unit.originX !== 0.5 ||
                        unit.originY !== 0.75 ||
                        unit.depth !== depth
                    ) {
                        throw new Error(`Geometry changed during ${variant}`)
                    }
                }
                results.push({
                    variant,
                    hits,
                    expected: unit.getAttackAnimationImpactFrame(variant),
                    durationMs: Math.round(end - start),
                    expectedMs: Math.round(1000 / unit.getAttackingSpeed()),
                })
            }
        } finally {
            unit.getAttackingAnimation = variantFor
            unit.landAttack = land
            game.loop.wake()
        }
        return { before, depth, results }
    })
}

// Drive the real animation state at fixed deltas. The player AI is idle during the isolated
// casts; a separate round below records interruptions in a mixed team.
async function spells(capture = false) {
    const { results, image } = await page.evaluate(async (capture) => {
        const { RODOLFO_OUTCOME_BANDS } = await import("/src/game/creature/classes/RodolfoDestiny.ts")
        const game = window.gri83Game
        const scene = game.scene.getScene("Game")
        const unit = scene.playerTeam.getChildren().find((u) => u.name === "rodolfo")
        const target = scene.enemyTeam.getChildren()[0]
        const original = unit.rollDestiny
        let image
        const results = []
        const dt = 1000 / 60
        let time = performance.now()
        game.loop.sleep()
        try {
            for (const [spell, { min }] of Object.entries(RODOLFO_OUTCOME_BANDS)) {
                unit.rollDestiny = () => min
                unit.target = target
                target.health = target.maxHealth
                if (unit.castAbility() === false) throw new Error(`cast failed: ${spell}`)
                const key = unit.anims.currentAnim.key
                const frames = new Set()
                let ticks = 0
                while (ticks < 90 && unit.anims.isPlaying && unit.anims.currentAnim.key === key) {
                    frames.add(unit.anims.currentFrame.index)
                    game.headlessStep((time += dt), dt)
                    ticks++
                    if (capture && spell === "water" && ticks === 14) {
                        game.step(time, 0)
                        image = game.canvas.toDataURL().split(",")[1]
                    }
                }
                results.push({ spell, key, frames: [...frames], duration: Math.round(ticks * dt) })
            }
            return { results, image }
        } finally {
            unit.rollDestiny = original
            game.loop.wake()
        }
    }, capture)
    if (image) writeFileSync(join(out, "battle-fate-sorcery.png"), Buffer.from(image, "base64"))
    return results
}

// Separate from the idle clip measurement. Only the combatants' AI and the outcome roll
// are controlled; Arcade, projectiles, Graphics, damage resolution and UI run normally.
async function activeImpacts(legacy) {
    // Fresh run in this Playwright context, after the save/reversal assertions.
    if (page.url() === "about:blank") await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate((legacy) => {
        localStorage.clear()
        if (legacy) localStorage.setItem("legacy-creature-visuals", '["rodolfo"]')
    }, legacy)
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    const { texture } = await prepareBattle()
    assert.equal(texture.width === 576, legacy)
    return page.evaluate(async () => {
        const { RODOLFO_OUTCOME_BANDS, RODOLFO_OUTCOME_NAME } = await import("/src/game/creature/classes/RodolfoDestiny.ts")
        const game = window.gri83Game
        const caster = window.gri83Rodolfo
        const scene = caster.scene
        const target = scene.enemyTeam.getChildren()[0]
        const dt = 1000 / 60
        let now = performance.now()
        const step = () => game.headlessStep((now += dt), dt)
        const results = {}
        const undo = []
        function replace(obj, key, value) {
            const descriptor = Object.getOwnPropertyDescriptor(obj, key)
            undo.push(() => (descriptor ? Object.defineProperty(obj, key, descriptor) : delete obj[key]))
            obj[key] = value
        }
        game.loop.sleep()
        try {
            for (const team of [scene.playerTeam, scene.enemyTeam]) {
                for (const unit of [...team.getChildren()]) if (unit !== caster && unit !== target) team.remove(unit, true, true)
            }
            scene.requestStartRound()
            for (const [unit, x] of [
                [caster, 300],
                [target, 468],
            ]) {
                replace(unit, "update", () => {})
                unit.body.reset(x, 384)
            }
            // Phaser tweens otherwise sample wall time instead of the simulated frame delta.
            replace(scene.tweens, "getDelta", () => dt)
            step()
            const point = (obj) => [obj.x, obj.y]
            const same = (a, b) => a?.[0] === b[0] && a?.[1] === b[1]
            for (const [spell, { min }] of Object.entries(RODOLFO_OUTCOME_BANDS)) {
                const check = (ok, message) => {
                    if (!ok) throw new Error(`${spell}: ${message}`)
                }
                check(scene.state === "fighting" && scene.enemyTeam.getChildren().length === 1, "expected one isolated enemy in combat")
                const source = point(caster),
                    destination = point(target)
                target.health = 10000 // survive even a critical hit, without a shield
                const before = target.health
                caster.target = target
                const mark = undo.length
                replace(caster, "rollDestiny", () => min)
                let tick = 0,
                    hit,
                    effect,
                    bolt,
                    charge,
                    ring
                const record = (victim, damage, type, label) => {
                    check(!hit && victim === target && label === RODOLFO_OUTCOME_NAME[spell], `unexpected damage: ${label}`)
                    const text = scene.children.list.find((o) => o.visible && o.front?.text === String(Math.round(damage)) && o.back?.text === o.front.text)
                    check(text && Math.abs(text.x - target.x) <= 2 && text.y === target.y - 18, "missing or misplaced damage text")
                    hit = {
                        tick,
                        ms: Math.round(tick * dt),
                        label,
                        type,
                        damage,
                        healthLoss: before - victim.health,
                        text: text.front.text,
                        textAt: point(text),
                    }
                }
                caster.on("dealt-damage", record)
                try {
                    const burst = scene.particleBursts.burst
                    replace(scene.particleBursts, "burst", function (style, x, y, count) {
                        if (style !== "blood") return burst.call(this, style, x, y, count)
                        // The pool creates the emitter lazily and returns the requested count, even at capacity.
                        const existing = new Set()
                        this.emitters.get(style)?.forEachAlive((particle) => existing.add(particle))
                        const requested = burst.call(this, style, x, y, count)
                        const emitter = this.emitters.get(style)
                        const aliveAfter = emitter?.getAliveParticleCount() ?? 0
                        check(aliveAfter > existing.size, "no new live blood particles")
                        const matrix = emitter.getWorldTransformMatrix()
                        const births = []
                        emitter.forEachAlive((particle) => {
                            if (!existing.has(particle)) births.push(point(matrix.transformPoint(particle.x, particle.y, {})))
                        })
                        check(births.length === aliveAfter - existing.size, "inconsistent live particle count")
                        check(births.every((at) => same(at, destination)), "blood particles spawned off target")
                        effect = { tick, style, at: births[0], aliveBefore: existing.size, aliveAfter, bornAtTarget: births.length }
                        return requested
                    })
                    const graphics = scene.add.graphics
                    replace(scene.add, "graphics", function (...args) {
                        const g = graphics.apply(this, args)
                        let start, end
                        for (const method of ["moveTo", "lineTo", "strokePath", "fillCircle", "strokeCircle"]) {
                            const original = g[method]
                            replace(g, method, function (...params) {
                                const result = original.apply(this, params)
                                if (!scene.perRoundFx.contains(g) || !g.visible) return result
                                const [x, y, radius] = params
                                const at = params.length ? point(g.getWorldTransformMatrix().transformPoint(x, y, {})) : null
                                if (method === "moveTo") start = at
                                if (method === "lineTo") end = at
                                if (method === "strokePath" && start && end) bolt ??= { tick, start, end }
                                if (method === "fillCircle" && radius > 0) charge ??= { tick, at }
                                if (method === "strokeCircle" && radius > 0) ring ??= { tick, at }
                                return result
                            })
                        }
                        return g
                    })
                    const existing = new Set(scene.children.list)
                    check(caster.castAbility() !== false, "cast rejected")
                    const projectile = scene.projectiles.getChildren().find((p) => p.owner === caster && p.active)
                    const launch = projectile && { tick, key: projectile.texture.key, at: point(projectile), velocity: point(projectile.body.velocity) }
                    if (spell === "water" || spell === "drill") {
                        check(launch?.key === (spell === "water" ? "rodolfo-water-orb" : "rodolfo-earth-drill"), "missing projectile")
                        check(projectile.visible && same(launch.at, source) && launch.velocity[0] > 0 && launch.velocity[1] === 0, "incorrect launch")
                    }
                    while (tick < 120 && (!hit || (spell === "chain" && !bolt) || (spell === "nuke" && !ring))) {
                        tick++
                        step()
                    }
                    check(scene.state === "fighting" && hit?.healthLoss > 0 && Math.abs(hit.healthLoss - hit.damage) < 1e-6, "no matching health loss")
                    if (spell === "chain" || spell === "nuke") {
                        const key = spell === "chain" ? "lightning" : "fx-firehit"
                        const sprite = scene.children.list.find((o) => !existing.has(o) && o.visible && o.texture?.key === key)
                        check(sprite, `missing ${key}`)
                        effect = { style: key, at: point(sprite) }
                        if (spell === "chain") {
                            check(
                                hit.tick === 0 && bolt?.tick <= 2 && same(bolt.start, [caster.x, caster.y - 20]) && same(bolt.end, [target.x, target.y - 14]),
                                "incorrect lightning path"
                            )
                        } else {
                            check(
                                charge?.tick <= 2 &&
                                    charge.tick < hit.tick &&
                                    ring?.tick === hit.tick &&
                                    same(charge.at, destination) &&
                                    same(ring.at, destination),
                                "incorrect detonation"
                            )
                        }
                    } else check(hit.tick > 0 && effect?.tick === hit.tick, "missing projectile impact")
                    check(same(effect.at, destination), "misplaced hit FX")
                    results[spell] = { source, destination, launch, hit, effect, bolt, ...(spell === "nuke" ? { charge, ring } : {}) }
                } finally {
                    caster.off("dealt-damage", record)
                    while (undo.length > mark) undo.pop()()
                }
                for (let i = 0; i < 130; i++) step() // clear floating numbers and piercing shots
            }
            return results
        } finally {
            while (undo.length) undo.pop()()
            game.loop.wake()
        }
    })
}

async function mixedFight() {
    const result = await page.evaluate(() => {
        const game = window.gri83Game
        const unit = window.gri83Rodolfo
        const scene = unit.scene
        const starts = new Set()
        const onStart = (anim) => starts.add(anim.key)
        unit.on("animationstart", onStart)
        game.loop.sleep()
        let time = performance.now()
        try {
            scene.requestStartRound()
            if (scene.state !== "fighting") throw new Error("round did not start")
            for (let i = 0; i < 600 && scene.state === "fighting"; i++) {
                for (const team of [scene.playerTeam, scene.enemyTeam]) for (const u of team.getChildren()) if (u.active) u.health = u.maxHealth
                game.headlessStep((time += 1000 / 60), 1000 / 60)
                if (
                    unit.body.sourceWidth !== 64 ||
                    unit.body.sourceHeight !== 64 ||
                    unit.originX !== 0.5 ||
                    unit.originY !== 0.75 ||
                    unit.body.offset.x ||
                    unit.body.offset.y
                )
                    throw new Error("body changed")
                if (i > 180 && unit.anims.currentAnim.key.includes("casting")) break
            }
            return [...starts]
        } finally {
            unit.off("animationstart", onStart)
            game.loop.wake()
        }
    })
    assert(result.some((key) => key.includes("casting")))
    await shot("battle-rodolfo")
    return result
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page
        .getByRole("dialog")
        .locator(`img[src*="/portraits/rodolfo${mode === "atlas" ? "-rig" : ""}.webp"]`)
        .first()
    await portrait.waitFor()
    const result = await portrait.evaluate(async (img) => {
        await img.decode()
        const bytes = await (await fetch(img.currentSrc, { cache: "no-store" })).arrayBuffer()
        const hash = await crypto.subtle.digest("SHA-256", bytes)
        return {
            src: img.getAttribute("src"),
            complete: img.complete,
            natural: [img.naturalWidth, img.naturalHeight],
            size: [img.width, img.height],
            sha256: Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join(""),
        }
    })
    assert(result.complete)
    assert.deepEqual(result.natural, [64, 64])
    await page.getByRole("dialog").screenshot({ path: join(out, `history-${mode}.png`) })
    await button("Fechar histórico").click()
    await button("Fechar Menu").click()
    return result
}

async function switchVisual() {
    await button("Open debug menu").click()
    await page.getByLabel("rodolfo (SVG)", { exact: true }).click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

const snapshot = () =>
    page.evaluate(() => {
        const game = window.gri83Game
        const scene = game.scene.getScene("Game")
        const source = game.textures.get("rodolfo").source[0]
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
            rodolfoTexture: `${source.width}x${source.height}`,
            legacyChoice: localStorage.getItem("legacy-creature-visuals"),
        }
    })

async function checkRun() {
    if (!process.env.SKIP_PREVIEW) evidence.preview = await checkPreview()
    console.log("Load and combat")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() =>
        localStorage.setItem(
            "gamerecords",
            JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: "rodolfo", id: "gri83-record", level: 1, items: [] }], traits: [] }])
        )
    )
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    evidence.load = await probeLoad()
    evidence.loadRows = await loadRows(evidence.load)
    evidence.measuredAt = new Date().toISOString()
    writeFileSync(join(out, "load.json"), JSON.stringify(evidence))
    assert.equal(evidence.load.atlas.pages.length, 1)
    assert.equal(evidence.load.legacy.pages.length, 1)
    evidence.battle = await prepareBattle()
    assert.deepEqual(evidence.battle.resources, [1, 20])
    assert.equal(evidence.battle.frame, "idle_down_0")
    evidence.attacks = await checkAttacks()
    for (const attack of evidence.attacks.results) assert.deepEqual(attack.hits, [attack.expected], `${attack.variant} hits ${attack.hits}`)
    evidence.fight = await mixedFight()
    console.log("Reversal and casting")
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    await prepareBattle()
    evidence.portrait = { atlas: await captureHistory("atlas") }
    const before = await snapshot()
    await shot("reversal-atlas")
    evidence.atlasCasts = await spells(true)
    await switchVisual()
    const legacy = await snapshot()
    await shot("reversal-legacy")
    evidence.portrait.legacy = await captureHistory("legacy")
    evidence.legacyCasts = await spells()
    assert.notEqual(evidence.portrait.legacy.sha256, evidence.portrait.atlas.sha256)
    await switchVisual()
    const back = await snapshot()
    evidence.portrait.back = await captureHistory("atlas")
    assert.equal(evidence.portrait.back.sha256, evidence.portrait.atlas.sha256)
    for (const [index, cast] of evidence.atlasCasts.entries()) {
        assert.match(cast.key, /^rodolfo-casting-/)
        assert.deepEqual(cast.frames, [1, 2, 3, 4, 5, 6, 7])
        assert(Math.abs(cast.duration - 500) <= 17)
        assert.equal(cast.duration, evidence.legacyCasts[index].duration)
    }
    for (const after of [legacy, back]) {
        assert.deepEqual(after.team, before.team)
        for (const key of ["floor", "gold", "lives", "bench", "store"]) assert.equal(after[key], before[key], key)
    }
    assert.equal(legacy.rodolfoTexture, "576x1280")
    assert.equal(back.rodolfoTexture, before.rodolfoTexture)
    evidence.reversal = {
        textures: { before: before.rodolfoTexture, legacy: legacy.rodolfoTexture, back: back.rodolfoTexture },
        legacyChoice: { legacy: legacy.legacyChoice, back: back.legacyChoice },
        sameTeam: true,
        team: before.team,
        sameFloorGoldLives: [before.floor, before.gold, before.lives],
        sameBenchAndStore: true,
    }
}

try {
    if (!process.env.IMPACTS_ONLY) await checkRun()
    evidence.impacts = { atlas: await activeImpacts(false), legacy: await activeImpacts(true) }
    for (const spell of ["water", "drill", "chain", "nuke"]) {
        assert.equal(evidence.impacts.atlas[spell].hit.tick, evidence.impacts.legacy[spell].hit.tick, spell)
    }
    assert.deepEqual(evidence.problems, [])
} catch (error) {
    evidence.problems.push(error.stack ?? String(error))
    await shot("failure").catch(() => undefined)
    console.error(error)
} finally {
    writeFileSync(join(out, process.env.IMPACTS_ONLY ? "rodolfo-impacts.json" : "rodolfo-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
