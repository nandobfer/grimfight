// Browser evidence using the same live Phaser capture as GRI-36 and history UI as GRI-87.
import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import { chromium } from "playwright"

const base = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const out = process.env.GF_OUT ?? process.cwd()
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const context = await browser.newContext({ viewport: { width: 1800, height: 1050 } })
const page = await context.newPage()
page.setDefaultTimeout(90000)
const errors = []
page.on("pageerror", error => errors.push(error.message))
page.on("response", response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`)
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
    Object.defineProperty(window, "evidenceGame", { get: () => games.findLast(game => game.canvas?.isConnected) })
})

const button = (name) => page.getByRole("button", { name, exact: true })
const shot = (name, locator = page.locator("canvas").first()) => locator.screenshot({ path: join(out, `${name}.png`) })
const gameReady = () => page.waitForFunction(() => window.evidenceGame?.scene.getScene("Game")?.sys.isActive())
const result = { browser: browser.version(), renderer: "Chromium headless / SwiftShader", preview: {}, errors }

async function checkPreview(view, expectedLegacy) {
    console.log(`Preview: ${view}`)
    await page.goto(new URL(`/preview/creature-${view}`, base).href)
    await button("1x (escala real)").click()
    await page.waitForFunction(() => window.evidenceGame?.scene.getScenes(true)[0]?.children.list.some(obj => obj.type === "Sprite"))
    await shot(`preview-${view}-1x`)
    await button("Pausar").click()
    await button("Ir ao impacto").click()
    const preview = await page.evaluate(() => {
        const objects = window.evidenceGame.scene.getScenes(true)[0].children.list
        const sprites = objects.filter(obj => obj.type === "Sprite")
        return {
            legacy: sprites.filter(sprite => sprite.texture.key.includes("preview-compare-legacy-")).length,
            atlas: sprites.filter(sprite => sprite.texture.key.includes("preview-compare-atlas-")).length,
            missingCasting: objects.filter(obj => obj.type === "Text" && /sem\s+animação/.test(obj.text)).length,
            allFramesPresent: sprites.every(sprite => sprite.anims.currentAnim?.frames.every(frame => sprite.texture.has(frame.textureFrame))),
            attacks: sprites.filter(sprite => /-attacking[12]-/.test(sprite.anims.currentAnim?.key)).length,
            impactLabels: objects.filter(obj => obj.type === "Text" && / impacto$/.test(obj.text)).length,
        }
    })
    result.preview[view] = preview
    assert.equal(preview.legacy, expectedLegacy)
    assert.ok(preview.atlas >= 20 && preview.allFramesPresent)
    assert.equal(preview.impactLabels, preview.attacks)
    if (view === "lizwan") assert.equal(preview.missingCasting, 4)
    await shot(`preview-${view}-impact`)
    if (view === "lizwan") await checkLizwanZoomAndStepping()
}

const pausedFrames = () => page.evaluate(() => {
    const objects = window.evidenceGame.scene.getScenes(true)[0].children.list
    return {
        sprites: objects.filter(obj => obj.type === "Sprite").map(sprite => ({ key: sprite.anims.currentAnim.key, index: sprite.anims.currentFrame.index, total: sprite.anims.currentAnim.frames.length, playing: sprite.anims.isPlaying })),
        missingCasting: objects.filter(obj => obj.type === "Text" && /sem\s+animação/.test(obj.text)).length,
    }
})

/** 2x zoom of the same comparison, then one frame forward and back on every paused animation. */
const comparisonScales = () => page.evaluate(() => {
    const sprites = window.evidenceGame.scene.getScenes(true)[0].children.list.filter(obj => obj.type === "Sprite")
    const variant = name => sprites.filter(sprite => sprite.texture.key.includes(`preview-compare-${name}-`)).map(sprite => [sprite.scaleX, sprite.scaleY])
    return { legacy: variant("legacy"), atlas: variant("atlas") }
})

function assertScale(scales, zoom) {
    for (const variant of ["legacy", "atlas"]) {
        assert.ok(scales[variant].length > 0, `${variant} sprites present`)
        assert.ok(scales[variant].every(([x, y]) => x === zoom && y === zoom), `${variant} sprites at ${zoom}x`)
    }
}

async function checkLizwanZoomAndStepping() {
    assertScale(await comparisonScales(), 1)
    await page.getByRole("button", { name: "2x", exact: true }).click()
    await page.waitForFunction(() => {
        const sprites = window.evidenceGame?.scene.getScenes(true)[0]?.children.list.filter(obj => obj.type === "Sprite") ?? []
        return sprites.length === 36 && sprites.every(sprite => sprite.scaleX === 2 && sprite.scaleY === 2)
    })
    const zoomed = await comparisonScales()
    assertScale(zoomed, 2)
    assert.equal(zoomed.legacy.length, 16)
    assert.equal(zoomed.atlas.length, 20)
    await button("Ir ao impacto").click()
    const impact = await pausedFrames()
    assert.equal(impact.missingCasting, 4)
    assert.ok(impact.sprites.every(sprite => !sprite.playing))
    await shot("preview-lizwan-impact-2x")

    await button("Próximo quadro").click()
    const next = await pausedFrames()
    await button("Quadro anterior").click()
    const back = await pausedFrames()
    for (const [index, sprite] of impact.sprites.entries()) {
        assert.equal(next.sprites[index].key, sprite.key)
        assert.equal(next.sprites[index].index, (sprite.index % sprite.total) + 1, `${sprite.key} advances one frame`)
        assert.equal(back.sprites[index].index, sprite.index, `${sprite.key} steps back to the impact frame`)
    }
    assert.equal(next.missingCasting, 4)
    assert.equal(back.missingCasting, 4)
    result.preview.lizwan2x = { sprites: impact.sprites.length, scale: { from: 1, to: 2, legacy: zoomed.legacy.length, atlas: zoomed.atlas.length }, missingCasting: impact.missingCasting, steppedForwardAndBack: true }
}

async function history(variant) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const dialog = page.getByRole("dialog")
    const avatar = dialog.locator(`img[src$="/lizwan${variant === "atlas" ? "-rig" : ""}.webp"]`).first()
    await avatar.waitFor()
    await page.waitForFunction(src => [...document.images].some(img => img.src === src && img.complete && img.naturalWidth), await avatar.evaluate(img => img.src))
    await shot(`history-${variant}`, dialog)
    const src = await avatar.getAttribute("src")
    await button("Fechar histórico").click()
    await button("Fechar Menu").click()
    return src
}

const readRun = () => {
    const game = window.evidenceGame
    const scene = game.scene.getScene("Game")
    const texture = game.textures.get("lizwan").source[0]
    return {
        run: { floor: scene.floor, gold: scene.playerGold, lives: scene.playerLives, units: scene.playerTeam.getChildren().map(unit => unit.getDto()) },
        page: [texture.width, texture.height],
        choice: localStorage.getItem("legacy-creature-visuals"),
    }
}

try {
    await checkPreview("lizwan", 16)
    await checkPreview("pilotos", 0)
    await page.goto(base)
    await page.evaluate(() => localStorage.setItem("gamerecords", JSON.stringify([{
        floor: 7, finishedAt: Date.now(), comp: ["lizwan", "iago", "arthas"].map(name => ({ name, id: name, level: 1, items: [] })), traits: [],
    }])))
    await page.reload()
    await button("Nova Masmorra").click()
    await gameReady()

    console.log("Measuring loader")
    result.load = await page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.evidenceGame
        const measure = async (legacy, sample) => {
            const key = `gri52-${legacy}-${sample}`
            const scene = game.scene.add(key, {}, true)
            scene.load.setPath("assets")
            const visual = migratedCreatureVisual("lizwan", new Set(legacy ? ["lizwan"] : []))
            const probeKey = id => `${key}:${id}`
            const url = path => `${path}${path.includes("?") ? "&" : "?"}probe=${key}-${Date.now()}`
            const load = {
                atlas: (id, image, data) => scene.load.atlas(probeKey(id), url(image), url(data)),
                json: (id, data) => scene.load.json(probeKey(id), url(data)),
                spritesheet: (id, image, config) => scene.load.spritesheet(probeKey(id), url(image), config),
            }
            visual.preload({ load })
            const start = performance.now()
            return new Promise((resolve, reject) => {
                scene.load.once("complete", (_loader, _loaded, failed) => {
                    const ms = Math.round((performance.now() - start) * 10) / 10
                    const texture = game.textures.get(probeKey("lizwan"))
                    const dataKey = probeKey("lizwan-atlas-data")
                    const data = scene.cache.json.get(dataKey)
                    const ready = legacy ? texture.has(286) : texture.has("idle_down_0") && data?.animations?.attacking1_down?.every(frame => texture.has(frame))
                    game.textures.remove(probeKey("lizwan"))
                    scene.cache.json.remove(dataKey)
                    game.scene.remove(key)
                    if (failed || !ready) reject(new Error(`Lizwan loader failed: ${key}`))
                    else resolve(ms)
                })
                scene.load.start()
            })
        }
        const samples = { legacy: [], atlas: [] }
        for (let sample = 0; sample < 7; sample++) {
            samples.legacy.push(await measure(true, sample))
            samples.atlas.push(await measure(false, sample))
        }
        return Object.fromEntries(Object.entries(samples).map(([kind, values]) => [kind, { samplesMs: values, medianMs: [...values].sort((a, b) => a - b)[3] }]))
    })

    console.log("Preparing roster")
    result.units = await page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.evidenceGame
        const scene = game.scene.getScene("Game")
        for (const team of [scene.playerTeam, scene.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const count = () => ({ textures: game.textures.getTextureKeys().filter(key => /^lizwan(?:-|$)/.test(key)).length, animations: game.anims.anims.keys().filter(key => key.startsWith("lizwan-")).length })
        const players = ["lizwan", "iago", "arthas", "dranho", "lizwan"]
        let first
        let second
        const units = players.map((name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri52-${index}`)
            const description = { name, texture: unit.texture.key, initialFrame: unit.frame.name, origin: [unit.originX, unit.originY], body: [unit.body.width, unit.body.height, unit.body.offset.x, unit.body.offset.y] }
            scene.playerTeam.add(unit)
            unit.refreshStats()
            scene.playerTeam.placeAt(unit, {
                x: scene.scale.width * (0.25 + index * 0.125),
                y: scene.scale.height * (index === 4 ? 0.79 : 0.67),
            })
            if (index === 0) first = count()
            if (index === 4) second = count()
            return description
        })
        for (const [index, name] of ["zombie", "skeleton", "slime", "zombie"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            scene.enemyTeam.add(unit)
            unit.refreshStats()
            unit.body.reset(scene.scale.width * (0.25 + index * 0.15), scene.scale.height * 0.29)
        }
        scene.playerTeam.normalizeBoardPlacements()
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
        return { units, first, second }
    })
    assert.deepEqual(result.units.first, { textures: 1, animations: 20 })
    assert.deepEqual(result.units.second, result.units.first)
    for (const unit of result.units.units.filter(unit => unit.name === "lizwan")) {
        assert.equal(unit.texture, "lizwan")
        assert.equal(unit.initialFrame, "idle_down_0")
        assert.deepEqual(unit.body, [64, 64, 0, 0])
        assert.deepEqual(unit.origin, [0.5, 0.75])
    }
    result.atlas = await page.evaluate(readRun)
    await shot("reversal-atlas")
    console.log("Switching visuals via debug menu")
    result.atlas.portrait = await history("atlas")
    await button("Open debug menu").click()
    await page.getByLabel("lizwan (LPC)", { exact: true }).check()
    await Promise.all([page.waitForEvent("load"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await gameReady()
    result.legacy = await page.evaluate(readRun)
    assert.deepEqual(result.legacy.run, result.atlas.run)
    assert.deepEqual(result.legacy.page, [832, 3456])
    assert.equal(result.legacy.choice, '["lizwan"]')
    await shot("reversal-legacy")
    result.legacy.portrait = await history("legacy")

    await button("Open debug menu").click()
    await page.getByLabel("lizwan (LPC)", { exact: true }).uncheck()
    await Promise.all([page.waitForEvent("load"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await gameReady()
    assert.deepEqual(await page.evaluate(readRun), { run: result.atlas.run, page: result.atlas.page, choice: null })

    console.log("Checking poison in combat")
    result.poisonHits = await page.evaluate(async () => {
        const { Dot } = await import("/src/game/objects/StatusEffect/Dot.ts")
        const game = window.evidenceGame
        const scene = game.scene.getScene("Game")
        const attackers = scene.playerTeam.getChildren().filter(unit => unit.name === "lizwan")
        const targets = scene.enemyTeam.getChildren().filter(unit => unit.active)
        if (attackers.length !== 2 || targets.length < 2 || !scene.requestStartRound()) throw new Error("The combat roster was not ready")
        const hits = []
        const delta = 1000 / 60
        let time = performance.now()
        game.loop.sleep()
        for (const [index, attacker] of attackers.entries()) {
            const target = targets[index]
            const variant = index === 0 ? "attacking1" : "attacking2"
            target.body.reset(attacker.x, attacker.y - 44)
            attacker.target = target
            const choose = attacker.getAttackingAnimation
            attacker.getAttackingAnimation = () => variant
            const land = attacker.landAttack
            attacker.landAttack = function () {
                const victim = this.target
                const count = () => [...(victim?.statusEffects ?? [])].filter(effect => effect instanceof Dot && effect.damageType === "poison").length
                const before = count()
                land.call(this)
                if (count() > before) hits.push({ id: this.id, frame: this.anims.currentFrame.index, action: this.anims.currentAnim.key, depth: this.depth, target: victim.name })
            }
            attacker.startAttack()
            attacker.getAttackingAnimation = choose
        }
        // Advance the actual game loop in fixed steps, independent of the host's render speed.
        for (let step = 0; step < 240 && new Set(hits.map(hit => hit.id)).size < 2; step++) {
            time += delta
            game.headlessStep(time, delta)
        }
        game.step(time + delta, delta)
        return hits
    })
    assert.equal(new Set(result.poisonHits.map(hit => hit.id)).size, 2)
    assert.ok(result.poisonHits.every(hit => hit.frame === 5 && Number.isFinite(hit.depth)))
    await shot("battle-lizwan")
    assert.deepEqual(errors, [])
} catch (error) {
    await page.screenshot({ path: join(out, "failure.png") }).catch(() => {})
    throw error
} finally {
    await writeFile(join(out, "check.json"), `${JSON.stringify(result, null, 2)}\n`)
    await browser.close()
}
