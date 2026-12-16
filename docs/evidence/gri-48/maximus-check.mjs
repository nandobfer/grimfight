import assert from "node:assert/strict"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "playwright"

const url = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const out = process.env.GF_OUT ?? "."
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.setDefaultTimeout(30000)
page.setDefaultNavigationTimeout(120000)
const problems = []
const evidence = { checkedAt: new Date().toISOString(), browser: browser.version(), renderer: "Chromium headless / SwiftShader" }
const capture = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const captureCanvas = (name) => page.locator("canvas").first().screenshot({ path: join(out, `${name}.png`) })
const button = (name) => page.getByRole("button", { name, exact: true })

page.on("pageerror", (error) => problems.push(error.message))
page.on("response", (response) => {
    if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`)
})
// Observe the actual Phaser instance, as in the GRI-36 evidence run.
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
            if (this.textures && this.anims && this.scene) games.push(this)
        },
    })
    Object.defineProperty(window, "gri48Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

async function preview() {
    await page.goto(new URL("/preview/creature-maximus", url).href)
    const waitZoom = (zoom) => page.waitForFunction((zoom) => window.gri48Game?.scene.getScenes(true)[0]?.children.list
        .some((object) => object.type === "Text" && object.text.endsWith(`  ·  ${zoom}x`)), zoom)
    const sprites = () => page.evaluate(() => window.gri48Game.scene.getScenes(true)[0].children.list
        .filter((object) => object.type === "Sprite")
        .map(({ anims, texture }) => ({ texture: texture.key, key: anims.currentAnim.key, frame: anims.currentFrame.index, paused: anims.isPaused,
            framesExist: anims.currentAnim.frames.every((frame) => texture.has(frame.textureFrame)) })))
    await page.waitForFunction(() => window.gri48Game?.scene.getScenes(true)[0]?.children.list.filter((object) => object.type === "Sprite").length === 36)
    await button("1x (escala real)").click()
    await waitZoom(1)
    const matrix = await sprites()
    assert.equal(matrix.filter((sprite) => sprite.texture.includes("preview-compare-legacy")).length, 16)
    const atlas = matrix.filter((sprite) => sprite.texture.includes("preview-compare-atlas"))
    for (const action of ["idle", "walking", "attacking1", "attacking2", "casting"]) {
        for (const direction of ["up", "left", "down", "right"]) assert(atlas.some((sprite) => sprite.key.endsWith(`-${action}-${direction}`)))
    }
    assert(matrix.every((sprite) => sprite.framesExist))
    const missingCasting = await page.evaluate(() => window.gri48Game.scene.getScenes(true)[0].children.list
        .filter((object) => object.type === "Text" && /sem\s+animação/i.test(object.text)).length)
    assert(missingCasting >= 4)
    await captureCanvas("preview-1x")
    await button("2x").click()
    await waitZoom(2)
    await button("Pausar").click()
    await button("Alinhar no início").click()
    await page.waitForFunction(() => window.gri48Game?.scene.getScenes(true)[0]?.children.list.some((object) => object.anims?.isPaused))
    assert((await sprites()).every((sprite) => sprite.frame === 1 && sprite.paused))
    await button("Próximo quadro").click()
    assert((await sprites()).every((sprite) => sprite.frame === 2 && sprite.paused))
    await button("Ir ao impacto").click()
    const impact = (await sprites()).filter((sprite) => /-attacking[12]-/.test(sprite.key))
    assert.equal(impact.length, 16)
    for (const sprite of impact) assert.equal(sprite.frame, 5)
    await captureCanvas("preview-impact-2x")
    await page.goto(new URL("/preview/creature-pilotos", url).href)
    await page.waitForFunction(() => window.gri48Game?.scene.getScenes(true)[0]?.children.list.some((object) => /atlas-maximus/.test(object.texture?.key)))
    await button("1x (escala real)").click()
    await waitZoom(1)
    await captureCanvas("preview-pilotos")
    return { atlasAnimations: atlas.length, legacyAnimations: matrix.length - atlas.length, missingCasting, impact }
}

async function gameReady() {
    await button("Open debug menu").waitFor({ timeout: 120000 })
    await page.waitForFunction(() => window.gri48Game?.scene.getScene("Game")?.sys.isActive())
}

async function battle() {
    const result = await page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const { MagicShieldFx } = await import("/src/game/fx/MagicShieldFx.ts")
        const game = window.gri48Game
        const scene = game.scene.getScene("Game")
        const position = (unit, x, y) => { unit.body.reset(scene.scale.width * x, scene.scale.height * y); unit.refreshStats(); return unit }
        for (const team of [scene.playerTeam, scene.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        for (const [index, name] of ["maximus", "maximus", "dranho", "iago", "arthas"].entries()) {
            const unit = CharacterRegistry.create(name, scene, `gri48-${index}`)
            scene.playerTeam.add(unit)
            position(unit, 0.3 + index * 0.10, 0.72)
        }
        for (const [index, name] of ["zombie", "zombie", "skeleton"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            scene.enemyTeam.add(unit)
            position(unit, 0.35 + index * 0.12, 0.30)
        }
        const [maximus] = scene.playerTeam.getChildren()
        const [target] = scene.enemyTeam.getChildren()
        const resources = () => ({ textures: game.textures.getTextureKeys().filter((key) => key === "maximus" || key.startsWith("maximus-")).length,
            animations: game.anims.anims.keys().filter((key) => key.startsWith("maximus-")).length })
        const before = resources()
        CharacterRegistry.create("maximus", scene, "gri48-probe").destroy()
        const initial = { frame: maximus.frame.name, texture: maximus.texture.key, origin: [maximus.originX, maximus.originY], size: [maximus.width, maximus.height],
            body: [maximus.body.width, maximus.body.height, maximus.body.offset.x, maximus.body.offset.y] }
        const attacks = []
        const saved = { getAttackingAnimation: maximus.getAttackingAnimation, landAttack: maximus.landAttack, target: maximus.target }
        game.loop.sleep()
        let time = performance.now()
        const step = () => { time += 1000 / 60; game.headlessStep(time, 1000 / 60) }
        try {
            for (const action of ["attacking1", "attacking2"]) {
                const hits = []
                maximus.target = target
                maximus.getAttackingAnimation = () => action
                maximus.landAttack = () => hits.push(maximus.anims.currentFrame.index)
                maximus.startAttack()
                for (let count = 0; count < 600 && maximus.attacking; count++) step()
                attacks.push({ action, hits, configured: maximus.getAttackAnimationImpactFrame(action) })
            }
            Object.assign(maximus, saved)
            // Raise Shield through the normal flow: mana from regeneration and hits until the bar is full.
            // Nobody dies, so the reference fight lasts until Maximus casts.
            for (const unit of [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]) unit.takeDamage = () => 0
            scene.requestStartRound()
            for (let count = 0; count < 20 && scene.state !== "fighting"; count++) step()
            const existing = new Set(scene.children.list.filter((object) => object instanceof MagicShieldFx))
            let shieldBefore = maximus.shield
            let rowBefore
            let cast
            // Mana when the cast starts, before startCastingAbility empties the bar.
            const manaAtCastStart = []
            const startCasting = maximus.startCastingAbility
            maximus.startCastingAbility = function () {
                manaAtCastStart.push(this.mana)
                return startCasting.call(this)
            }
            maximus.once("cast", () => {
                const effects = scene.children.list.filter((object) => object instanceof MagicShieldFx && !existing.has(object))
                cast = { at: [maximus.x, maximus.y], effectsAt: effects.map((effect) => [effect.x, effect.y]), shieldBefore, shieldAfter: maximus.shield,
                    manaAtCastStart: [...manaAtCastStart], manaAfter: maximus.mana, maxMana: maximus.maxMana, state: scene.state, row: scene.grid.worldToCell(maximus.x, maximus.y)?.row, rowBefore, depth: maximus.depth }
            })
            let steps = 0
            for (; steps < 60 * 60 && !cast; steps++) {
                shieldBefore = maximus.shield
                rowBefore = scene.grid.worldToCell(maximus.x, maximus.y)?.row
                step()
            }
            return { initial, before, after: resources(), attacks, cast: cast && { ...cast, afterSeconds: Math.round((steps / 60) * 10) / 10 } }
        } finally {
            game.loop.wake()
        }
    })
    assert.deepEqual(result.initial, { frame: "idle_down_0", texture: "maximus", origin: [0.5, 0.75], size: [64, 64], body: [64, 64, 0, 0] })
    assert.deepEqual(result.before, { textures: 1, animations: 20 })
    assert.deepEqual(result.after, result.before)
    for (const attack of result.attacks) assert.deepEqual(attack.hits, [attack.configured])
    assert(result.cast, "Maximus never cast Raise Shield from his mana")
    assert.equal(result.cast.state, "fighting")
    assert.deepEqual(result.cast.manaAtCastStart, [result.cast.maxMana])
    assert.equal(result.cast.manaAfter, 0)
    assert(result.cast.row > 0)
    assert([result.cast.row, result.cast.rowBefore].includes(result.cast.depth))
    assert(result.cast.shieldAfter > result.cast.shieldBefore)
    // The second Maximus of the roster may fill his bar in the same frame and add his own shield FX.
    assert(result.cast.effectsAt.some(([x, y]) => x === result.cast.at[0] && y === result.cast.at[1]), "no Raise Shield FX at Maximus's position")
    await capture("battle")
    return result
}

async function loadTimes() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri48Game
        const rows = []
        for (const legacy of [true, false]) {
            const visual = migratedCreatureVisual("maximus", new Set(legacy ? ["maximus"] : []))
            const samples = []
            for (let run = 0; run < 7; run++) {
                const id = `gri48-${legacy}-${run}`
                const scene = game.scene.add(id, {}, true)
                scene.load.setPath("assets")
                const load = new Proxy(scene.load, {
                    get(target, property) {
                        return (key, ...args) => target[property](`${id}:${key}`, ...args.map((value) => typeof value === "string"
                            ? `${value}${value.includes("?") ? "&" : "?"}probe=${id}` : value))
                    },
                })
                const done = new Promise((resolve, reject) => {
                    scene.load.once("loaderror", (file) => reject(new Error(`Phaser failed to load ${file.src}`)))
                    scene.load.once("complete", () => resolve(performance.now()))
                })
                visual.preload({ load })
                const start = performance.now()
                scene.load.start()
                const elapsed = await done - start
                const texture = game.textures.get(`${id}:maximus`)
                const { width, height } = texture.source[0]
                if (!legacy) {
                    const data = game.cache.json.get(`${id}:maximus-atlas-data`)
                    if (data.meta.creature !== "maximus" || Object.keys(data.animations).length !== 20 ||
                        !Object.values(data.animations).flat().every((frame) => texture.has(frame))) throw new Error("Maximus atlas animation data or texture frames are incomplete")
                }
                samples.push({ ms: elapsed, width, height })
                game.scene.remove(id)
                game.textures.remove(`${id}:maximus`)
                if (!legacy) game.cache.json.remove(`${id}:maximus-atlas-data`)
            }
            const { width, height } = samples[0]
            if (legacy ? width !== 832 || height !== 3456 : width === 832 && height === 3456) throw new Error("Phaser loaded the wrong Maximus texture page")
            rows.push({ visual: legacy ? "LPC" : "atlas", width, height, rgbaBytes: width * height * 4,
                medianMs: samples.map(({ ms }) => ms).sort((a, b) => a - b)[3], samples })
        }
        return rows
    })
}

async function reversal() {
    const read = () => page.evaluate(() => {
        const game = window.gri48Game
        const scene = game.scene.getScene("Game")
        const keys = ["progress", "characters", "bench", "store", "runjournal"]
        const unit = scene.playerTeam.getChildren().find((creature) => creature.name === "maximus")
        const { width, height } = unit.texture.source[0]
        return { saved: keys.map((key) => localStorage.getItem(key)), dto: unit.getDto(), texture: [width, height],
            choice: localStorage.getItem("legacy-creature-visuals") }
    })
    await page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const scene = window.gri48Game.scene.getScene("Game")
        const unit = CharacterRegistry.create("maximus", scene, "gri48-saved")
        scene.playerTeam.add(unit)
        unit.body.reset(scene.scale.width / 2, scene.scale.height * 0.72)
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const variants = []
    for (const [label, file] of [["atlas", "maximus-rig.webp"], ["legacy", "maximus.webp"], ["restored", "maximus-rig.webp"]]) {
        if (label !== "atlas") {
            await button("Open debug menu").click()
            await page.getByLabel("maximus (LPC)", { exact: true }).click()
            await Promise.all([page.waitForEvent("load"), button("aplicar e recarregar").click()])
            await button("Continuar").click({ timeout: 120000 })
            await gameReady()
        }
        const variant = await read()
        await capture(`reversal-${label}`)
        await button("Open menu").click()
        await button("Histórico").click()
        await page.getByRole("tab", { name: /Runs/ }).click()
        const image = page.getByRole("dialog").locator(`img[src$="/portraits/${file}"]`).first()
        await image.waitFor()
        variant.portrait = await image.evaluate(async (img) => {
            await img.decode()
            const rect = img.getBoundingClientRect()
            return { src: img.getAttribute("src"), width: rect.width, radius: getComputedStyle(img.parentElement).borderRadius }
        })
        assert.equal(variant.portrait.width, 48)
        assert.equal(variant.portrait.radius, "50%")
        await page.getByRole("dialog").screenshot({ path: join(out, `history-${label}.png`) })
        await button("Fechar histórico").click()
        await button("Fechar Menu").click()
        variants.push({ label, ...variant })
    }
    const [atlas, legacy, restored] = variants
    assert.deepEqual(legacy.saved, atlas.saved)
    assert.deepEqual(restored.saved, atlas.saved)
    assert.deepEqual(legacy.dto, atlas.dto)
    assert.deepEqual(restored.dto, atlas.dto)
    assert.deepEqual(legacy.texture, [832, 3456])
    assert.deepEqual(restored.texture, atlas.texture)
    assert.equal(legacy.choice, '["maximus"]')
    assert.equal(restored.choice, null)
    return variants.map(({ saved, ...variant }) => ({ ...variant, runKeysIdentical: true }))
}

try {
    evidence.preview = await preview()
    await page.goto(url)
    await button("Nova Masmorra").click()
    await gameReady()
    evidence.load = await loadTimes()
    evidence.battle = await battle()
    await page.goto(url)
    await page.evaluate(() => localStorage.clear())
    await page.evaluate(() => localStorage.setItem("gamerecords", JSON.stringify([{
        finishedAt: Date.now(), floor: 12, comp: [{ name: "maximus", id: "gri48-record", level: 1, items: [] }], traits: [],
    }])))
    await page.reload()
    await button("Nova Masmorra").click()
    await gameReady()
    evidence.reversal = await reversal()
} catch (error) {
    problems.push(error.stack)
    await capture("failure")
} finally {
    writeFileSync(join(out, "maximus-check.json"), JSON.stringify({ ...evidence, problems }, null, 2) + "\n")
    await browser.close()
}
if (problems.length) {
    console.error(problems.join("\n"))
    process.exitCode = 1
}
