// Chromium checks adapted from GRI-36. The comparison and battle use the actual Phaser loader.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join } from "node:path"

const { chromium } = createRequire(process.env.GF_PLAYWRIGHT_ROOT ?? "/pw/package.json")("playwright")
const url = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const out = process.env.GF_OUT ?? "/out"
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
page.setDefaultTimeout(120_000)
const errors = []
page.on("pageerror", (error) => errors.push(error.message))
page.on("response", (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`) })
page.on("console", (msg) => {
    if (msg.text().startsWith("GRI-46:")) console.log(msg.text())
    if (["error", "warning"].includes(msg.type()) && /texture|atlas|frame|failed to process/i.test(msg.text())) errors.push(msg.text())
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
    Object.defineProperty(window, "__gri46Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

const button = (name) => page.getByRole("button", { name, exact: true })
const screenshot = (name) => page.locator("canvas").first().screenshot({ path: join(out, `${name}.png`) })
const waitScene = () => page.waitForFunction(() => window.__gri46Game?.scene.getScenes(true)[0]?.sys.isActive())
const waitGame = () => page.waitForFunction(() => window.__gri46Game?.scene.getScene("Game")?.sys.isActive())

const previewState = () => page.evaluate(() => {
    const scene = window.__gri46Game.scene.getScenes(true)[0]
    const sprites = scene.children.list.filter((object) => object.type === "Sprite").map((sprite) => ({
        key: sprite.anims.currentAnim.key,
        total: sprite.anims.getTotalFrames(),
        frame: sprite.anims.currentFrame.index,
        paused: sprite.anims.isPaused,
        allPresent: sprite.anims.currentAnim.frames.every((frame) => sprite.texture.has(frame.textureFrame)),
    }))
    return { sprites, missing: scene.children.list.filter((object) => object.text === "sem\nanimação").length }
})

async function preview() {
    await page.setViewportSize({ width: 2200, height: 1200 })
    await page.goto(new URL("/preview/creature-demonic", url).href)
    await waitScene()
    await button("1x (escala real)").click()
    await waitScene()
    await button("Alinhar no início").click()
    const aligned = await previewState()
    assert.equal(aligned.sprites.length, 36)
    assert.equal(aligned.missing, 4)
    assert.ok(aligned.sprites.every(({ frame, paused, allPresent }) => frame === 1 && paused && allPresent))
    await screenshot("preview-demonic-1x")
    await button("2x").click()
    await waitScene()
    await button("Ir ao impacto").click()
    const attacks = (await previewState()).sprites.filter(({ key }) => /-attacking[12]-/.test(key))
    assert.equal(attacks.length, 16)
    assert.ok(attacks.every(({ frame, total, paused }) => frame === 9 && total === 13 && paused))
    await screenshot("preview-demonic-impact")
    await button("Próximo quadro").click()
    assert.ok((await previewState()).sprites.filter(({ key }) => /-attacking[12]-/.test(key)).every(({ frame }) => frame === 10))
    await page.goto(new URL("/preview/creature-pilotos", url).href)
    await waitScene()
    await button("1x (escala real)").click()
    await waitScene()
    const pilots = (await previewState()).sprites
    assert.equal(pilots.filter(({ key }) => key.includes("atlas-demonic-")).length, 20)
    assert.ok(pilots.every(({ allPresent }) => allPresent))
    await button("Ir ao impacto").click()
    await screenshot("preview-pilotos-1x")
    await page.setViewportSize({ width: 1600, height: 1000 })
    return { compared: aligned.sprites.length, missing: aligned.missing, attacksAligned: attacks.length, pilots: pilots.length }
}

async function loadSamples() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.__gri46Game
        const rows = []
        for (const kind of ["legacy", "atlas"]) {
            const samples = []
            for (let index = 0; index < 7; index++) {
                const probe = `gri46-${kind}-${index}`
                const visual = migratedCreatureVisual("demonic", new Set(kind === "legacy" ? ["demonic"] : []))
                const scene = game.scene.add(probe, {}, true)
                scene.load.setPath("assets")
                const load = Object.fromEntries(["atlas", "json", "spritesheet"].map((method) => [method, (key, ...args) => {
                    const bust = (value) => typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${probe}` : value
                    scene.load[method](`${probe}-${key}`, ...args.map(bust))
                }]))
                visual.preload({ load })
                const started = performance.now()
                await new Promise((resolve, reject) => {
                    scene.load.once("loaderror", (file) => reject(new Error(`Load failed: ${file.src}`)))
                    scene.load.once("complete", resolve)
                    scene.load.start()
                })
                samples.push(Math.round((performance.now() - started) * 10) / 10)
                const texture = game.textures.get(`${probe}-${visual.textureKey}`)
                if (kind === "atlas") {
                    const data = scene.cache.json.get(`${probe}-${visual.textureKey}-atlas-data`)
                    const frames = Object.values(data.animations).flat()
                    if (!frames.length || frames.some((frame) => !texture.has(frame))) throw new Error("Demonic atlas metadata references missing frames")
                    scene.cache.json.remove(`${probe}-${visual.textureKey}-atlas-data`)
                } else if (!texture.has(208)) throw new Error("Legacy shooting row missing")
                game.textures.remove(texture.key)
                game.scene.remove(probe)
            }
            rows.push({ kind, samples, medianMs: [...samples].sort((a, b) => a - b)[3] })
        }
        return rows
    })
}

