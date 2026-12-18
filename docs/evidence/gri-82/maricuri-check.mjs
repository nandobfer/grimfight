// GRI-82: preview, load and reversal harness adapted from GRI-76.
// Runs against the Vite dev server of this checkout and uses the real preview manifest, Phaser
// loaders, game registries, round flow and debug menu. Writes maricuri-check.json and PNG captures.
import assert from "node:assert/strict"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { chromium } from "playwright"

const base = process.env.GF_URL ?? "http://127.0.0.1:7182/"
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
    Object.defineProperty(window, "gri82Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})


const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // Copy the canvas right after Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const game = window.gri82Game
                game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
            })
    )
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) =>
    page.waitForFunction((scale) => {
        const scene = window.gri82Game?.scene.getScenes(true)[0]
        return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
    }, zoom)
const previewSprites = () =>
    page.evaluate(() =>
        window.gri82Game.scene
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
    const atlas = await (await fetch(new URL("assets/spritesheets/characters/maricuri.json", base))).json()
    assert.equal(atlas.meta.creature, "maricuri")
    const atlasImpact = Object.fromEntries(Object.entries(atlas.clips).filter(([, clip]) => clip.impactFrame).map(([name, clip]) => [name, clip.impactFrame]))

    await page.setViewportSize({ width: 2600, height: 2000 })
    await page.goto(new URL("preview/creature-maricuri", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    await button("Tocar").click()
    await button("Pausar").click()
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present), "preview sprites not aligned and paused on frame 1")
    await canvasShot("preview-maricuri-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2), "stepping did not move the paused animations")
    await button("Quadro anterior").click()
    assert((await previewSprites()).every(({ index }) => index === 1))
    await button("4x").click()
    await waitPreview(4)
    await button("Alinhar no início").click()
    await canvasShot("preview-maricuri-4x")
    await button("2x").click()
    await waitPreview(2)
    await button("Alinhar no início").click()
    await canvasShot("preview-maricuri-2x")
    await button("Próximo quadro").click()
    await canvasShot("preview-maricuri-casting")
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const rig = frames.filter(({ texture }) => texture.includes("atlas"))
    assert.equal(legacy.length, 20, "SVG legacy: 5 actions x 4 directions")
    assert.equal(rig.length, 20, "atlas: 5 actions x 4 directions")
    // maricuri.svg lands attacking1 on its 5th frame and attacking2 on its 4th.
    const legacyImpact = { attacking1: 5, attacking2: 4 }
    const legacyOnImpact = legacy.filter(({ animation, index }) => isAttack(animation) && index === legacyImpact[/attacking[12]/.exec(animation)[0]]).length
    const atlasOnImpact = rig.filter(({ animation, index }) => {
        const match = /(attacking[12])[-_](up|left|down|right)/.exec(animation)
        return Boolean(match) && index === atlasImpact[`${match[1]}_${match[2]}`]
    }).length
    assert.equal(legacyOnImpact, 8)
    assert.equal(atlasOnImpact, 8)
    await canvasShot("preview-maricuri-impact")

    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    // The pilot grid is wider than the WebGL viewport. Find her column from the
    // actual texture key, never a catalog index. Keep all five rows in view at 1x.
    const center = () => page.evaluate(name => {
        const scene = window.gri82Game.scene.getScenes(true)[0]
        const sprites = scene.children.list.filter(o => o.texture?.key === `preview-compare-atlas-${name}` && o.anims?.currentAnim)
        const x = Math.min(...sprites.map(s => s.x))
        const camera = scene.cameras.main
        camera.setScroll(Math.max(0, x - camera.width / 2), 0)
        return { x, scrollX: camera.scrollX, count: sprites.length }
    }, atlas.meta.creature)
    const focus = await center()
    assert.equal(focus.count, 20)
    await canvasShot("preview-pilotos-1x")
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    const maricuriPilot = pilots.filter(({ texture }) => texture.endsWith("-maricuri"))
    assert.equal(maricuriPilot.length, 20)
    await canvasShot("preview-pilotos-impact")
    await button("2x").click()
    await waitPreview(2)
    await button("Ir ao impacto").click()
    const zoomFocus = await center()
    assert.equal(zoomFocus.count, 20)
    await canvasShot("preview-pilotos-2x")
    await page.setViewportSize({ width: 1760, height: 1080 })
    return {
        maricuri: { legacy: legacy.length, atlas: rig.length, legacyOnImpact, atlasOnImpact, atlasImpact },
        pilots: { sprites: pilots.length, maricuri: maricuriPilot.length, focus, zoomFocus, textures: [...new Set(pilots.map(({ texture }) => texture))].sort() },
    }
}

/**
 * The load measurements as rows of `docs/evidence/gri-36/load-times.json` evidence: one per visual,
 * with the SHA-256 of the files served (the atlas rows name the committed PNG and JSON they measured).
 */
async function loadRows(load) {
    const sha256 = async (path) => createHash("sha256").update(Buffer.from(await (await fetch(new URL(`assets/${path}`, base))).arrayBuffer())).digest("hex")
    const files = {
        atlas: ["spritesheets/characters/maricuri.png", "spritesheets/characters/maricuri.json"],
        legacy: ["spritesheets/characters/maricuri.svg"],
    }
    const rows = []
    for (const visual of ["legacy", "atlas"]) {
        const hashes = {}
        for (const path of files[visual]) hashes[path] = await sha256(path)
        rows.push({ creature: "maricuri", visual, medianMs: load[visual].medianMs, samples: load[visual].samples, files: hashes })
    }
    return rows
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri82Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

/** Loads each visual in a probe scene (cache-busting URLs) and measures the texture pages and the time. */
async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri82Game
        const results = {}
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            let pages
            for (let sample = 0; sample < 7; sample++) {
                const prefix = `gri82-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap =
                    (method) =>
                    (key, ...urls) => {
                        if (method !== "json") textures.add(`${prefix}:${key}`)
                        scene.load[method](`${prefix}:${key}`, ...urls.map((value) => (typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value)))
                    }
                const visual = migratedCreatureVisual("maricuri", new Set(mode === "legacy" ? ["maricuri"] : []))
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
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:maricuri-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:maricuri-atlas-data`)
                game.scene.remove(prefix)
            }
            results[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[3], pages }
        }
        return results
    })
}

