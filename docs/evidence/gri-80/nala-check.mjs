// GRI-80 evidence: Nala on her rig atlas. Adapted from the GRI-36, GRI-38 and GRI-87 scripts.
// Runs against the Vite dev server of this checkout and uses the real preview manifest, Phaser
// loaders, game registries, round flow and debug menu. Writes nala-check.json and PNG captures.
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
    Object.defineProperty(window, "gri80Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

/** Nala's Arcade body against her sprite: no offset and the 64x64 frame (offset x, offset y, source size). */
const EXPECTED_NALA_BODY = "0.00,0.00,64x64"

const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // Copy the canvas right after Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const game = window.gri80Game
                game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
            })
    )
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) =>
    page.waitForFunction((scale) => {
        const scene = window.gri80Game?.scene.getScenes(true)[0]
        return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
    }, zoom)
const previewSprites = () =>
    page.evaluate(() =>
        window.gri80Game.scene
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
    const atlas = await (await fetch(new URL("assets/spritesheets/characters/nala.json", base))).json()
    const atlasImpact = Object.fromEntries(Object.entries(atlas.clips).filter(([, clip]) => clip.impactFrame).map(([name, clip]) => [name, clip.impactFrame]))

    await page.setViewportSize({ width: 2600, height: 2000 })
    await page.goto(new URL("preview/creature-nala", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present), "preview sprites not aligned and paused on frame 1")
    await canvasShot("preview-nala-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2), "stepping did not move the paused animations")
    await button("2x").click()
    await waitPreview(2)
    await button("Alinhar no início").click()
    await canvasShot("preview-nala-2x")
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const rig = frames.filter(({ texture }) => texture.includes("atlas"))
    assert.equal(legacy.length, 20, "SVG legacy: 5 actions x 4 directions")
    assert.equal(rig.length, 20, "atlas: 5 actions x 4 directions")
    // nala.svg lands attacking1 on its 5th frame and attacking2 on its 4th.
    const legacyImpact = { attacking1: 5, attacking2: 4 }
    const legacyOnImpact = legacy.filter(({ animation, index }) => isAttack(animation) && index === legacyImpact[/attacking[12]/.exec(animation)[0]]).length
    const atlasOnImpact = rig.filter(({ animation, index }) => {
        const match = /(attacking[12])[-_](up|left|down|right)/.exec(animation)
        return Boolean(match) && index === atlasImpact[`${match[1]}_${match[2]}`]
    }).length
    assert.equal(legacyOnImpact, 8)
    assert.equal(atlasOnImpact, 8)
    await canvasShot("preview-nala-impact")

    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    await canvasShot("preview-pilotos-1x")
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    const nalaPilot = pilots.filter(({ texture }) => texture.endsWith("-nala"))
    assert.equal(nalaPilot.length, 20)
    await canvasShot("preview-pilotos-impact")
    await button("2x").click()
    await waitPreview(2)
    await button("Ir ao impacto").click()
    await canvasShot("preview-pilotos-2x")
    await page.setViewportSize({ width: 1760, height: 1080 })
    return {
        nala: { legacy: legacy.length, atlas: rig.length, legacyOnImpact, atlasOnImpact, atlasImpact },
        pilots: { sprites: pilots.length, nala: nalaPilot.length, textures: [...new Set(pilots.map(({ texture }) => texture))].sort() },
    }
}

/**
 * The load measurements as rows of `docs/evidence/gri-36/load-times.json` evidence: one per visual,
 * with the SHA-256 of the files served (the atlas rows name the committed PNG and JSON they measured).
 */
async function loadRows(load) {
    const sha256 = async (path) => createHash("sha256").update(Buffer.from(await (await fetch(new URL(`assets/${path}`, base))).arrayBuffer())).digest("hex")
    const files = {
        atlas: ["spritesheets/characters/nala.png", "spritesheets/characters/nala.json"],
        legacy: ["spritesheets/characters/nala.svg"],
    }
    const rows = []
    for (const visual of ["legacy", "atlas"]) {
        const hashes = {}
        for (const path of files[visual]) hashes[path] = await sha256(path)
        rows.push({ creature: "nala", visual, medianMs: load[visual].medianMs, samples: load[visual].samples, files: hashes })
    }
    return rows
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri80Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

/** Loads each visual in a probe scene (cache-busting URLs) and measures the texture pages and the time. */
async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri80Game
        const results = {}
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            let pages
            for (let sample = 0; sample < 7; sample++) {
                const prefix = `gri80-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap =
                    (method) =>
                    (key, ...urls) => {
                        if (method !== "json") textures.add(`${prefix}:${key}`)
                        scene.load[method](`${prefix}:${key}`, ...urls.map((value) => (typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value)))
                    }
                const visual = migratedCreatureVisual("nala", new Set(mode === "legacy" ? ["nala"] : []))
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
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:nala-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:nala-atlas-data`)
                game.scene.remove(prefix)
            }
            results[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[3], pages }
        }
        return results
    })
}