const readRun = () => page.evaluate(() => {
    const game = window.__gri46Game
    const scene = game.scene.getScene("Game")
    const source = game.textures.get("demonic").source[0]
    return {
        texture: [source.width, source.height],
        run: [scene.floor, scene.playerGold, scene.playerLives, scene.playerTeam.getChildren().map((unit) => [unit.name, unit.id, unit.level])],
        saves: ["progress", "characters", "bench", "store", "runjournal"].map((key) => localStorage.getItem(key)),
    }
})

async function showDemonic() {
    await page.evaluate(async () => {
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const scene = window.__gri46Game.scene.getScene("Game")
        const unit = MonsterRegistry.create("demonic", scene)
        scene.enemyTeam.add(unit)
        unit.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.28)
    })
}

async function battle({ boss = false, legacy = false } = {}) {
    const units = await page.evaluate(async ({ boss, legacy }) => {
        console.log("GRI-46: build mixed roster")
        const game = window.__gri46Game
        const scene = game.scene.getScene("Game")
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        console.log("GRI-46: clear existing units")
        for (const team of [scene.playerTeam, scene.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const place = (unit, team, index, y) => {
            team.add(unit)
            unit.refreshStats()
            unit.body.reset(scene.scale.width * (0.28 + index * 0.14), scene.scale.height * y)
        }
        for (const [index, name] of ["iago", "dranho", "arthas"].entries()) place(CharacterRegistry.create(name, scene, `gri46-${name}`), scene.playerTeam, index, 0.65)
        console.log("GRI-46: create enemies")
        const roster = ["demonic", "zombie", "skeleton", "demonic"]
        const enemies = roster.map((name, index) => {
            const unit = MonsterRegistry.create(name, scene)
            if (boss && index === 3) unit.makeBoss(unit.challengeRating * 4)
            place(unit, scene.enemyTeam, index, 0.3)
            return unit
        })
        const copies = enemies.filter((unit) => unit.name === "demonic")
        const [regular, last] = copies
        const animationCount = () => Object.keys(game.anims.anims.entries).length
        const before = animationCount()
        const extra = MonsterRegistry.create("demonic", scene)
        const shared = extra.texture === regular.texture && animationCount() === before
        extra.destroy()
        console.log("GRI-46: duplicate validated")
        const read = (unit) => ({ frame: unit.frame.name, origin: [unit.originX, unit.originY], source: [unit.frame.realWidth, unit.frame.realHeight], body: [unit.body.sourceWidth, unit.body.sourceHeight], scale: unit.baseScale, texture: unit.texture.key, depth: unit.depth })

        const attacks = []
        for (const unit of copies) {
            const land = unit.landAttack.bind(unit)
            unit.landAttack = () => {
                const launched = new Set(scene.projectiles.getChildren())
                land()
                const shots = scene.projectiles.getChildren().filter((shot) => !launched.has(shot) && shot.owner === unit)
                attacks.push({ action: unit.anims.currentAnim?.key, frame: unit.anims.currentFrame?.index, shots: shots.length, origin: shots.every((shot) => shot.startX === unit.x && shot.startY === unit.y) })
            }
        }
        const result = { shared, regular: read(regular), last: read(last), legacy }
        if (!scene.requestStartRound() || scene.state !== "fighting") throw new Error("Mixed roster did not start fighting")
        console.log("GRI-46: step the fight")
        // The same fixed-step loop as in GRI-36 keeps headless frame pacing out of the timing check.
        game.loop.sleep()
        let time = performance.now()
        const delta = 1000 / 60
        let depthSamples = 0
        try {
            for (let step = 0; step < 60 * 12 && scene.state === "fighting"; step++) {
                const rowsBefore = copies.map((unit) => scene.grid.worldToCell(unit.x, unit.y)?.row)
                time += delta
                game.headlessStep(time, delta)
                if (step % 30 === 0) {
                    for (const [index, unit] of copies.entries()) {
                        if (!unit.active) continue
                        const row = scene.grid.worldToCell(unit.x, unit.y)?.row
                        if (!row) continue
                        if (unit.depth !== row && unit.depth !== rowsBefore[index]) throw new Error(`Demonic depth ${unit.depth} does not match row ${row}`)
                        depthSamples++
                    }
                }
                if (attacks.length >= 2 && depthSamples > 0) break
            }
        } finally {
            game.loop.wake()
        }
        console.log(`GRI-46: ${attacks.length} attacks, ${depthSamples} depth samples`)
        return { ...result, attacks, depthSamples }
    }, { boss, legacy })
    assert.ok(units.shared)
    assert.deepEqual(units.regular.origin, [0.5, 0.75])
    assert.deepEqual(units.regular.source, [64, 64])
    assert.deepEqual(units.regular.body, [64, 64])
    assert.equal(units.regular.texture, "demonic")
    if (!legacy) assert.equal(units.regular.frame, "idle_down_0")
    if (boss) assert.ok(units.last.scale > units.regular.scale)
    assert.ok(units.depthSamples > 0)
    assert.ok(units.attacks.length >= 1, "No Demonic attacks landed in the mixed fight")
    assert.ok(units.attacks.every(({ action, frame, shots, origin }) => /demonic-attacking[12]-/.test(action) && frame === 9 && shots === 1 && origin), JSON.stringify(units.attacks))
    await screenshot(legacy ? "battle-demonic-legacy" : "battle-demonic-atlas")
    return units
}

async function verifyAll() {
    console.log("preview")
    const comparison = await preview()
    console.log("load and reversal")
    await page.goto(url)
    await button("Nova Masmorra").click()
    await waitGame()
    const load = await loadSamples()
    await page.evaluate(() => window.__gri46Game.scene.getScene("Game").saveProgress())
    const atlas = await readRun()
    await showDemonic()
    await screenshot("reversal-atlas")
    await button("Open debug menu").click()
    await page.getByLabel("demonic (LPC)", { exact: true }).check()
    await Promise.all([page.waitForEvent("load"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
    const legacy = await readRun()
    assert.deepEqual(legacy.run, atlas.run)
    assert.deepEqual(legacy.saves, atlas.saves)
    assert.deepEqual(legacy.texture, [832, 3456])
    assert.notDeepEqual(atlas.texture, legacy.texture)
    await showDemonic()
    await screenshot("reversal-legacy")
    console.log("legacy battle")
    const legacyBattle = await battle({ legacy: true })
    await page.evaluate(() => localStorage.clear()) // This is a disposable browser context, after recording the reversal.
    await page.goto(url)
    await button("Nova Masmorra").click()
    await waitGame()
    console.log("atlas battle with boss")
    const atlasBattle = await battle({ boss: true })
    assert.deepEqual(errors, [])
    writeFileSync(join(out, "demonic-check.json"), JSON.stringify({ browser: browser.version(), comparison, load, reversal: { atlas: atlas.texture, legacy: legacy.texture, saveUnchanged: true }, legacyBattle, atlasBattle }, null, 2) + "\n")
}

try {
    if (process.env.GF_ONLY === "battle") {
        await page.goto(url)
        await button("Nova Masmorra").click()
        await waitGame()
        const result = await battle({ boss: true })
        assert.deepEqual(errors, [])
        writeFileSync(join(out, "battle.json"), JSON.stringify(result, null, 2) + "\n")
    } else {
        await verifyAll()
    }
} finally {
    await browser.close()
}