/** Maricuri x2 next to a migrated character and a legacy one, against migrated and legacy monsters. */
async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri82Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri82-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const maricuri = add("maricuri", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "maricuri").length
        const animationCount = () => [...game.anims.anims.keys()].filter((key) => key.startsWith("maricuri-")).length
        const resources = [textureCount(), animationCount()]
        add("maricuri", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Maricuri added resources")
        add("iago", 2)
        add("rodolfo", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
            unit.updateDepth()
        }
        window.gri82Maricuri = maricuri
        const source = game.textures.get("maricuri").source[0]
        return { resources, frame: maricuri.frame.name, texture: { width: source.width, height: source.height } }
    })
}

// Fixed-step mixed arena. Hold the other units still so both textures get the same
// uninterrupted cast. The class creates and advances its own Graphics and poison.
async function fight(mode) {
    const result = await page.evaluate(async mode => {
        const { SorcererTrait } = await import("/src/game/systems/Traits/SorcererTrait.ts")
        const { MARICURI_RIG: rig, MARICURI_POSES: poses } = await import("/assets-src/creatures/maricuri/maricuri.skin.ts")
        const { apply, solveSkeleton, partMatrix } = await import("/scripts/creature-rig/skeleton.ts")
        const { MARICURI_FLASK_DOT_DURATION_MS } = await import("/src/game/creature/classes/MaricuriAlchemy.ts")
        const game = window.gri82Game
        const unit = window.gri82Maricuri
        const scene = unit.scene
        const tick = 1000 / 60
        let time = scene.time.now
        game.loop.sleep()
        const step = () => game.headlessStep(time += tick, tick)
        const shots = {}
        function capture(name, delta = tick) {
            game.events.once("postrender", () => { shots[name] = game.canvas.toDataURL().split(",")[1] })
            game.step(time += delta, delta)
        }
        try {
            scene.requestStartRound()
            for (let i = 0; i < 120 && scene.state !== "fighting"; i++) step()
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            for (const c of units) {
                c.stopMoving()
                c.attackLocked = c.moveLocked = true
                c.mana = c.manaPerSecond = 0
            }
            const target = scene.enemyTeam.getChildren()[0]
            target.body.reset(unit.x, unit.y - 80)
            unit.target = target
            const launches = [], clouds = [], damage = []
            let start = time
            const elapsed = () => Math.round(time - start)
            const currentPose = () => {
                const [, action, direction] = unit.anims.currentAnim.key.split("-")
                return { action, direction, frame: unit.anims.currentFrame.index, textureFrame: unit.frame.name }
            }
            let impact, source
            const throwFlask = unit.throwFlask.bind(unit)
            unit.throwFlask = (point, flask, config, origin) => {
                source = config.abilityName
                return throwFlask(point, flask, config, origin)
            }
            const graphics = scene.add.graphics.bind(scene.add)
            scene.add.graphics = (...args) => {
                const g = graphics(...args)
                const translate = g.translateCanvas.bind(g)
                let first = true
                g.translateCanvas = (x, y) => {
                    if (first && g.depth === unit.depth + 12) {
                        const release = source === "Acid Flask" && impact ? impact : currentPose()
                        const { action, direction } = release
                        const pose = poses[{ casting: "cast_0", attacking1: "atk1_strike", attacking2: "atk2_release" }[action]]
                        const view = direction === "up" ? "back" : direction === "down" ? "front" : "side"
                        const matrix = partMatrix(rig, solveSkeleton(rig, pose, view), view, "handL")
                        const hand = apply(matrix, { x: (action === "casting" ? 21 : 21.5) + (view === "side" ? 7.5 : 0), y: 44 })
                        if (direction === "right") hand.x = 64 - hand.x
                        const dx = x - unit.x, dy = y - unit.y
                        const error = mode === "atlas" ? Math.hypot(dx - (hand.x - 32) * unit.scaleX, dy - (hand.y - 48) * unit.scaleY) : Math.hypot(dx, dy + 14)
                        launches.push({ ms: elapsed(), dx, dy, ...release, source, error })
                    }
                    first = false
                    return translate(x, y)
                }
                return g
            }
            const cloud = unit.spawnGasCloud.bind(unit)
            unit.spawnGasCloud = (x, y, config) => {
                clouds.push({ ms: elapsed(), x, y, source: config.abilityName, ownerActive: unit.active })
                return cloud(x, y, config)
            }
            for (const enemy of scene.enemyTeam.getChildren()) {
                const take = enemy.takeDamage.bind(enemy)
                enemy.takeDamage = (amount, source, type, ...args) => {
                    const before = enemy.health
                    const value = take(amount, source, type, ...args)
                    if (source === unit) {
                        const text = scene.children.list.find(o => o.visible && o.front && o.back && Math.abs(o.x - enemy.x) <= 2 && o.y === enemy.y - 18)
                        damage.push({ ms: elapsed(), type, source: args[2], target: enemy === target, before, after: enemy.health, text: text?.front.text })
                    }
                    return value
                }
            }
            // No concurrent casts. Keep the target alone in the splash radius and
            // drain both the cloud and its last DoT before starting the next clip.
            const attacks = []
            const choose = unit.getAttackingAnimation, aim = target.randomPointAround
            const others = scene.enemyTeam.getChildren().slice(1).map(c => [c, c.x, c.y])
            for (const [index, [c]] of others.entries()) c.body.reset(unit.x + 160 + index * 80, unit.y - 180)
            target.randomPointAround = () => ({ x: target.x, y: target.y })
            target.health = target.maxHealth = 100000
            for (const variant of ["attacking1", "attacking2"]) {
                start = time
                unit.mana = 0
                unit.target = target
                unit.getAttackingAnimation = () => variant
                const depth = unit.depth
                unit.attackLocked = false
                unit.startAttack()
                unit.attackLocked = true
                for (let i = 0; i < 600 && unit.attacking; i++) {
                    step()
                    if (launches.length && !shots[`${variant}-release`]) capture(`${variant}-release`, 0)
                    if (unit.body.offset.x || unit.body.offset.y || unit.body.sourceWidth !== 64 || unit.body.sourceHeight !== 64 || unit.width !== 64 || unit.height !== 64 || unit.originX !== 0.5 || unit.originY !== 0.75 || unit.depth !== depth) throw new Error(`Geometry changed during ${variant}`)
                }
                const durationMs = elapsed()
                for (let i = 0; i < 600 && !damage.length; i++) step()
                capture(variant)
                for (let i = 0; i < 600 && unit.effectCleanups.size; i++) step()
                for (let i = 0; i <= MARICURI_FLASK_DOT_DURATION_MS / tick; i++) step()
                attacks.push({ variant, depth, durationMs, target: { x: target.x, y: target.y }, launches: launches.splice(0), clouds: clouds.splice(0), pulse: damage[0], remaining: unit.effectCleanups.size })
                damage.length = 0
            }
            // Observe the impact before startAttack registers its callback: onHit can
            // play casting before the small flask reaches Graphics in the same tick.
            // Isolate the mana hit from the team's delayed recast, tested separately below.
            for (const active of scene.playerTeam.activeTraits) if (active instanceof SorcererTrait) active.removeFrom(unit)
            start = time
            target.body.reset(unit.x - 80, unit.y)
            unit.target = target
            unit.mana = unit.maxMana - unit.manaPerAttack
            const manaBefore = unit.mana
            const recordImpact = (animation, frame) => {
                if (animation.key === "maricuri-attacking2-left" && frame.index === 4) impact = currentPose()
            }
            unit.on("animationupdate", recordImpact)
            unit.getAttackingAnimation = () => "attacking2"
            unit.attackLocked = false
            unit.startAttack()
            unit.attackLocked = true
            for (let i = 0; i < 180 && !launches.length; i++) step()
            unit.off("animationupdate", recordImpact)
            const manaHit = { manaBefore, manaAfter: unit.mana, impact, displayed: currentPose(), launches: launches.splice(0) }
            impact = undefined
            for (let i = 0; i < 600 && unit.effectCleanups.size; i++) step()
            for (let i = 0; i <= MARICURI_FLASK_DOT_DURATION_MS / tick; i++) step()
            clouds.length = damage.length = 0
            target.body.reset(unit.x, unit.y - 80)
            for (const [c, x, y] of others) c.body.reset(x, y)
            target.randomPointAround = aim
            unit.getAttackingAnimation = choose
            unit.target = target
            unit.mana = 0
            const trait = new SorcererTrait(["maricuri", "rodolfo"])
            trait.startApplying(scene.playerTeam.getChildren())
            trait.tryApply(unit)
            start = time
            const completions = []
            unit.on("animationcomplete", animation => {
                if (animation.key.includes("-casting-")) completions.push(elapsed())
            })
            unit.startCastingAbility()
            capture("casting-release", 0)
            const key = unit.anims.currentAnim.key
            const frames = new Set()
            const rate = unit.anims.frameRate
            for (let i = 0; i < 60 && !completions.length && unit.anims.isPlaying && unit.anims.currentAnim.key === key; i++) {
                frames.add(unit.anims.currentFrame.index)
                step()
            }
            const duration = completions[0]
            capture("flasks")
            for (let i = 0; i < 120 && launches.length < 2; i++) step()
            trait.removeFrom(unit)
            const recastCount = launches.length
            for (let i = 0; i < 120 && !clouds.length; i++) step()
            capture("battle")
            unit.die()
            for (let i = 0; i < 110; i++) step()
            capture("clouds")
            for (let i = 0; i < 300; i++) step()
            return { attacks, manaHit, key, frames: [...frames], rate, duration, completions, recastCount, launches, clouds, damage, remaining: unit.effectCleanups.size, shots }
        } finally {
            game.loop.wake()
        }
    }, mode)
    for (const [name, pixels] of Object.entries(result.shots)) writeFileSync(join(out, `${name}-${mode}.png`), Buffer.from(pixels, "base64"))
    delete result.shots
    const { manaHit } = result
    console.log(mode, manaHit)
    assert.equal(manaHit.impact.frame, 4)
    assert.equal(manaHit.manaAfter, 0)
    assert.equal(manaHit.displayed.action, "casting")
    assert.deepEqual(manaHit.launches.map(l => [l.source, l.action, l.direction, l.frame]), [
        ["Alchemical Detonation", "casting", "left", 1],
        ["Acid Flask", "attacking2", "left", 4],
    ])
    assert.equal(manaHit.launches[0].ms, manaHit.launches[1].ms)
    assert(manaHit.launches.every(l => l.error < 0.05))
    console.log(mode, result.key, result.completions, result.launches, result.clouds)
    assert.match(result.key, /^maricuri-casting-/)
    assert.equal(result.rate, 14)
    assert.equal(result.frames.length, 7)
    assert(Math.abs(result.duration - 500) < 34)
    assert.equal(result.recastCount, 2)
    assert.equal(result.launches[0].ms, 0)
    console.log(JSON.stringify(result.attacks))
    for (const { variant, target, launches, clouds, pulse, remaining } of result.attacks) {
        assert.equal(launches.length, 1)
        assert.equal(launches[0].action, variant)
        assert.equal(launches[0].frame, variant === "attacking1" ? 5 : 4)
        assert(launches[0].error < 0.05)
        assert.equal(clouds.length, 1)
        assert.equal(clouds[0].source, "Acid Flask")
        assert.equal(clouds[0].x, target.x)
        assert.equal(clouds[0].y, target.y)
        assert(pulse.target && pulse.source === "Acid Flask" && pulse.type === "poison")
        assert(launches[0].ms < clouds[0].ms && clouds[0].ms <= pulse.ms && pulse.after < pulse.before)
        assert.equal(pulse.text, String(Math.round(pulse.before - pulse.after)))
        assert.equal(remaining, 0)
    }
    assert(result.launches.every(l => l.action === "casting" && l.frame === 1 && l.error < 0.05))
    assert.equal(result.clouds.length, 2)
    assert(result.clouds.some(c => !c.ownerActive))
    assert(result.damage.some(d => d.type === "poison"))
    assert.equal(result.remaining, 0)
    return result
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/maricuri${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
    await portrait.waitFor()
    await portrait.evaluate((img) => img.decode())
    const result = await portrait.evaluate(async img => {
        const bytes = await (await fetch(img.src, { cache: "no-store" })).arrayBuffer()
        const hash = await crypto.subtle.digest("SHA-256", bytes)
        return { src: img.getAttribute("src"), complete: img.complete, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight,
            width: img.width, height: img.height, hash: Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,"0")).join("") }
    })
    assert(result.complete && result.naturalWidth === 64 && result.naturalHeight === 64)
    await page.getByRole("dialog").screenshot({ path: join(out, `history-${mode}.png`) })
    await button("Fechar histórico").click()
    await button("Fechar Menu").click()
    return result
}

