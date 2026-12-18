// GRI-81: Antonio. Preview, loader and debug checks adapted from GRI-76.
// Runs against the Vite dev server of this checkout and uses the real preview manifest, Phaser
// loaders, game registries, round flow and debug menu. Writes antonio-check.json and PNG captures.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { chromium } from "playwright"

const base = process.env.GF_URL ?? "http://[::1]:7181/"
const out = process.env.GF_OUT ?? "."
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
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
    Object.defineProperty(window, "gri81Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // Copy the canvas right after Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const game = window.gri81Game
                game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
            })
    )
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) =>
    page.waitForFunction((scale) => {
        const scene = window.gri81Game?.scene.getScenes(true)[0]
        return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
    }, zoom)
const previewSprites = () =>
    page.evaluate(() =>
        window.gri81Game.scene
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
    const atlas = await (await fetch(new URL("assets/spritesheets/characters/antonio.json", base))).json()
    const atlasImpact = Object.fromEntries(Object.entries(atlas.clips).filter(([, clip]) => clip.impactFrame).map(([name, clip]) => [name, clip.impactFrame]))

    await page.setViewportSize({ width: 2600, height: 2000 })
    await page.goto(new URL("preview/creature-antonio", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present), "preview sprites not aligned and paused on frame 1")
    await canvasShot("preview-antonio-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2), "stepping did not move the paused animations")
    await button("Quadro anterior").click()
    assert((await previewSprites()).every(({ index }) => index === 1))
    await button("4x").click()
    await waitPreview(4)
    await button("Alinhar no início").click()
    await canvasShot("preview-antonio-4x")
    await button("2x").click()
    await waitPreview(2)
    await button("Alinhar no início").click()
    await canvasShot("preview-antonio-2x")
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const rig = frames.filter(({ texture }) => texture.includes("atlas"))
    assert.equal(legacy.length, 20, "SVG legacy: 5 actions x 4 directions")
    assert.equal(rig.length, 20, "atlas: 5 actions x 4 directions")
    // antonio.svg lands attacking1 on its 5th frame and attacking2 on its 4th.
    const legacyImpact = { attacking1: 5, attacking2: 4 }
    const legacyOnImpact = legacy.filter(({ animation, index }) => isAttack(animation) && index === legacyImpact[/attacking[12]/.exec(animation)[0]]).length
    const atlasOnImpact = rig.filter(({ animation, index }) => {
        const match = /(attacking[12])[-_](up|left|down|right)/.exec(animation)
        return Boolean(match) && index === atlasImpact[`${match[1]}_${match[2]}`]
    }).length
    assert.equal(legacyOnImpact, 8)
    assert.equal(atlasOnImpact, 8)
    await canvasShot("preview-antonio-impact")

    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    await canvasShot("preview-pilotos-1x")
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    const antonioPilot = pilots.filter(({ texture }) => texture.endsWith("-antonio"))
    assert.equal(antonioPilot.length, 20)
    await canvasShot("preview-pilotos-impact")
    await page.setViewportSize({ width: 1760, height: 1080 })
    return {
        antonio: { legacy: legacy.length, atlas: rig.length, legacyOnImpact, atlasOnImpact, atlasImpact },
        pilots: { sprites: pilots.length, antonio: antonioPilot.length, textures: [...new Set(pilots.map(({ texture }) => texture))].sort() },
    }
}

/**
 * The load measurements as rows of `docs/evidence/gri-36/load-times.json` evidence: one per visual,
 * with the SHA-256 of the files served (the atlas rows name the committed PNG and JSON they measured).
 */
async function loadRows(load) {
    const sha256 = async (path) => createHash("sha256").update(Buffer.from(await (await fetch(new URL(`assets/${path}`, base))).arrayBuffer())).digest("hex")
    const files = {
        atlas: ["spritesheets/characters/antonio.png", "spritesheets/characters/antonio.json"],
        legacy: ["spritesheets/characters/antonio.svg"],
    }
    const rows = []
    for (const visual of ["legacy", "atlas"]) {
        const hashes = {}
        for (const path of files[visual]) hashes[path] = await sha256(path)
        rows.push({ creature: "antonio", visual, medianMs: load[visual].medianMs, samples: load[visual].samples, files: hashes })
    }
    return rows
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri81Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

/** Loads each visual in a probe scene (cache-busting URLs) and measures the texture pages and the time. */
async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri81Game
        const results = {}
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            let pages
            for (let sample = 0; sample < 7; sample++) {
                const prefix = `gri81-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap =
                    (method) =>
                    (key, ...urls) => {
                        if (method !== "json") textures.add(`${prefix}:${key}`)
                        scene.load[method](`${prefix}:${key}`, ...urls.map((value) => (typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value)))
                    }
                const visual = migratedCreatureVisual("antonio", new Set(mode === "legacy" ? ["antonio"] : []))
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
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:antonio-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:antonio-atlas-data`)
                game.scene.remove(prefix)
            }
            results[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[3], pages }
        }
        return results
    })
}

