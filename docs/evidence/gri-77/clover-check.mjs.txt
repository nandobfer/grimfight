// GRI-77 evidence: Clover on his rig atlas. Adapted from the GRI-36, GRI-38 and GRI-87 scripts.
// Runs against the Vite dev server of this checkout and uses the real preview manifest, Phaser
// loaders, game registries, round flow and debug menu. Writes clover-check.json and PNG captures.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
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
    Object.defineProperty(window, "gri77Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

/** Clover's Arcade body against her sprite: no offset and the 64x64 frame (offset x, offset y, source size). */
const EXPECTED_CLOVER_BODY = "0.00,0.00,64x64"

/** `showDamageText` places the number at the victim's x (±2 px jitter) and 18 px above it (as in GRI-74). */
const DAMAGE_TEXT_JITTER = 2
const DAMAGE_TEXT_LIFT = 18
const MARK_TOLERANCE = 0.5

/**
 * Problems of the marks of one damage row: exactly one damage text with the health it took (rounded) on
 * the creature that took it, at its position. Dark Cleave has no separate hit FX on the target (its
 * damage type has no branch in `Game.onHitFx`): what the player sees at the impact is the blade itself,
 * checked apart (`bladeProblems`).
 */
function damageMarkProblems(label, row) {
    const problems = []
    const lost = row.healthBefore - row.healthAfter
    if (row.texts.length !== 1) problems.push(`${label}: ${row.texts.length} damage texts ${JSON.stringify(row.texts)}`)
    for (const text of row.texts) {
        if (!(Math.abs(Number(text.text) - lost) <= 1)) problems.push(`${label}: damage text "${text.text}", ${row.target} lost ${lost}`)
        if (Math.abs(text.x - row.victimAt.x) > DAMAGE_TEXT_JITTER + MARK_TOLERANCE || Math.abs(text.y - (row.victimAt.y - DAMAGE_TEXT_LIFT)) > MARK_TOLERANCE) problems.push(`${label}: damage text at ${JSON.stringify(text)}, ${row.target} at ${JSON.stringify(row.victimAt)}`)
    }
    return problems
}

/** Pixels the blade travels in one 60 FPS step (`CLOVER_DARK_CLEAVE_SPEED`, 620 px/s), rounded up. */
const BLADE_STEP = 11
/** Canvas pixels the blade must draw on the hit frame (a fraction of its crescent, at any canvas scale). */
const BLADE_MIN_PIXELS = 50
/** `CLOVER_DARK_CLEAVE_HIT_RADIUS`: how far from the target's hit point (14 px above it) the blade cuts. */
const BLADE_HIT_RADIUS = 26

/**
 * Problems of the blade at the hit: the Dark Cleave sprite itself, drawn on the scene (active, visible,
 * opaque, its own texture, full size) and on the target, within its hit radius of the target's hit point
 * plus the step it moved during the hit.
 */
function bladeProblems(label, blade) {
    const problems = []
    if (!blade) return [`${label}: no blade sprite at the hit`]
    if (!blade.active || !blade.visible || !blade.onScene || !(blade.alpha > 0)) problems.push(`${label}: blade not drawn ${JSON.stringify(blade)}`)
    if (blade.texture !== "clover-dark-cleave" || !(blade.scaleX > 0 && blade.scaleY > 0)) problems.push(`${label}: blade texture or scale ${JSON.stringify(blade)}`)
    if (!(blade.distanceToHitPoint <= BLADE_HIT_RADIUS + BLADE_STEP)) problems.push(`${label}: blade ${blade.distanceToHitPoint} px from the target's hit point ${JSON.stringify(blade)}`)
    return problems
}

const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // Copy the canvas right after Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const game = window.gri77Game
                game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
            })
    )
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) =>
    page.waitForFunction((scale) => {
        const scene = window.gri77Game?.scene.getScenes(true)[0]
        return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
    }, zoom)
