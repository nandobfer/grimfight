// Adapted from GRI-36 and GRI-87. Uses the actual Vite manifest, Phaser loaders and debug menu.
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
    Object.defineProperty(window, "gri57Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // The comparison is larger than the viewport. Copy the rendered canvas immediately after
    // Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(() => new Promise((resolve) => {
        const game = window.gri57Game
        game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
    }))
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) => page.waitForFunction((scale) => {
    const scene = window.gri57Game?.scene.getScenes(true)[0]
    return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
}, zoom)
const previewSprites = () => page.evaluate(() => window.gri57Game.scene.getScenes(true)[0].children.list
    .filter((object) => object.anims?.currentAnim).map((sprite) => ({
        texture: sprite.texture.key, animation: sprite.anims.currentAnim.key, index: sprite.anims.currentFrame.index,
        paused: sprite.anims.isPaused, present: sprite.anims.currentAnim.frames.every(({ textureFrame }) => sprite.texture.has(textureFrame)),
    })))
const button = (name) => page.getByRole("button", { name, exact: true })

async function checkPreview() {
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
    assert.equal(pilots.length, 80)
    assert.equal(pilots.filter(({ texture }) => texture.endsWith("-arthas")).length, 20)
    await canvasShot("preview-pilotos-impact")
    return { legacy: legacy.length, atlas: atlas.length, pilots: pilots.length, impact: { legacy: 4, atlas: 7 } }
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri57Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri57Game
        const modes = ["atlas", "legacy"]
        const results = {}
        for (const mode of modes) {
            const samples = []
            let pages
            for (let sample = 0; sample < 5; sample++) {
                const prefix = `gri57-probe-${mode}-${sample}`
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
        const game = window.gri57Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri57-${index}`)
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
        window.gri57Arthas = arthas
        return { resources, frame: arthas.frame.name }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri57Arthas
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri57Game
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
                    extent = Math.max(extent, unit.frame.cutWidth)
                    const { x, y } = unit.body.offset
                    if (x !== before.x || y !== before.y || unit.body.sourceWidth !== before.w || unit.body.sourceHeight !== before.h || unit.width !== 64 || unit.height !== 64 || unit.originX !== 0.5 || unit.originY !== 0.75 || unit.depth !== depth) {
                        throw new Error(`Geometry changed during ${variant}`)
                    }
                }
                results.push({ variant, hits, expected: unit.getAttackAnimationImpactFrame(variant), widestTrim: extent })
            }
        } finally {
            unit.getAttackingAnimation = variantFor
            unit.landAttack = land
            game.loop.wake()
        }
        return { before, depth, results }
    })
}

async function captureSwing(glow) {
    const state = await page.evaluate((activeGlow) => {
        const unit = window.gri57Arthas
        const restore = unit.update
        unit.update = () => undefined
        if (activeGlow) unit.addGlow(0x66ddff, 1)
        unit.play("arthas-attacking1-left")
        const impact = unit.getAttackAnimationImpactFrame("attacking1")
        unit.anims.pause(unit.anims.currentAnim.frames[impact - 1])
        window.gri57RestoreSwing = () => {
            unit.update = restore
            unit.removeAuraGlow()
            unit.idle()
        }
        return { frame: unit.frame.name, glow: Boolean(unit.auraGlow), pipeline: unit.pipeline.name }
    }, glow)
    try { await shot(glow ? "swing-glow" : "swing") }
    finally { await page.evaluate(() => window.gri57RestoreSwing()) }
    return state
}

async function checkFrostStrike() {
    const fx = await page.evaluate(() => {
        const unit = window.gri57Arthas
        const scene = unit.scene
        const game = window.gri57Game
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
        finishedAt: Date.now(), floor: 12, comp: [{ name: "arthas", id: "gri57-record", level: 1, items: [] }], traits: [],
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
        assert(attack.widestTrim > 64)
    }
    evidence.swings = [await captureSwing(false), await captureSwing(true)]
    evidence.frostStrike = await checkFrostStrike()
    await page.evaluate(() => window.gri57Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.gri57Game.scene.getScene("Game").state === "fighting")
    await shot("battle-arthas")
    // Start a separate prepared run for the reversal so combat rewards do not enter the comparison.
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    await prepareBattle()
    evidence.portrait = { atlas: await captureHistory("atlas") }
    const snapshot = () => page.evaluate(() => {
        const game = window.gri57Game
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