/** Antonio x2 next to a migrated character and a legacy one, against migrated and legacy monsters. */
async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri81Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri81-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const antonio = add("antonio", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "antonio").length
        const animationCount = () => [...game.anims.anims.keys()].filter((key) => key.startsWith("antonio-")).length
        const resources = [textureCount(), animationCount()]
        add("antonio", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Antonio added resources")
        add("iago", 2)
        add("edno", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
            unit.updateDepth()
        }
        window.gri81Antonio = antonio
        const source = game.textures.get("antonio").source[0]
        return { resources, frame: antonio.frame.name, texture: { width: source.width, height: source.height } }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri81Antonio
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri81Game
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
// Keep the real attack, egg and cast paths. Step at 60 Hz to observe even casts
// replaced by another animation on the following simulation tick.
async function swarm(mode = "atlas") {
    const result = await page.evaluate(() => {
        const game = window.gri81Game
        const unit = window.gri81Antonio
        const scene = unit.scene
        const dt = 1000 / 60
        let now = scene.time.now
        const step = () => game.headlessStep(now += dt, dt)
        const images = {}
        const capture = name => {
            game.step(now += dt, dt)
            images[name] = game.canvas.toDataURL().split(",")[1]
        }
        game.loop.sleep()
        try {
            scene.requestStartRound()
            for (let i = 0; i < 600 && !unit.eggs.size; i++) step()
            if (!unit.eggs.size) throw Error("No eggs after a basic attack")
            capture("eggs")
            const target = [...unit.eggs.keys()][0]
            unit.target = target
            unit.health = unit.maxHealth / 2
            const before = unit.health
            const eggs = unit.eggs.get(target).eggs
            unit.castAbility()
            const anim = unit.anims
            const key = anim.currentAnim.key
            const cast = { key, facing: unit.facing, frames: anim.currentAnim.frames.length, rate: anim.frameRate, repeat: anim.repeat,
                eggs, consumed: !unit.eggs.has(target), healed: unit.health > before, ants: unit.antlings.map(ant => ({
                    dx: ant.x - unit.x, dy: ant.y - unit.y, depth: ant.graphic.depth - unit.depth, aimed: ant.target === target,
                })) }
            let ticks = 0
            while (anim.isPlaying && anim.currentAnim.key === key && ticks < 60) {
                if (ticks === 0 || ticks === 10) capture(`cast-${ticks}`)
                else step()
                ticks++
            }
            capture("ants")
            return { images, cast, ticks, next: anim.currentAnim.key }
        } finally { game.loop.wake() }
    })
    for (const [name, data] of Object.entries(result.images)) writeFileSync(join(out, `battle-${mode}-${name}.png`), Buffer.from(data, "base64"))
    delete result.images
    const { cast } = result
    assert.equal(cast.key, `antonio-casting-${cast.facing}`)
    assert.deepEqual([cast.frames, cast.rate, cast.repeat], [7, 14, 0])
    assert(cast.consumed && cast.healed && cast.ants.length > cast.eggs)
    assert(cast.ants.every(ant => ant.aimed && Math.abs(ant.dx) <= 10 && Math.abs(ant.dy) <= 6 && ant.depth > 0))
    return result
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/antonio${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
    await portrait.waitFor()
    await portrait.evaluate((img) => img.decode())
    const result = await portrait.evaluate(async img => {
        const bytes = await (await fetch(img.currentSrc, { cache: "no-store" })).arrayBuffer()
        const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
        return { src: img.getAttribute("src"), complete: img.complete, natural: [img.naturalWidth, img.naturalHeight],
            rendered: [img.width, img.height], sha256: Array.from(hash, x => x.toString(16).padStart(2, "0")).join("") }
    })
    assert(result.complete && result.rendered[0] > 0)
    assert.deepEqual(result.natural, [64, 64])
    await page.getByRole("dialog").screenshot({ path: join(out, `history-${mode}.png`) })
    await button("Fechar histórico").click()
    await button("Fechar Menu").click()
    return result
}

async function switchVisual() {
    await button("Open debug menu").click()
    await page.getByLabel("antonio (SVG)", { exact: true }).click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

const snapshot = () =>
    page.evaluate(() => {
        const game = window.gri81Game
        const scene = game.scene.getScene("Game")
        const source = game.textures.get("antonio").source[0]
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
            antonioTexture: `${source.width}x${source.height}`,
            legacyChoice: localStorage.getItem("legacy-creature-visuals"),
        }
    })

// Measure an uninterrupted cast separately: advance Phaser's real animation
// state without AI retargeting. Render the peak before the next simulation step.
async function timedCast(mode) {
    const result = await page.evaluate(() => {
        const game = window.gri81Game
        const unit = window.gri81Antonio
        const scene = unit.scene
        const frames = new Set()
        const dt = 1000 / 60
        let tick = 0
        let peak
        game.loop.sleep()
        try {
            unit.target = scene.enemyTeam.getChildren()[0]
            unit.facing = "down"
            unit.castAbility()
            while (unit.anims.isPlaying && tick < 60) {
                frames.add(unit.anims.currentFrame.index)
                if (!peak && unit.anims.currentFrame.index === 4) {
                    game.renderer.preRender()
                    game.scene.render(game.renderer)
                    game.renderer.postRender()
                    peak = game.canvas.toDataURL().split(",")[1]
                }
                unit.anims.update(scene.time.now + ++tick * dt, dt)
            }
            return { frames: [...frames], tick, duration: Math.round(tick * dt), peak }
        } finally { game.loop.wake() }
    })
    writeFileSync(join(out, `bite-${mode}.png`), Buffer.from(result.peak, "base64"))
    delete result.peak
    assert.deepEqual(result.frames, [1, 2, 3, 4, 5, 6, 7])
    assert(Math.abs(result.tick - 30) <= 1)
    return result
}

const timing = process.env.GF_TIMING === "1"
async function compareTiming() {
    for (const mode of ["atlas", "legacy"]) {
        await page.goto(base)
        await page.evaluate(mode => {
            localStorage.clear()
            if (mode === "legacy") localStorage.setItem("legacy-creature-visuals", JSON.stringify(["antonio"]))
        }, mode)
        await page.reload()
        await button("Nova Masmorra").click()
        await waitGame()
        const setup = await prepareBattle()
        assert.equal(setup.texture.width === 576, mode === "legacy")
        const uninterrupted = await timedCast(mode)
        await prepareBattle()
        const attacks = await checkAttacks()
        const fight = await swarm(mode)
        evidence[mode] = { setup, uninterrupted, attacks, fight }
    }
    assert.deepEqual(evidence.atlas.uninterrupted, evidence.legacy.uninterrupted)
    assert.deepEqual(evidence.atlas.attacks.results, evidence.legacy.attacks.results)
    assert.equal(evidence.atlas.fight.ticks, evidence.legacy.fight.ticks)
}

async function checkMigration() {
    console.log("Preview")
    evidence.preview = await checkPreview()
    console.log("Load, combat and swarm")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() =>
        localStorage.setItem("gamerecords", JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: "antonio", id: "gri81-record", level: 1, items: [] }], traits: [] }]))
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
    evidence.swarm = await swarm()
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
    evidence.portrait.back = await captureHistory("atlas")
    assert.equal(evidence.portrait.back.sha256, evidence.portrait.atlas.sha256)
    assert.notEqual(evidence.portrait.legacy.sha256, evidence.portrait.atlas.sha256)
    for (const after of [legacy, back]) {
        assert.deepEqual(after.team, before.team)
        for (const key of ["floor", "gold", "lives", "bench", "store"]) assert.equal(after[key], before[key], key)
    }
    assert.equal(legacy.antonioTexture, "576x1280")
    assert.equal(back.antonioTexture, before.antonioTexture)
    evidence.reversal = {
        textures: { before: before.antonioTexture, legacy: legacy.antonioTexture, back: back.antonioTexture },
        legacyChoice: { legacy: legacy.legacyChoice, back: back.legacyChoice },
        sameTeam: true,
        sameFloorGoldLives: [before.floor, before.gold, before.lives],
        sameBenchAndStore: true,
    }
}

try {
    await (timing ? compareTiming() : checkMigration())
    assert.deepEqual(evidence.problems, [])
} catch (error) {
    evidence.problems.push(error.stack ?? String(error))
    await shot("failure").catch(() => undefined)
    console.error(error)
} finally {
    writeFileSync(join(out, timing ? "timing.json" : "antonio-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