const previewSprites = () =>
    page.evaluate(() =>
        window.gri77Game.scene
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
    const atlas = await (await fetch(new URL("assets/spritesheets/characters/clover.json", base))).json()
    const atlasImpact = Object.fromEntries(Object.entries(atlas.clips).filter(([, clip]) => clip.impactFrame).map(([name, clip]) => [name, clip.impactFrame]))

    await page.setViewportSize({ width: 2600, height: 2000 })
    await page.goto(new URL("preview/creature-clover", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present), "preview sprites not aligned and paused on frame 1")
    await canvasShot("preview-clover-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2), "stepping did not move the paused animations")
    await button("2x").click()
    await waitPreview(2)
    await button("Alinhar no início").click()
    await canvasShot("preview-clover-2x")
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const rig = frames.filter(({ texture }) => texture.includes("atlas"))
    assert.equal(legacy.length, 20, "SVG legacy: 5 actions x 4 directions")
    assert.equal(rig.length, 20, "atlas: 5 actions x 4 directions")
    // clover.svg lands attacking1 on its 5th frame and attacking2 on its 4th.
    const legacyImpact = { attacking1: 5, attacking2: 4 }
    const legacyOnImpact = legacy.filter(({ animation, index }) => isAttack(animation) && index === legacyImpact[/attacking[12]/.exec(animation)[0]]).length
    const atlasOnImpact = rig.filter(({ animation, index }) => {
        const match = /(attacking[12])[-_](up|left|down|right)/.exec(animation)
        return Boolean(match) && index === atlasImpact[`${match[1]}_${match[2]}`]
    }).length
    assert.equal(legacyOnImpact, 8)
    assert.equal(atlasOnImpact, 8)
    await canvasShot("preview-clover-impact")

    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    await canvasShot("preview-pilotos-1x")
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    const cloverPilot = pilots.filter(({ texture }) => texture.endsWith("-clover"))
    assert.equal(cloverPilot.length, 20)
    await canvasShot("preview-pilotos-impact")
    await button("2x").click()
    await waitPreview(2)
    await button("Ir ao impacto").click()
    await canvasShot("preview-pilotos-2x")
    await page.setViewportSize({ width: 1760, height: 1080 })
    return {
        clover: { legacy: legacy.length, atlas: rig.length, legacyOnImpact, atlasOnImpact, atlasImpact },
        pilots: { sprites: pilots.length, clover: cloverPilot.length, textures: [...new Set(pilots.map(({ texture }) => texture))].sort() },
    }
}

/**
 * The load measurements as rows of `docs/evidence/gri-36/load-times.json` evidence: one per visual,
 * with the SHA-256 of the files served (the atlas rows name the committed PNG and JSON they measured).
 */
async function loadRows(load) {
    const sha256 = async (path) => createHash("sha256").update(Buffer.from(await (await fetch(new URL(`assets/${path}`, base))).arrayBuffer())).digest("hex")
    const files = {
        atlas: ["spritesheets/characters/clover.png", "spritesheets/characters/clover.json"],
        legacy: ["spritesheets/characters/clover.svg"],
    }
    const rows = []
    for (const visual of ["legacy", "atlas"]) {
        const hashes = {}
        for (const path of files[visual]) hashes[path] = await sha256(path)
        rows.push({ creature: "clover", visual, medianMs: load[visual].medianMs, samples: load[visual].samples, files: hashes })
    }
    return rows
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri77Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

/** Loads each visual in a probe scene (cache-busting URLs) and measures the texture pages and the time. */
async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri77Game
        const results = {}
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            let pages
            for (let sample = 0; sample < 7; sample++) {
                const prefix = `gri77-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap =
                    (method) =>
                    (key, ...urls) => {
                        if (method !== "json") textures.add(`${prefix}:${key}`)
                        scene.load[method](`${prefix}:${key}`, ...urls.map((value) => (typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value)))
                    }
                const visual = migratedCreatureVisual("clover", new Set(mode === "legacy" ? ["clover"] : []))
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
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:clover-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:clover-atlas-data`)
                game.scene.remove(prefix)
            }
            results[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[3], pages }
        }
        return results
    })
}

