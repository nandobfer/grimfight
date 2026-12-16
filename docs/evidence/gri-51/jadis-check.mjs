// Run with Playwright 1.65.1 against this checkout's Vite dev server. GF_URL and GF_OUT are optional.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "playwright"

const base = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const out = process.env.GF_OUT ?? "."
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const context = await browser.newContext({ viewport: { width: 2450, height: 1250 } })
const page = await context.newPage()
page.setDefaultTimeout(90000)
page.setDefaultNavigationTimeout(120000)
const result = { browser: browser.version(), errors: [] }
page.on("pageerror", (error) => result.errors.push(error.message))
page.on("response", (response) => { if (response.status() >= 400) result.errors.push(`${response.status()} ${response.url()}`) })
await page.addInitScript(() => {
    if (!localStorage.getItem("gamerecords")) localStorage.setItem("gamerecords", JSON.stringify([{
        finishedAt: Date.now(), floor: 12, comp: [{ name: "jadis", id: "gri51-record", level: 1, items: [] }], traits: [],
    }]))
    const games = []
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true, enumerable: true })
            if (this.textures && this.anims && this.scene) games.push(this)
        },
    })
    Object.defineProperty(window, "__gri51Game", { get: () => games.findLast((game) => game.canvas?.isConnected) })
})

const button = (name) => page.getByRole("button", { name, exact: true })
const shot = (name, locator = page.locator("canvas").first()) => locator.screenshot({ path: join(out, `${name}.png`), timeout: 60000 })
async function waitForGame() {
    await button("Open debug menu").waitFor({ timeout: 90000 })
    await page.waitForFunction(() => window.__gri51Game?.scene.getScene("Game")?.sys.isActive())
}
const previewRows = () => page.evaluate(() => window.__gri51Game.scene.getScenes(true)[0].children.list
    .filter((object) => object.type === "Sprite" && object.anims.currentAnim)
    .map((sprite) => ({ key: sprite.anims.currentAnim.key, frame: sprite.anims.currentFrame.index,
        frames: sprite.anims.currentAnim.frames.map((frame) => frame.textureFrame),
        allPresent: sprite.anims.currentAnim.frames.every((frame) => sprite.texture.has(frame.textureFrame)) })))

async function previewChecks() {
    result.preview = {}
    for (const name of ["jadis", "pilotos"]) {
        console.log(`preview: ${name}`)
        await page.goto(new URL(`/preview/creature-${name}`, base).href, { waitUntil: "commit" })
        const expected = name === "jadis" ? 40 : 80
        for (const [zoom, label] of [[1, "1x (escala real)"], [2, "2x"]]) {
            await button(label).click()
            await page.waitForFunction((count) => window.__gri51Game?.scene.getScenes(true)[0]?.children.list.filter((object) => object.type === "Sprite" && object.anims.currentAnim).length === count, expected)
            if (await button("Pausar").isVisible()) await button("Pausar").click()
            await button("Alinhar no início").click()
            const initial = await previewRows()
            assert(initial.every((row) => row.allPresent && row.frame === 1))
            await button("Próximo quadro").click()
            assert((await previewRows()).some((row) => row.frame > 1))
            await button("Ir ao impacto").click()
            const rows = await previewRows()
            assert.equal(rows.length, expected)
            assert(rows.some((row) => row.key.includes("jadis") && row.key.endsWith("-casting-down")))
            const impacts = rows.filter((row) => /-attacking[12]-/.test(row.key))
            const labels = await page.evaluate(() => window.__gri51Game.scene.getScenes(true)[0].children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length)
            assert.equal(labels, impacts.length)
            if (name === "jadis") {
                const atlas = await (await page.request.get(new URL("/assets/spritesheets/characters/jadis-rig.json", base).href)).json()
                for (const key of ["attacking1", "attacking2"]) {
                    const row = { key, ...atlas.meta.legacy.attacks[key] }
                    for (const [column, direction] of ["up", "left", "down", "right"].entries()) {
                        const clip = rows.find(({ key }) => key.includes("legacy") && key.endsWith(`-${row.key}-${direction}`))
                        assert.deepEqual(clip.frames, Array.from({ length: row.usedFramesPerRow }, (_, index) => row.startingFrame + column * 13 + index))
                        if (row.impactFrame) assert.equal(clip.frame, row.impactFrame)
                    }
                }
            }
            result.preview[`${name}-${zoom}x`] = { animations: rows.length, impacts: labels }
            await shot(`preview-${name}-${zoom}x`)
        }
    }
}