async function switchVisual() {
    await button("Open debug menu").click()
    await page.getByLabel("maricuri (SVG)", { exact: true }).click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

const snapshot = () =>
    page.evaluate(() => {
        const game = window.gri82Game
        const scene = game.scene.getScene("Game")
        const source = game.textures.get("maricuri").source[0]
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
            maricuriTexture: `${source.width}x${source.height}`,
            legacyChoice: localStorage.getItem("legacy-creature-visuals"),
        }
    })

try {
    console.log("Preview")
    const reuse = process.env.GF_COMBAT_ONLY ? JSON.parse(readFileSync(join(out, "maricuri-check.json"), "utf8")) : undefined
    evidence.preview = reuse?.preview ?? await checkPreview()
    if (process.env.GF_PREVIEW_ONLY) {
        assert.deepEqual(evidence.problems, [])
        writeFileSync(join(out, "preview-check.json"), JSON.stringify(evidence, null, 2) + "\n")
        await browser.close()
        process.exit(0)
    }
    console.log("Load and combat")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() =>
        localStorage.setItem("gamerecords", JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: "maricuri", id: "gri82-record", level: 1, items: [] }], traits: [] }]))
    )
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    evidence.load = reuse?.load ?? await probeLoad()
    evidence.loadRows = await loadRows(evidence.load)
    writeFileSync(join(out, "load.json"), JSON.stringify({ measuredAt: new Date().toISOString(), rows: evidence.loadRows }, null, 2))
    if (reuse) assert.deepEqual(evidence.loadRows, reuse.loadRows)
    assert.equal(evidence.load.atlas.pages.length, 1)
    assert.equal(evidence.load.legacy.pages.length, 1)
    evidence.battle = await prepareBattle()
    assert.deepEqual(evidence.battle.resources, [1, 20])
    assert.equal(evidence.battle.frame, "idle_down_0")
    evidence.atlasFight = await fight("atlas")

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
    assert.notEqual(evidence.portrait.legacy.hash, evidence.portrait.atlas.hash)
    await switchVisual()
    const back = await snapshot()
    evidence.portrait.restored = await captureHistory("atlas")
    assert.equal(evidence.portrait.restored.hash, evidence.portrait.atlas.hash)
    for (const after of [legacy, back]) {
        assert.deepEqual(after.team, before.team)
        for (const key of ["floor", "gold", "lives", "bench", "store"]) assert.equal(after[key], before[key], key)
    }
    assert.equal(legacy.maricuriTexture, "576x1280")
    assert.equal(back.maricuriTexture, before.maricuriTexture)
    evidence.reversal = {
        textures: { before: before.maricuriTexture, legacy: legacy.maricuriTexture, back: back.maricuriTexture },
        legacyChoice: { legacy: legacy.legacyChoice, back: back.legacyChoice },
        sameTeam: true,
        sameFloorGoldLives: [before.floor, before.gold, before.lives],
        sameBenchAndStore: true,
    }
    await switchVisual()
    await prepareBattle()
    evidence.legacyFight = await fight("legacy")
    assert.equal(evidence.legacyFight.duration, evidence.atlasFight.duration)
    assert.deepEqual(evidence.problems, [])
} catch (error) {
    evidence.problems.push(error.stack ?? String(error))
    await shot("failure").catch(() => undefined)
    console.error(error)
} finally {
    writeFileSync(join(out, "maricuri-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