/** Clover x2 next to a migrated character and a legacy one, against migrated and legacy monsters. */
async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri77Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri77-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const clover = add("clover", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "clover").length
        const animationCount = () => [...game.anims.anims.keys()].filter((key) => key.startsWith("clover-")).length
        const resources = [textureCount(), animationCount()]
        add("clover", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Clover added resources")
        add("iago", 2)
        add("fandral", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
            unit.updateDepth()
        }
        window.gri77Clover = clover
        const source = game.textures.get("clover").source[0]
        return { resources, frame: clover.frame.name, texture: { width: source.width, height: source.height } }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri77Clover
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri77Game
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
 * Mixed fight through the normal round flow on a fixed 60 FPS clock: the AI chooses targets, attacks
 * and casts. Records every Clover attack (impact frames, duration), every Dark Cleave (where the blade
 * leaves from relative to his sprite) and the Arcade body every step.
 */
async function checkMixedFight() {
    const result = await page.evaluate(() => {
        const game = window.gri77Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri77Clover
        const tick = 1000 / 60
        const attacks = []
        const cleaves = []
        let current
        let elapsed = 0
        const bodyRelative = new Set()
        const bodySizes = new Set()
        const land = unit.landAttack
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
        // Dark Cleaves are read where they are created (the projectile group), before their first move;
        // the owner is set after the group add, so each one is resolved on the next step.
        const pending = []
        const resolvePending = () => {
            for (const { projectile, x, y } of pending.splice(0)) {
                if (projectile.owner !== unit) continue
                cleaves.push({ at: Math.round(elapsed), dx: Math.round(x - unit.x), dy: Math.round(y - unit.y), animation: unit.anims.currentAnim?.key })
            }
        }
        unit.on("animationstart", onStart)
        unit.on("animationcomplete", onComplete)
        unit.on("animationstop", onStop)
        unit.landAttack = function (...args) {
            current?.impacts.push(this.anims.currentFrame?.index)
            return land.apply(this, args)
        }
        const add = scene.projectiles.add
        scene.projectiles.add = function (projectile, ...rest) {
            if (projectile.texture?.key === "clover-dark-cleave") pending.push({ projectile, x: projectile.x, y: projectile.y })
            return add.call(this, projectile, ...rest)
        }
        game.loop.sleep()
        let time = scene.time.now
        try {
            scene.requestStartRound()
            const completedVariants = () => new Set(attacks.filter((attack) => attack.status === "completed").map((attack) => attack.variant))
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            // Depth against the grid row at every step, as the GRI-54 check does for Grok: the row at the
            // end of the step, or the one Clover started it on while crossing a row boundary (`updateDepth`
            // runs during the step). Row 0 is a real row; only a point off the grid keeps the last depth
            // and is counted apart. The crossing step alone cannot prove the new depth, so the fight runs
            // until a later step starts and ends on the new row with that row's depth.
            const depth = { samples: 0, gridRow: 0, offGrid: 0, rows: new Set(), rowChanges: 0, confirmedAfterChange: [], mismatches: [] }
            let lastRow
            let leftRow
            for (let step = 0; step < 60 * 60 && (completedVariants().size < 2 || cleaves.length < 1 || depth.confirmedAfterChange.length < 1) && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                const rowBefore = scene.grid.worldToCell(unit.x, unit.y)?.row
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
                resolvePending()
                if (!unit.active || !unit.body) break
                const row = scene.grid.worldToCell(unit.x, unit.y)?.row
                if (row === undefined) depth.offGrid += 1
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
                cleaves,
                depth: { ...depth, rows: [...depth.rows].sort((a, b) => a - b), mismatches: depth.mismatches.slice(0, 10) },
                bodyRelative: [...bodyRelative],
                bodySizes: [...bodySizes],
            }
        } finally {
            unit.off("animationstart", onStart)
            unit.off("animationcomplete", onComplete)
            unit.off("animationstop", onStop)
            unit.landAttack = land
            scene.projectiles.add = add
            game.loop.wake()
        }
    })
    await shot("battle-clover")
    return result
}

/**
 * One Dark Cleave cast on a fixed 60 FPS clock, from idle: the clip it plays, its frame count, how long
 * Clover stays casting and where the blade leaves from relative to his sprite.
 */
async function checkCast() {
    return page.evaluate(() => {
        const game = window.gri77Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri77Clover
        const target = scene.enemyTeam.getChildren()[0]
        const tick = 1000 / 60
        const state = scene.state
        let origin
        const add = scene.projectiles.add
        scene.projectiles.add = function (projectile, ...rest) {
            if (projectile.texture?.key === "clover-dark-cleave") origin ??= { dx: Math.round(projectile.x - unit.x), dy: Math.round(projectile.y - unit.y) }
            return add.call(this, projectile, ...rest)
        }
        game.loop.sleep()
        let time = scene.time.now
        try {
            scene.state = "fighting"
            unit.target = target
            unit.castAbility()
            const key = unit.anims.currentAnim?.key
            const frames = unit.anims.currentAnim?.frames.length
            let elapsed = 0
            for (let step = 0; step < 600 && unit.casting; step++) {
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
            }
            return { key, frames, durationMs: Math.round(elapsed), steps: Math.round(elapsed / tick), origin }
        } finally {
            scene.projectiles.add = add
            for (const projectile of [...scene.projectiles.getChildren()]) if (projectile.owner === unit) projectile.destroy()
            scene.state = state
            game.loop.wake()
        }
    })
}

/**
 * Dark Cleave in a real round against one isolated target straight above him (facing up): Clover starts
 * with full mana and is never damaged, the target has a large health pool. The frame the blade leaves on
 * is captured paused (`cleave-exit`), then the round runs to the blade's first hit, whose health loss,
 * damage text are recorded on the target, and the blade sprite at that moment (`cleave-hit`). Nothing on Clover is stubbed.
 */
async function checkCleaveHit() {
    // Mutation probe (review round 3): GF_MUTATE=hide-blade-after-hit hides the blade right after the
    // target's damage row returns, as a broken DarkCleave.onHit would. The check must then fail.
    await page.evaluate((mutate) => (window.gri77MutateHideBlade = mutate), process.env.GF_MUTATE === "hide-blade-after-hit")
    const exit = await page.evaluate(async () => {
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri77Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        const unit = window.gri77Clover
        for (const team of [players, enemies]) for (const other of [...team.getChildren()]) if (other !== unit) team.remove(other, true, true)
        const { width, height } = scene.scale
        unit.body.reset(width * 0.5, height * 0.7)
        unit.updateDepth()
        const target = MonsterRegistry.create("skeleton", scene)
        enemies.add(target)
        target.refreshStats()
        target.body.reset(width * 0.5, height * 0.3)
        target.updateDepth()
        target.maxHealth = 1e7
        target.health = 1e7
        unit.takeDamage = () => 0
        const tick = 1000 / 60
        const state = { unit, target, tick, step: 0, exit: undefined, hit: undefined, capturing: undefined, pending: [] }
        window.gri77CleaveHit = state
        // Damage text (pooled containers placed with `setPosition` by `showDamageText`), recorded while
        // the target's damage row runs, and the blade sprite as the hit lands.
        const probe = scene.add.container(0, 0)
        const containerProto = Object.getPrototypeOf(probe)
        probe.destroy()
        state.restore = []
        const realSetPosition = containerProto.setPosition
        containerProto.setPosition = function (x, y, ...rest) {
            const result = realSetPosition.call(this, x, y, ...rest)
            const front = this.list?.at?.(-1)
            if (state.capturing && front && typeof front.text === "string") state.capturing.texts.push({ text: front.text, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 })
            return result
        }
        state.restore.push(() => (containerProto.setPosition = realSetPosition))
        const realTakeDamage = target.takeDamage
        target.takeDamage = function (damage, source, type, crit, emit, label, ...rest) {
            const before = this.health
            const at = { x: Math.round(this.x * 10) / 10, y: Math.round(this.y * 10) / 10 }
            const seen = (state.capturing = { victim: this, texts: [] })
            let result
            try {
                result = realTakeDamage.call(this, damage, source, type, crit, emit, label, ...rest)
            } finally {
                state.capturing = undefined
            }
            if (source === unit && label === "Dark Cleave" && !state.hit) {
                state.hit = { step: state.step, target: this.name, victimAt: at, label, type, damage: Math.round(damage), healthBefore: Math.round(before), healthAfter: Math.round(this.health), texts: seen.texts }
                const blade = state.cleave
                if (blade) {
                    const hitPoint = { x: this.x, y: this.y - 14 }
                    state.hit.blade = {
                        texture: blade.texture?.key,
                        active: blade.active,
                        visible: blade.visible,
                        alpha: blade.alpha,
                        scaleX: blade.scaleX,
                        scaleY: blade.scaleY,
                        onScene: scene.children.list.includes(blade),
                        x: Math.round(blade.x),
                        y: Math.round(blade.y),
                        distanceToHitPoint: Math.round(Math.hypot(blade.x - hitPoint.x, blade.y - hitPoint.y)),
                    }
                }
            }
            if (window.gri77MutateHideBlade && source === unit && state.cleave) state.cleave.setVisible(false)
            return result
        }
        state.restore.push(() => (target.takeDamage = realTakeDamage))
        const realAdd = scene.projectiles.add
        scene.projectiles.add = function (projectile, ...rest) {
            if (projectile.texture?.key === "clover-dark-cleave") state.pending.push({ projectile, x: projectile.x, y: projectile.y })
            return realAdd.call(this, projectile, ...rest)
        }
        state.restore.push(() => (scene.projectiles.add = realAdd))
        game.loop.sleep()
        let time = performance.now()
        scene.requestStartRound()
        for (; state.step < 60 * 20 && !state.exit && scene.state === "fighting"; state.step++) {
            unit.mana = unit.maxMana
            time += tick
            game.headlessStep(time, tick)
            const created = state.pending.splice(0).find(({ projectile }) => projectile.owner === unit)
            if (created) {
                state.cleave = created.projectile
                state.exit = { step: state.step, dx: Math.round(created.x - unit.x), dy: Math.round(created.y - unit.y), animation: unit.anims.currentAnim?.key, frameIndex: unit.anims.currentFrame?.index, frame: unit.frame.name, facing: unit.facing }
            }
        }
        // Hold the exit frame on screen: the scene stops updating but keeps rendering for the capture.
        scene.scene.pause()
        game.loop.wake()
        return state.exit
    })
    await canvasShot("cleave-exit")
    const hit = await page.evaluate(() => {
        const game = window.gri77Game
        const scene = game.scene.getScene("Game")
        const state = window.gri77CleaveHit
        game.loop.sleep()
        scene.scene.resume()
        let time = performance.now()
        for (; state.step < 60 * 20 && !state.hit && scene.state === "fighting"; state.step++) {
            time += state.tick
            game.headlessStep(time, state.tick)
        }
        if (state.hit) state.hit.cleaveAt = state.cleave ? { x: Math.round(state.cleave.x), y: Math.round(state.cleave.y) } : null
        scene.scene.pause()
        game.loop.wake()
        return state.hit
    })
    await canvasShot("cleave-hit")
    const rendered = hit ? await bladeOnHitFrame() : undefined
    await page.evaluate(() => {
        const scene = window.gri77Game.scene.getScene("Game")
        for (const restore of window.gri77CleaveHit.restore) restore()
        scene.scene.resume()
    })
    return { exit, hit: hit && { ...hit, rendered } }
}

/**
 * The blade's contribution to the rendered frame of the first hit (review round 3): with the scene paused
 * on that frame, the canvas is read twice, as the game draws it and with the blade sprite hidden; every
 * pixel that differs is drawn by the blade. Counted inside the blade's own bounds and inside the target's
 * bounds (the impact region). A blade hidden or removed by the hit itself draws nothing, so both counts
 * are zero. The canvas is copied inside `postrender`, before WebGL discards its drawing buffer.
 */
async function bladeOnHitFrame() {
    return page.evaluate(async () => {
        const game = window.gri77Game
        const scene = game.scene.getScene("Game")
        const { cleave, target } = window.gri77CleaveHit
        const camera = scene.cameras.main
        const ratioX = game.canvas.width / game.scale.width
        const ratioY = game.canvas.height / game.scale.height
        const toCanvas = (bounds, pad = 2) => {
            const left = Math.max(0, Math.floor(((bounds.x - camera.worldView.x) * camera.zoom - pad) * ratioX))
            const top = Math.max(0, Math.floor(((bounds.y - camera.worldView.y) * camera.zoom - pad) * ratioY))
            const right = Math.min(game.canvas.width, Math.ceil(((bounds.right - camera.worldView.x) * camera.zoom + pad) * ratioX))
            const bottom = Math.min(game.canvas.height, Math.ceil(((bounds.bottom - camera.worldView.y) * camera.zoom + pad) * ratioY))
            return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
        }
        const bladeRegion = toCanvas(cleave.getBounds())
        const targetRegion = toCanvas(target.getBounds())
        const grab = () =>
            new Promise((resolve) => {
                game.events.once("postrender", () => {
                    const copy = document.createElement("canvas")
                    copy.width = game.canvas.width
                    copy.height = game.canvas.height
                    const context = copy.getContext("2d")
                    context.drawImage(game.canvas, 0, 0)
                    resolve(context.getImageData(0, 0, copy.width, copy.height).data)
                })
            })
        const drawn = await grab()
        const wasVisible = cleave.visible
        cleave.setVisible(false)
        const hidden = await grab()
        cleave.setVisible(wasVisible)
        const differing = (region) => {
            let count = 0
            for (let y = region.top; y < region.top + region.height; y++) {
                for (let x = region.left; x < region.left + region.width; x++) {
                    const index = (y * game.canvas.width + x) * 4
                    const delta = Math.abs(drawn[index] - hidden[index]) + Math.abs(drawn[index + 1] - hidden[index + 1]) + Math.abs(drawn[index + 2] - hidden[index + 2])
                    if (delta > 24) count++
                }
            }
            return count
        }
        return { visibleOnFrame: wasVisible, bladeRegion, targetRegion, bladePixels: differing(bladeRegion), targetPixels: differing(targetRegion) }
    })
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/clover${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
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
    await page.getByLabel("clover (SVG)", { exact: true }).click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

const snapshot = () =>
    page.evaluate(() => {
        const game = window.gri77Game
        const scene = game.scene.getScene("Game")
        const source = game.textures.get("clover").source[0]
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
            cloverTexture: `${source.width}x${source.height}`,
            legacyChoice: localStorage.getItem("legacy-creature-visuals"),
        }
    })

try {
    console.log("Preview")
    evidence.preview = await checkPreview()
    console.log("Load, combat and Dark Cleave")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() =>
        localStorage.setItem("gamerecords", JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: "clover", id: "gri77-record", level: 1, items: [] }], traits: [] }]))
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
    // Dark Cleave cast in the fight through the AI: the blade leaves from his chest.
    assert(fight.cleaves.length >= 1, "Clover never cast Dark Cleave in the fight")
    for (const cleave of fight.cleaves) assert.deepEqual([cleave.dx, cleave.dy], [0, -18], `Dark Cleave origin ${JSON.stringify(cleave)}`)
    // Every step of the fight: no body offset against the sprite, origin on the feet and the 64x64 body.
    assert.deepEqual(fight.bodyRelative, ["0.00,0.00,0.5,0.75"], `body moved relative to the sprite: ${JSON.stringify(fight.bodyRelative)}`)
    assert.deepEqual(fight.bodySizes, [EXPECTED_CLOVER_BODY.split(",")[2]])
    // Every step on the grid: drawn at the depth of his grid row, across at least one row change.
    assert(fight.depth.samples > 0, "no depth sample in the fight")
    assert(fight.depth.rowChanges >= 1 && fight.depth.rows.length >= 2, `Clover never changed rows: ${JSON.stringify(fight.depth.rows)}`)
    // After the crossing, a whole step on the new row drawn at that row's depth (not the row he left).
    assert(fight.depth.confirmedAfterChange.length >= 1, "no step after the row change confirms the depth of the new row")
    for (const sample of fight.depth.confirmedAfterChange) assert(sample.depth === sample.row && sample.row !== sample.from, `bad confirmation: ${JSON.stringify(sample)}`)
    assert.equal(fight.depth.gridRow, fight.depth.samples, `drawn off his grid row: ${JSON.stringify(fight.depth.mismatches)}`)
    evidence.cast = { atlas: await checkCast() }
    evidence.cleaveHit = await checkCleaveHit()
    const { cleaveHit } = evidence
    // The frame the blade leaves on: the first casting frame, facing the target above him, blade at his chest.
    assert.equal(cleaveHit.exit.animation, "clover-casting-up", JSON.stringify(cleaveHit.exit))
    assert.equal(cleaveHit.exit.frameIndex, 1, JSON.stringify(cleaveHit.exit))
    assert.deepEqual([cleaveHit.exit.dx, cleaveHit.exit.dy], [0, -18], JSON.stringify(cleaveHit.exit))
    // Its first hit: the isolated target loses health, with one damage text on it, and the blade sprite is
    // drawn there (Dark Cleave has no separate hit FX on the target).
    assert(cleaveHit.hit, "the Dark Cleave never hit the isolated target")
    assert(cleaveHit.hit.healthAfter < cleaveHit.hit.healthBefore, JSON.stringify(cleaveHit.hit))
    assert.equal(cleaveHit.hit.label, "Dark Cleave")
    for (const problem of [...damageMarkProblems("Dark Cleave hit", cleaveHit.hit), ...bladeProblems("Dark Cleave hit", cleaveHit.hit.blade)]) evidence.problems.push(problem)
    // The blade on the rendered frame of the hit: it draws pixels of its own, and some on the target.
    const rendered = cleaveHit.hit.rendered
    if (!(rendered?.bladePixels >= BLADE_MIN_PIXELS)) evidence.problems.push(`Dark Cleave hit: the blade draws ${rendered?.bladePixels} pixels on the hit frame ${JSON.stringify(rendered)}`)
    if (!(rendered?.targetPixels > 0)) evidence.problems.push(`Dark Cleave hit: the blade draws nothing over the target on the hit frame ${JSON.stringify(rendered)}`)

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
    await prepareBattle()
    evidence.cast.legacy = await checkCast()
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    await switchVisual()
    const back = await snapshot()
    for (const after of [legacy, back]) {
        assert.deepEqual(after.team, before.team)
        for (const key of ["floor", "gold", "lives", "bench", "store"]) assert.equal(after[key], before[key], key)
    }
    assert.equal(legacy.cloverTexture, "576x1280")
    assert.equal(back.cloverTexture, before.cloverTexture)
    // The casting lasts as long on screen with either visual: same frames at the class's own rate.
    assert.equal(evidence.cast.atlas.frames, evidence.cast.legacy.frames)
    assert.equal(evidence.cast.atlas.durationMs, evidence.cast.legacy.durationMs)
    assert.deepEqual(evidence.cast.atlas.origin, evidence.cast.legacy.origin)
    evidence.reversal = {
        textures: { before: before.cloverTexture, legacy: legacy.cloverTexture, back: back.cloverTexture },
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
    writeFileSync(join(out, "clover-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