async function gameChecks() {
    console.log("start run")
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.goto(base, { waitUntil: "commit" })
    await button("Nova Masmorra").click()
    console.log("new run requested")
    await waitForGame()

    console.log("load probes")
    result.load = await page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.__gri51Game
        const scene = game.scene.getScene("Game")
        scene.load.setPath("assets")
        const rows = {}
        for (const mode of ["legacy", "atlas"]) {
            const visual = migratedCreatureVisual("jadis", new Set(mode === "legacy" ? ["jadis"] : []))
            const samples = []
            for (let run = 0; run < 5; run++) {
                const key = `probe-${mode}-${run}`
                const load = Object.fromEntries(["atlas", "json", "spritesheet"].map((method) => [method, (name, ...args) => scene.load[method](`${key}-${name}`, ...args.map((arg) => typeof arg === "string" ? `${arg}${arg.includes("?") ? "&" : "?"}${key}` : arg))]))
                visual.preload({ load })
                const start = performance.now()
                await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error(`Loader did not complete: ${key}`)), 15000)
                    scene.load.once("complete", () => { clearTimeout(timer); resolve() })
                    scene.load.start()
                })
                samples.push(+(performance.now() - start).toFixed(1))
                if (!game.textures.exists(`${key}-jadis`)) throw new Error(`No texture loaded for ${mode}`)
                if (mode === "atlas" && Object.keys(scene.cache.json.get(`${key}-jadis-atlas-data`).animations).length !== 20) throw new Error("Missing atlas animations")
                game.textures.remove(`${key}-jadis`)
                scene.cache.json.remove(`${key}-jadis-atlas-data`)
            }
            rows[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[2] }
        }
        return rows
    })

    console.log("battle")
    result.battle = await page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.__gri51Game
        const scene = game.scene.getScene("Game")
        for (const team of [scene.playerTeam, scene.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const players = ["jadis", "dranho", "iago", "melo", "arthas"].map((name, i) => {
            const unit = CharacterRegistry.create(name, scene, `gri51-${name}`)
            scene.playerTeam.add(unit)
            unit.refreshStats()
            unit.body.reset(scene.scale.width * (0.20 + 0.15 * i), scene.scale.height * 0.66)
            return unit
        })
        const enemies = ["zombie", "skeleton"].map((name, i) => {
            const unit = MonsterRegistry.create(name, scene)
            scene.enemyTeam.add(unit)
            unit.refreshStats()
            unit.body.reset(scene.scale.width * (0.25 + 0.5 * i), scene.scale.height * 0.34)
            return unit
        })
        const [jadis] = players
        const [target] = enemies
        window.__gri51Impacts = []
        const landAttack = jadis.landAttack.bind(jadis)
        jadis.landAttack = () => {
            const impact = { key: jadis.anims.currentAnim.key, frame: jadis.anims.currentFrame.index,
                depth: jadis.depth, row: scene.grid.worldToCell(jadis.x, jadis.y)?.row }
            landAttack()
            const shard = scene.projectiles.getChildren().find((projectile) => projectile.owner === jadis && projectile.texture?.key === "ice1" && projectile.x === jadis.x && projectile.y === jadis.y)
            window.__gri51Impacts.push({ ...impact, shardFromCaster: Boolean(shard) })
        }
        const resources = () => [game.textures.getTextureKeys().filter((key) => key === "jadis").length, game.anims.anims.keys().filter((key) => key.startsWith("jadis-")).length]
        const before = resources()
        const copy = CharacterRegistry.create("jadis", scene, "gri51-copy")
        copy.destroy()
        const after = resources()
        const units = [...players, ...enemies].map((unit) => ({ name: unit.name, texture: unit.texture.key, frame: unit.frame.name,
            origin: [unit.originX, unit.originY], size: [unit.width, unit.height], body: [unit.body.width, unit.body.height, unit.body.offset.x, unit.body.offset.y] }))
        return { before, after, units, target: target.name }
    })
    assert.deepEqual(result.battle.before, [1, 20])
    assert.deepEqual(result.battle.after, result.battle.before)
    assert.deepEqual(result.battle.units[0], { name: "jadis", texture: "jadis", frame: "idle_down_0", origin: [0.5, 0.75], size: [64, 64], body: [64, 64, 0, 0] })
    result.battle.impacts = await page.evaluate(() => {
        const game = window.__gri51Game
        const scene = game.scene.getScene("Game")
        const jadis = scene.playerTeam.getChildren().find((unit) => unit.name === "jadis")
        const target = scene.enemyTeam.getChildren().find((unit) => unit.name === "zombie")
        if (!scene.requestStartRound()) throw new Error(`Round did not start (${scene.state})`)
        const getAttackingAnimation = jadis.getAttackingAnimation
        game.loop.sleep()
        try {
            for (const variant of ["attacking1", "attacking2"]) {
                jadis.target = target
                jadis.updateDepth()
                jadis.getAttackingAnimation = () => variant
                jadis.startAttack()
                for (let frame = 0; jadis.attacking && frame < 180; frame++) jadis.anims.update(frame * 16.67, 16.67)
                if (jadis.attacking) throw new Error(`Attack did not finish: ${variant}`)
            }
            return window.__gri51Impacts
        } finally {
            jadis.getAttackingAnimation = getAttackingAnimation
            game.loop.wake()
        }
    })
    assert.equal(result.battle.impacts.length, 2)
    const battleAtlas = await (await page.request.get(new URL("/assets/spritesheets/characters/jadis-rig.json", base).href)).json()
    for (const impact of result.battle.impacts) {
        assert(impact.shardFromCaster)
        assert.equal(impact.frame, battleAtlas.clips[impact.key.replace("jadis-", "").replace("-", "_")].impactFrame)
        if (impact.row) assert.equal(impact.depth, impact.row)
    }
    // The mana fills during an attack's anticipation: the storm starts, the attack still lands, then she channels.
    result.battle.castMidAttack = await page.evaluate(() => {
        const game = window.__gri51Game
        const scene = game.scene.getScene("Game")
        const jadis = scene.playerTeam.getChildren().find((unit) => unit.name === "jadis")
        const target = scene.enemyTeam.getChildren().find((unit) => unit.name === "zombie")
        game.loop.sleep()
        try {
            // Start from a free caster: no storm left, no attack in progress.
            for (const storm of scene.children.list.filter((object) => object.caster === jadis)) storm.destroy()
            for (let frame = 0; jadis.attacking && frame < 180; frame++) jadis.anims.update(frame * 16.67, 16.67)
            const shardsBefore = window.__gri51Impacts.length
            jadis.target = target
            if (!jadis.attackLocked && jadis.attacking) throw new Error("Jadis is still attacking")
            jadis.startAttack()
            const attack = jadis.anims.currentAnim.key
            jadis.anims.update(0, 16.67)
            jadis.anims.update(16.67, 16.67)
            const frameAtCast = jadis.anims.currentFrame.index
            jadis.mana = jadis.maxMana - 1
            jadis.regenMana(60_000)
            const storms = scene.children.list.filter((object) => object.caster === jadis && object.active).length
            const keyAfterCast = jadis.anims.currentAnim.key
            for (let frame = 2; jadis.attacking && frame < 180; frame++) jadis.anims.update(frame * 16.67, 16.67)
            const landed = window.__gri51Impacts.slice(shardsBefore)
            const result = { attack, frameAtCast, storms, keyAfterCast, landed, channel: jadis.anims.currentAnim.key, loops: jadis.anims.repeat }
            for (const storm of scene.children.list.filter((object) => object.caster === jadis)) storm.destroy()
            return result
        } finally {
            game.loop.wake()
        }
    })
    {
        const { attack, frameAtCast, storms, keyAfterCast, landed, channel, loops } = result.battle.castMidAttack
        const impactFrame = battleAtlas.clips[attack.replace("jadis-", "").replace("-", "_")].impactFrame
        assert(frameAtCast < impactFrame)
        assert.equal(storms, 1)
        assert.equal(keyAfterCast, attack)
        assert.equal(landed.length, 1)
        assert.equal(landed[0].frame, impactFrame)
        assert(landed[0].shardFromCaster)
        assert.match(channel, /^jadis-casting-/)
        assert.equal(loops, -1)
    }
    result.battle.effects = await page.evaluate(() => {
        const scene = window.__gri51Game.scene.getScene("Game")
        const jadis = scene.playerTeam.getChildren().find((unit) => unit.name === "jadis")
        const target = scene.enemyTeam.getChildren().find((unit) => unit.name === "zombie")
        jadis.target = target
        jadis.castAbility()
        const storm = scene.children.list.find((object) => object.caster === jadis && object.target === target)
        const channel = { key: jadis.anims.currentAnim?.key, facing: jadis.facing, playing: jadis.anims.isPlaying, loops: jadis.anims.repeat }
        return { state: scene.state, stormOnTarget: storm?.x === target.x && storm?.y === target.y, channel }
    })
    const { channel, ...effects } = result.battle.effects
    assert.deepEqual(effects, { state: "fighting", stormOnTarget: true })
    assert.deepEqual(channel, { key: `jadis-casting-${channel.facing}`, facing: channel.facing, playing: true, loops: -1 })
    // The storm releases her when it ends: back to idle.
    result.battle.afterStorm = await page.evaluate(async () => {
        const scene = window.__gri51Game.scene.getScene("Game")
        const jadis = scene.playerTeam.getChildren().find((unit) => unit.name === "jadis")
        // The Sorcerer trait recasts while the first storm rages: the first one ending keeps the channel.
        jadis.castAbility(0.5)
        const [first, second] = scene.children.list.filter((object) => object.caster === jadis && object.active)
        first.destroy()
        const whileSecond = { key: jadis.anims.currentAnim?.key, attackLocked: jadis.attackLocked }
        second.destroy()
        return { whileSecond, key: jadis.anims.currentAnim?.key, attackLocked: jadis.attackLocked }
    })
    assert.match(result.battle.afterStorm.whileSecond.key, /^jadis-casting-/)
    assert.equal(result.battle.afterStorm.whileSecond.attackLocked, true)
    assert.match(result.battle.afterStorm.key, /^jadis-(idle|attacking[12]|walking)-/)
    assert.equal(result.battle.afterStorm.attackLocked, false)
    await shot("battle")
}