/** Nala x2 next to a migrated character and a legacy one, against migrated and legacy monsters. */
async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri80Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri80-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const nala = add("nala", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "nala").length
        const animationCount = () => [...game.anims.anims.keys()].filter((key) => key.startsWith("nala-")).length
        const resources = [textureCount(), animationCount()]
        add("nala", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Nala added resources")
        add("iago", 2)
        // A character still on its SVG sheet next to the migrated ones.
        add("silvia", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
            unit.updateDepth()
        }
        window.gri80Nala = nala
        const source = game.textures.get("nala").source[0]
        return { resources, frame: nala.frame.name, texture: { width: source.width, height: source.height } }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri80Nala
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri80Game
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
 * One Serpent Volley out of combat (state idle, so no attack plays over it and the serpents clean up):
 * the casting animation Nala plays, at the rate the class asks, until it completes, on a fixed 60 FPS
 * clock. Run with the atlas and again with the legacy SVG: both must stay on screen equally long.
 */
async function checkCast() {
    return page.evaluate(() => {
        const game = window.gri80Game
        const scene = game.scene.getScene("Game")
        const unit = scene.playerTeam.getChildren().find((creature) => creature.name === "nala")
        unit.target = scene.enemyTeam.getChildren()[0]
        const play = unit.play
        let config
        unit.play = function (value, ...rest) {
            if (typeof value === "object" && /-casting-/.test(value.key)) config = { key: value.key, frameRate: value.frameRate, repeat: value.repeat }
            return play.call(this, value, ...rest)
        }
        const tick = 1000 / 60
        let elapsed = 0
        let done
        const onComplete = (animation) => {
            if (config && animation.key === config.key) done = elapsed
        }
        unit.on("animationcomplete", onComplete)
        game.loop.sleep()
        let time = scene.time.now
        try {
            unit.castAbility()
            const frames = unit.anims.currentAnim?.frames.length
            for (let step = 0; step < 600 && done === undefined; step++) {
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
            }
            return { state: scene.state, ...config, frames, durationMs: done === undefined ? undefined : Math.round(done), expectedMs: Math.round((1000 * frames) / config.frameRate) }
        } finally {
            unit.off("animationcomplete", onComplete)
            unit.play = play
            game.loop.wake()
        }
    })
}

/**
 * Mixed fight through the normal round flow on a fixed 60 FPS clock: the AI chooses targets and
 * attacks. Records every Nala attack (impact frames, duration), every Serpent Volley (where each
 * serpent leaves from relative to her sprite, the casting animation she plays and how long it stays on
 * screen) and the Arcade body every step.
 */
async function checkMixedFight() {
    const result = await page.evaluate(() => {
        const game = window.gri80Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri80Nala
        const tick = 1000 / 60
        const attacks = []
        const volleys = []
        let current
        let casting
        let elapsed = 0
        const bodyRelative = new Set()
        const bodySizes = new Set()
        const land = unit.landAttack
        const cast = unit.castAbility
        const play = unit.play
        // Every arrow Nala releases registers in the scene's projectile group: on which frame of which attack.
        const projectiles = scene.projectiles
        const addProjectile = projectiles.add
        const strayArrows = []
        // A projectile joins the group before its owner is set: note the moment, sort them after the step.
        let added = []
        projectiles.add = function (projectile, ...rest) {
            added.push({ projectile, attack: current, frame: unit.anims.currentFrame?.index, animation: unit.anims.currentAnim?.key })
            return addProjectile.call(this, projectile, ...rest)
        }
        const sortArrows = () => {
            for (const { projectile, attack, frame, animation } of added) {
                if (projectile.owner !== unit) continue
                if (attack) attack.arrows.push(frame)
                else strayArrows.push({ at: Math.round(elapsed), animation, frame })
            }
            added = []
        }
        // Damage her basic attacks deal to the enemies (the arrows land through the attack source).
        const arrowHits = []
        const enemies = [...scene.enemyTeam.getChildren()]
        const takeDamage = new Map(enemies.map((enemy) => [enemy, enemy.takeDamage]))
        for (const enemy of enemies) {
            enemy.takeDamage = function (damage, attacker, type, crit, emit, source = "Attack") {
                const dealt = takeDamage.get(enemy).call(this, damage, attacker, type, crit, emit, source)
                if (attacker === unit && source === "Attack") arrowHits.push({ target: enemy.name, dealt: Math.round(dealt ?? 0) })
                return dealt
            }
        }
        // Depth against the grid row she stands on, every step.
        const rows = new Set()
        const depthMismatches = []
        let previousRow
        const finish = (status, extra = {}) => {
            if (!current) return
            attacks.push({
                ...current,
                status,
                durationMs: Math.round(elapsed - current.start),
                // Serpent Volley plays its casting animation over the attack (same with the SVG).
                ...(status === "interrupted" ? { legitimate: !current.target?.active || scene.state !== "fighting" || unit.casting || unit.frozen || volleys.at(-1)?.at === Math.round(elapsed), castOver: volleys.at(-1)?.at === Math.round(elapsed) } : {}),
                ...extra,
            })
            current = undefined
        }
        const onStart = (animation) => {
            if (current && animation.key !== current.key) finish("interrupted", { by: animation.key })
            // The class releases the cast at once, so her next attack may cut the casting animation
            // (the same with the SVG): record what cut it and how long it was on screen.
            if (casting && animation.key !== casting.key) {
                casting.interruptedBy = animation.key
                casting.shownMs ??= Math.round(elapsed - casting.start)
                casting = undefined
            }
            if (/-casting-/.test(animation.key) && volleys.length && !volleys.at(-1).casting) {
                casting = { key: animation.key, start: elapsed, frames: animation.frames.length }
                volleys.at(-1).casting = casting
            }
            if (!/-attacking/.test(animation.key)) return
            const variant = animation.key.split("-")[1]
            current = { key: animation.key, variant, start: elapsed, impacts: [], arrows: [], configuredImpact: unit.getAttackAnimationImpactFrame(variant), expectedMs: Math.round(1000 / unit.getAttackingSpeed()), target: unit.target }
        }
        const onComplete = (animation) => {
            if (current && animation.key === current.key) finish("completed")
            if (casting && animation.key === casting.key) {
                casting.durationMs = Math.round(elapsed - casting.start)
                casting = undefined
            }
        }
        const onStop = (animation) => {
            if (current && animation.key === current.key) finish("interrupted", { by: "stop" })
            // Phaser stops the casting animation before it starts the next one: `animationstart`
            // then names what cut it.
            if (casting && animation.key === casting.key) {
                casting.interrupted = true
                casting.shownMs = Math.round(elapsed - casting.start)
            }
        }
        unit.on("animationstart", onStart)
        unit.on("animationcomplete", onComplete)
        unit.on("animationstop", onStop)
        unit.landAttack = function (...args) {
            current?.impacts.push(this.anims.currentFrame?.index)
            return land.apply(this, args)
        }
        // The rate the class asks for its casting animation (it overrides the clip's own rate).
        unit.play = function (config, ...rest) {
            if (typeof config === "object" && /-casting-/.test(config.key) && volleys.length) volleys.at(-1).playConfig = { frameRate: config.frameRate, repeat: config.repeat }
            return play.call(this, config, ...rest)
        }
        // Every serpent hitbox is a zone the scene adds during the cast: where it leaves from.
        unit.castAbility = function (...args) {
            const add = this.scene.add
            const zone = add.zone
            const volley = { at: Math.round(elapsed), target: this.target?.name, from: { x: this.x, y: this.y }, frame: this.frame.name, serpents: [] }
            volleys.push(volley)
            add.zone = function (x, y, ...zoneArgs) {
                volley.serpents.push({ dx: Math.round((x - volley.from.x) * 10) / 10, dy: Math.round((y - volley.from.y) * 10) / 10 })
                return zone.call(this, x, y, ...zoneArgs)
            }
            try {
                return cast.apply(this, args)
            } finally {
                add.zone = zone
            }
        }
        game.loop.sleep()
        let time = scene.time.now
        try {
            scene.requestStartRound()
            const completedVariants = () => new Set(attacks.filter((attack) => attack.status === "completed").map((attack) => attack.variant))
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            const castDone = () => volleys.length >= 2
            for (let step = 0; step < 60 * 90 && (completedVariants().size < 2 || !castDone()) && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
                sortArrows()
                if (!unit.active || !unit.body) break
                const scale = unit.scaleX
                bodyRelative.add(`${(Math.round((unit.body.x - (unit.x - unit.displayOriginX * scale)) * 100) / 100 + 0).toFixed(2)},${(Math.round((unit.body.y - (unit.y - unit.displayOriginY * scale)) * 100) / 100 + 0).toFixed(2)},${unit.originX},${unit.originY}`)
                bodySizes.add(`${unit.body.sourceWidth}x${unit.body.sourceHeight}`)
                const row = scene.grid.worldToCell(unit.x, unit.y)?.row
                if (row !== undefined) {
                    rows.add(row)
                    // One step of lag on entering a row (see `checkCrossingAndVolley`), never more.
                    if (unit.depth !== row && row === previousRow) depthMismatches.push({ at: Math.round(elapsed), row, depth: unit.depth })
                    previousRow = row
                }
            }
            finish("open")
            return {
                state: scene.state,
                elapsedMs: Math.round(elapsed),
                attacks: attacks.map(({ target, ...attack }) => ({ ...attack, target: target?.name })),
                volleys,
                bodyRelative: [...bodyRelative],
                bodySizes: [...bodySizes],
                strayArrows,
                arrowHits: arrowHits.length,
                arrowDamage: arrowHits.reduce((sum, hit) => sum + hit.dealt, 0),
                rows: [...rows].sort((a, b) => a - b),
                depthMismatches,
            }
        } finally {
            projectiles.add = addProjectile
            for (const [enemy, method] of takeDamage) enemy.takeDamage = method
            unit.off("animationstart", onStart)
            unit.off("animationcomplete", onComplete)
            unit.off("animationstop", onStop)
            unit.landAttack = land
            unit.castAbility = cast
            unit.play = play
            game.loop.wake()
        }
    })
    await shot("battle-nala")
    return result
}

/**
 * Still in the fight, Nala against one isolated skeleton (every other unit leaves the board):
 * 1. the skeleton stands a few rows away, so she glides across rows to reach her range; every step
 *    her depth must be the grid row she stands on;
 * 2. then she casts Serpent Volley at it, and the steps run until the first serpent bites: the
 *    skeleton loses health, the damage number shows over it, the venom Dot of the ability is on it and
 *    the venom splash is drawn where the serpent hit it.
 */
async function checkCrossingAndVolley() {
    return page.evaluate(async () => {
        const { NALA_SERPENT_COUNT, NALA_SERPENT_SPAWN_RISE } = await import("/src/game/creature/classes/NalaSerpents.ts")
        const game = window.gri80Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri80Nala
        if (scene.state !== "fighting") throw new Error(`not fighting: ${scene.state}`)
        const tick = 1000 / 60
        const target = scene.enemyTeam.getChildren().find((enemy) => enemy.active)
        for (const team of [scene.playerTeam, scene.enemyTeam]) {
            for (const other of [...team.getChildren(), ...team.minions.getChildren()]) if (other !== unit && other !== target) team.remove(other, true, true)
        }
        const grid = scene.grid
        const { cols, rows } = grid.geometry()
        const start = grid.worldToCell(unit.x, unit.y)
        const far = { col: start.col < cols / 2 ? cols - 1 : 0, row: start.row < rows / 2 ? rows - 1 : 0 }
        const spot = grid.cellToCenter(far.col, far.row)
        target.body.reset(spot.x, spot.y)
        target.updateDepth()
        unit.target = target
        // Only Nala acts: the skeleton holds still, so she is the one crossing rows.
        const targetUpdate = target.update
        target.update = function () {}
        game.loop.sleep()
        let time = scene.time.now
        const crossing = { from: start, target: far, steps: [], mismatches: [] }
        const volley = {}
        try {
            // Let her current attack finish, then shorten her reach for the crossing only, so she has to
            // glide up to the skeleton instead of shooting from where she stands.
            for (let step = 0; step < 120 && unit.attacking; step++) {
                time += tick
                game.headlessStep(time, tick)
            }
            const range = unit.attackRange
            unit.attackRange = 1
            let lastRow
            for (let step = 0; step < 60 * 20 && !unit.attacking; step++) {
                unit.health = unit.maxHealth
                time += tick
                game.headlessStep(time, tick)
                const row = grid.worldToCell(unit.x, unit.y)?.row
                if (row === undefined) continue
                // `updateDepth` runs in her update, before that step's movement: on the step she enters a
                // row the depth is still the previous row's, and from the next step on it must be the row.
                if (row !== lastRow) {
                    crossing.steps.push({ row, enteredAt: step, depthOnEntry: unit.depth })
                    lastRow = row
                } else if (unit.depth !== row) crossing.mismatches.push({ step, row, depth: unit.depth })
                else if (crossing.steps.at(-1).depth === undefined) crossing.steps.at(-1).depth = unit.depth
            }
            crossing.rows = [...new Set(crossing.steps.map(({ row }) => row))]
            unit.attackRange = range

            // The volley at the isolated skeleton, the arrows held back so only the serpents can hit it.
            const land = unit.landAttack
            unit.landAttack = function () {}
            target.health = target.maxHealth
            const before = target.health
            let hit
            const takeDamage = target.takeDamage
            target.takeDamage = function (damage, attacker, type, crit, emit, source = "Attack") {
                const dealt = takeDamage.call(this, damage, attacker, type, crit, emit, source)
                if (!hit && attacker === unit && source === unit.abilityName) hit = { dealt, type, at: { x: this.x, y: this.y }, body: { left: this.body.x, top: this.body.y, right: this.body.x + this.body.width, bottom: this.body.y + this.body.height } }
                return dealt
            }
            const add = scene.add
            const graphics = add.graphics
            const drawn = []
            add.graphics = function (...args) {
                const graphic = graphics.apply(this, args)
                const fillCircle = graphic.fillCircle
                const entry = { graphic, circles: [] }
                drawn.push(entry)
                graphic.fillCircle = function (x, y, radius) {
                    entry.circles.push({ x, y, radius })
                    return fillCircle.call(this, x, y, radius)
                }
                return graphic
            }
            const zone = add.zone
            const serpents = []
            add.zone = function (x, y, ...rest) {
                serpents.push({ dx: Math.round((x - unit.x) * 10) / 10, dy: Math.round((y - unit.y) * 10) / 10 })
                return zone.call(this, x, y, ...rest)
            }
            try {
                unit.castAbility()
                add.zone = zone
                const afterCast = drawn.length
                for (let step = 0; step < 60 * 5 && !hit; step++) {
                    unit.health = unit.maxHealth
                    time += tick
                    game.headlessStep(time, tick)
                }
                if (!hit) throw new Error("no serpent reached the isolated skeleton")
                // The damage number for that bite, over the skeleton.
                const shown = String(Math.round(hit.dealt))
                const numbers = scene.children.list.filter(
                    (object) => object.type === "Container" && object.visible && object.list?.some((child) => child.text === shown) && Math.abs(object.x - hit.at.x) <= 48 && Math.abs(object.y - hit.at.y) <= 96
                )
                // The splash is centered on the serpent where it overlapped the skeleton: within the
                // serpent's hitbox radius (7 px, `serpentHitboxSize / 2` in Nala.ts) of its Arcade body, plus
                // the most a homing serpent travels in one 60 FPS step (340 px/s), since the overlap is
                // resolved on the physics step.
                const reach = 7 + 340 / 60
                const outside = ({ x, y }) => Math.hypot(Math.max(hit.body.left - x, 0, x - hit.body.right), Math.max(hit.body.top - y, 0, y - hit.body.bottom))
                const splashes = drawn.slice(afterCast).filter(({ graphic, circles }) => graphic.active && circles.length && outside(circles[0]) <= reach)
                Object.assign(volley, {
                    serpents,
                    expectedSerpents: NALA_SERPENT_COUNT,
                    expectedRise: NALA_SERPENT_SPAWN_RISE,
                    healthBefore: Math.round(before),
                    healthAfter: Math.round(target.health),
                    dealt: Math.round(hit.dealt),
                    type: hit.type,
                    damageNumbers: numbers.length,
                    venomDot: [...target.statusEffects].some((effect) => effect.user === unit && effect.abilityName === unit.abilityName && effect.damageType === "poison"),
                    splashes: splashes.length,
                    splashOffset: splashes[0] ? { dx: Math.round(splashes[0].circles[0].x - hit.at.x), dy: Math.round(splashes[0].circles[0].y - hit.at.y), outsideBody: Math.round(outside(splashes[0].circles[0]) * 10) / 10 } : undefined,
                    graphicsAfterCast: drawn.length - afterCast,
                })
            } finally {
                add.graphics = graphics
                add.zone = zone
                target.takeDamage = takeDamage
                unit.landAttack = land
            }
        } finally {
            target.update = targetUpdate
            game.loop.wake()
        }
        return { crossing, volley }
    })
}

/**
 * The avatar image the record history really renders (src, decode state, natural and rendered size)
 * and the SHA-256 of the bytes served for that URL, fetched again, never from a copy on disk.
 */
async function readAvatar(img) {
    await img.evaluate((element) => element.decode())
    const state = await img.evaluate((element) => ({
        src: element.getAttribute("src"),
        complete: element.complete,
        naturalWidth: element.naturalWidth,
        naturalHeight: element.naturalHeight,
        renderedWidth: element.getBoundingClientRect().width,
        renderedHeight: element.getBoundingClientRect().height,
    }))
    const bytes = Buffer.from(await (await fetch(new URL(state.src.replace(/^\//, ""), base))).arrayBuffer())
    return { ...state, src: state.src.split("?")[0], sha256: createHash("sha256").update(bytes).digest("hex") }
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/nala${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
    await portrait.waitFor()
    const result = await readAvatar(portrait)
    assert(result.complete && result.naturalWidth === 64 && result.naturalHeight === 64, `avatar ${mode}: ${JSON.stringify(result)}`)
    await page.getByRole("dialog").screenshot({ path: join(out, `history-${mode}.png`) })
    await button("Fechar histórico").click()
    await button("Fechar Menu").click()
    return result
}

async function switchVisual() {
    await button("Open debug menu").click()
    await page.getByLabel("nala (SVG)", { exact: true }).click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

const snapshot = () =>
    page.evaluate(() => {
        const game = window.gri80Game
        const scene = game.scene.getScene("Game")
        const source = game.textures.get("nala").source[0]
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
            nalaTexture: `${source.width}x${source.height}`,
            legacyChoice: localStorage.getItem("legacy-creature-visuals"),
        }
    })

try {
    console.log("Preview")
    evidence.preview = await checkPreview()
    console.log("Load, combat and Serpent Volley")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() =>
        localStorage.setItem("gamerecords", JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: "nala", id: "gri80-record", level: 1, items: [] }], traits: [] }]))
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
    // The cast out of combat, with the atlas (the legacy SVG is measured after the reversal below).
    evidence.cast = { atlas: await checkCast() }
    assert.equal(evidence.cast.atlas.frames, 7, JSON.stringify(evidence.cast.atlas))
    assert.equal(evidence.cast.atlas.repeat, 0)
    assert(Math.abs(evidence.cast.atlas.durationMs - evidence.cast.atlas.expectedMs) <= 2 * (1000 / 60), JSON.stringify(evidence.cast.atlas))
    evidence.attacks = await checkAttacks()
    for (const attack of evidence.attacks.results) assert.deepEqual(attack.hits, [attack.expected], `${attack.variant} hits ${attack.hits}`)
    evidence.fight = await checkMixedFight()
    evidence.isolated = await checkCrossingAndVolley()
    const { fight } = evidence
    for (const variant of ["attacking1", "attacking2"]) {
        assert(fight.attacks.some((attack) => attack.variant === variant && attack.status === "completed"), `no completed ${variant} in the fight`)
    }
    for (const attack of fight.attacks) {
        if (attack.status === "completed") {
            assert.deepEqual(attack.impacts, [attack.configuredImpact], `${attack.key}: impacts ${attack.impacts}`)
            // No arrow before the impact frame, exactly one on it.
            assert.deepEqual(attack.arrows, [attack.configuredImpact], `${attack.key}: arrows released on frames ${attack.arrows}`)
        } else if (attack.status === "interrupted") {
            assert(attack.impacts.length <= 1, `${attack.key}: impacts ${attack.impacts}`)
            assert.deepEqual(attack.arrows, attack.impacts, `${attack.key}: arrows ${attack.arrows}, impacts ${attack.impacts}`)
            if (attack.impacts.length === 0) assert(attack.legitimate, `${attack.key} interrupted before its impact by ${attack.by}`)
        }
    }
    // Her arrows never leave outside an attack, and they wound the enemies they reach.
    assert.deepEqual(fight.strayArrows, [], `arrows outside an attack: ${JSON.stringify(fight.strayArrows)}`)
    assert(fight.arrowHits >= 1 && fight.arrowDamage > 0, `arrow hits ${fight.arrowHits}, damage ${fight.arrowDamage}`)
    // Depth follows the grid row she stands on, in the whole fight and across rows.
    assert.deepEqual(fight.depthMismatches, [], `depth off its row: ${JSON.stringify(fight.depthMismatches)}`)
    const { crossing, volley: bite } = evidence.isolated
    assert(crossing.rows.length >= 2, `Nala did not cross rows: ${JSON.stringify(crossing)}`)
    assert.deepEqual(crossing.mismatches, [], `depth off its row while crossing: ${JSON.stringify(crossing.mismatches)}`)
    for (const { row, depth } of crossing.steps) assert.equal(depth, row, JSON.stringify(crossing.steps))
    for (const [index, entry] of crossing.steps.entries()) if (index > 0) assert.equal(entry.depthOnEntry, crossing.steps[index - 1].row, JSON.stringify(crossing.steps))
    // The isolated volley: every serpent from her chest, the first bite wounds the skeleton, shows its
    // number over it, leaves the venom Dot of the ability and splashes venom where it hit.
    const SERPENT_COUNT = bite.expectedSerpents
    // The legacy visual contract of the migration (plan, step 8: Serpent Volley leaves from (x, y - 12),
    // Nala's chest), pinned here on purpose instead of read from the class: moving the spawn point off
    // her chest must fail this check, even if the class constant moves with it.
    const SERPENT_RISE = 12
    assert.equal(bite.expectedRise, SERPENT_RISE, `NALA_SERPENT_SPAWN_RISE moved off the legacy chest: ${bite.expectedRise}`)
    assert.equal(bite.serpents.length, SERPENT_COUNT, JSON.stringify(bite))
    for (const serpent of bite.serpents) assert.deepEqual(serpent, { dx: 0, dy: -SERPENT_RISE }, JSON.stringify(bite))
    assert(bite.healthAfter < bite.healthBefore && bite.dealt > 0, JSON.stringify(bite))
    assert.equal(bite.type, "poison", JSON.stringify(bite))
    assert(bite.damageNumbers >= 1, `no damage number over the skeleton: ${JSON.stringify(bite)}`)
    assert(bite.venomDot, `no venom Dot on the skeleton: ${JSON.stringify(bite)}`)
    assert(bite.splashes >= 1, `no venom splash where the serpent hit: ${JSON.stringify(bite)}`)
    fight.summary = Object.fromEntries(
        ["attacking1", "attacking2"].map((variant) => {
            const of = fight.attacks.filter((attack) => attack.variant === variant)
            return [variant, { completed: of.filter((attack) => attack.status === "completed").length, interrupted: of.filter((attack) => attack.status === "interrupted").length }]
        })
    )
    delete fight.attacks
    // Serpent Volley: every serpent leaves from Nala herself (inside her frame, above the feet), and the
    // casting animation stays on screen as long as the legacy row: its frames at the class's own rate.
    assert(fight.volleys.length >= 1, "Nala never cast Serpent Volley in the fight")
    const LEGACY_CASTING_FRAMES = 7
    for (const volley of fight.volleys) {
        const label = `volley at ${volley.at} ms: ${JSON.stringify(volley)}`
        assert.equal(volley.serpents.length, SERPENT_COUNT, label)
        for (const serpent of volley.serpents) assert.deepEqual(serpent, { dx: 0, dy: -SERPENT_RISE }, label)
        assert.equal(volley.casting?.frames, LEGACY_CASTING_FRAMES, label)
        assert.equal(volley.playConfig?.repeat, 0, label)
        assert.equal(volley.playConfig?.frameRate, evidence.cast.atlas.frameRate, label)
        const expected = (1000 * LEGACY_CASTING_FRAMES) / volley.playConfig.frameRate
        volley.casting.expectedMs = Math.round(expected)
        if (volley.casting.durationMs !== undefined) assert(Math.abs(volley.casting.durationMs - expected) <= 2 * (1000 / 60), label)
        // Still playing when the fight check stopped (the last volley).
        else if (!volley.casting.interrupted && volley === fight.volleys.at(-1)) volley.casting.open = true
        // Otherwise her next attack cut it (she releases the cast at once, as with the SVG).
        else assert(/-attacking[12]-/.test(volley.casting.interruptedBy ?? "") && volley.casting.shownMs <= expected + 1000 / 60, label)
    }
    fight.volleyCount = fight.volleys.length
    fight.volleys = fight.volleys.slice(0, 3)
    // Every step of the fight: no body offset against the sprite, origin on the feet and the 64x64 body.
    assert.deepEqual(fight.bodyRelative, ["0.00,0.00,0.5,0.75"], `body moved relative to the sprite: ${JSON.stringify(fight.bodyRelative)}`)
    assert.deepEqual(fight.bodySizes, [EXPECTED_NALA_BODY.split(",")[2]])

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
    evidence.cast.legacy = await checkCast()
    // nala.svg: the same frame count at the same rate, so the cast lasts the same on screen.
    for (const key of ["frames", "frameRate", "repeat", "expectedMs"]) assert.equal(evidence.cast.legacy[key], evidence.cast.atlas[key], `cast ${key}: ${JSON.stringify(evidence.cast)}`)
    assert(Math.abs(evidence.cast.legacy.durationMs - evidence.cast.atlas.durationMs) <= 1000 / 60, JSON.stringify(evidence.cast))
    evidence.portrait.legacy = await captureHistory("legacy")
    assert.notEqual(evidence.portrait.legacy.sha256, evidence.portrait.atlas.sha256, "the avatar served the same bytes with both visuals")
    await switchVisual()
    const back = await snapshot()
    for (const after of [legacy, back]) {
        assert.deepEqual(after.team, before.team)
        for (const key of ["floor", "gold", "lives", "bench", "store"]) assert.equal(after[key], before[key], key)
    }
    assert.equal(legacy.nalaTexture, "576x1280")
    assert.equal(back.nalaTexture, before.nalaTexture)
    evidence.reversal = {
        textures: { before: before.nalaTexture, legacy: legacy.nalaTexture, back: back.nalaTexture },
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
    writeFileSync(join(out, "nala-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