async function reversalChecks() {
    // Start a fresh page for reversal, so combat cannot modify the run during the comparison.
    console.log("reversal")
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.goto(base, { waitUntil: "commit" })
    await button("Nova Masmorra").waitFor()
    await (await button("Continuar").isEnabled() ? button("Continuar") : button("Nova Masmorra")).click()
    await waitForGame()
    console.log("reversal: prepare Jadis")
    await button("Open debug menu").click()
    const character = page.getByRole("combobox", { name: "character" })
    await character.fill("jadis")
    await page.getByRole("option", { name: "jadis", exact: true }).click()
    await character.locator("xpath=ancestor::form").getByRole("button", { name: "spawn", exact: true }).click()
    await page.evaluate(() => document.body.click())
    await page.evaluate(() => window.__gri51Game.scene.getScene("Game").saveRunBeforeReload())
    const runSnapshot = () => page.evaluate(async () => {
        const { RUN_STORAGE_KEYS } = await import("/src/game/tools/RunStorage.ts")
        const texture = window.__gri51Game.textures.get("jadis").source[0]
        return { storage: Object.fromEntries(RUN_STORAGE_KEYS.map((key) => [key, localStorage.getItem(key)])), page: [texture.width, texture.height] }
    })
    const history = async (mode) => {
        await button("Open menu").click()
        await button("Histórico").click()
        await page.getByRole("tab", { name: /Runs/ }).click()
        const suffix = mode === "legacy" ? "" : "-rig"
        const portrait = page.locator(`[role="dialog"] img[src$="/jadis${suffix}.webp"]`).first()
        await portrait.waitFor()
        const rendered = await portrait.evaluate(async (image) => {
            await image.decode()
            return { src: image.getAttribute("src"), size: image.getBoundingClientRect().width,
                round: image.parentElement.classList.contains("MuiAvatar-circular") }
        })
        assert.equal(rendered.size, 48)
        assert(rendered.round)
        await shot(`history-${mode}`, page.getByRole("dialog"))
        await button("Fechar histórico").click()
        await button("Fechar Menu").click()
        await button("Open debug menu").waitFor()
        return rendered
    }
    const toggle = async () => {
        await button("Open debug menu").click()
        await page.getByLabel("jadis (LPC)", { exact: true }).click()
        await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
        await button("Continuar").click()
        await waitForGame()
    }
    result.reversal = { atlas: await history("atlas") }
    await shot("reversal-atlas")
    const before = await runSnapshot()
    await toggle()
    const legacy = await runSnapshot()
    result.reversal.legacy = await history("legacy")
    await shot("reversal-legacy")
    assert.deepEqual(legacy.storage, before.storage)
    assert.deepEqual(legacy.page, [832, 3456])
    await toggle()
    const restored = await runSnapshot()
    assert.deepEqual(restored, before)
    result.reversal.pages = { atlas: before.page, legacy: legacy.page, restored: restored.page }
    result.reversal.runKeysUnchanged = true
}

try {
    if (!process.env.GF_SKIP_PREVIEW && !process.env.GF_REVERSAL_ONLY) await previewChecks()
    if (!process.env.GF_PREVIEW_ONLY && !process.env.GF_REVERSAL_ONLY) await gameChecks()
    if (!process.env.GF_PREVIEW_ONLY) await reversalChecks()
    assert.deepEqual(result.errors, [])
} catch (error) {
    result.errors.push(error.stack)
    process.exitCode = 1
} finally {
    writeFileSync(join(out, "jadis-check.json"), `${JSON.stringify(result, null, 2)}\n`)
    console.log(result.errors.length ? result.errors.join("\n") : "Jadis browser checks passed")
    await browser.close()
}
