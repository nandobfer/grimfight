// Browser smoke check adapted from GRI-36's pilots-check.mjs. Run through run-in-docker.sh.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "playwright"

const url = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const out = process.env.GF_OUT ?? "."
const forms = ["helyna", "druid_bear", "druid_cat"]
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const page = await browser.newPage({ viewport: { width: 2300, height: 1080 } })
page.setDefaultTimeout(90000)
page.setDefaultNavigationTimeout(180000)
const failures = []
page.on("pageerror", (error) => failures.push(error.message))
page.on("response", (response) => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`) })
await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(10000)
    const games = []
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true, enumerable: true })
            if (this.textures && this.anims && this.scene) games.push(this)
        },
    })
    Object.defineProperty(window, "__gri56Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

const capture = (name) => page.locator("canvas").first().screenshot({ path: join(out, `${name}.png`), timeout: 60000 })
const snapshotRun = () => page.evaluate(() => Object.fromEntries(
    ["progress", "characters", "bench", "store", "runjournal"].map((key) => [key, localStorage.getItem(key)])
))
const waitGame = () => page.waitForFunction(() => window.__gri56Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })

async function preview(name) {
    await page.goto(new URL(`/preview/creature-${name}`, url).href, { waitUntil: "domcontentloaded" })
    await page.getByRole("button", { name: "1x (escala real)", exact: true }).click()
    const group = name === "pilotos"
    const counts = await page.waitForFunction(({ group }) => {
        const scene = window.__gri56Game?.scene.getScenes(true)[0]
        const sprites = scene?.children.list.filter((object) => object.type === "Sprite" && object.anims.currentAnim)
        if (!sprites) return false
        const atlas = sprites.filter((sprite) => sprite.texture.key.startsWith("preview-compare-atlas-"))
        const legacy = sprites.filter((sprite) => sprite.texture.key.startsWith("preview-compare-legacy-"))
        if (atlas.length !== (group ? 120 : 20) || legacy.length !== (group ? 0 : 16)) return false
        const valid = [...atlas, ...legacy].every((sprite) => sprite.anims.currentAnim.frames.every((frame) => sprite.texture.has(frame.textureFrame)))
        return { atlas: atlas.length, legacy: legacy.length, valid }
    }, { group }, { timeout: 45000 }).then((handle) => handle.jsonValue())
    assert.equal(counts.valid, true)
    await capture(`preview-${name}-1x`)
    await page.getByRole("button", { name: "Ir ao impacto" }).click()
    await capture(`preview-${name}-impact`)
    return counts
}

async function combat(legacy) {
    await waitGame()
    const report = await page.evaluate(async ({ legacy, forms }) => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.__gri56Game
        const scene = game.scene.getScene("Game")
        const before = game.anims.anims.size
        for (const unit of [...scene.playerTeam.getChildren()]) scene.playerTeam.remove(unit, true, true)
        for (const unit of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(unit, true, true)
        const addPlayer = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri56-${name}-${index}`)
            if (index === 2) unit.levelUpTo(2)
            scene.playerTeam.add(unit)
            unit.refreshStats()
            unit.body.reset(430 + index * 82, 550)
            return unit
        }
        const human = addPlayer("helyna", 0)
        const afterFirst = game.anims.anims.size
        const texturesBefore = forms.map((name) => game.textures.get(name))
        const frameCounts = texturesBefore.map((texture) => texture.getFrameNames().length)
        const bear = addPlayer("helyna", 1)
        const jaguar = addPlayer("helyna", 2)
        const afterCopies = game.anims.anims.size
        const reusedTextures = texturesBefore.every((texture, index) => texture === game.textures.get(forms[index]) && frameCounts[index] === texture.getFrameNames().length)
        const iago = addPlayer("iago", 3)
        const legacyUnit = addPlayer("arthas", 4)
        const druid = addPlayer("fandral", 5)
        const enemy = MonsterRegistry.create("zombie", scene)
        scene.enemyTeam.add(enemy)
        enemy.refreshStats()
        enemy.body.reset(580, 440)
        if (!scene.startRound()) throw new Error("Could not start the reference fight")
        scene.physics.world.pause()
        const describe = (unit) => ({
            texture: unit.texture.key, frame: unit.frame.name, scale: unit.scale,
            animation: unit.anims.currentAnim?.key, impact: unit.getAttackAnimationImpactFrame("attacking1"),
            origin: [unit.originX, unit.originY], size: [unit.width, unit.height],
            body: [unit.body.width, unit.body.height], depth: unit.depth,
        })
        const base = [human, bear, jaguar].map(describe)
        human.getPlacement = () => "back"
        bear.getPlacement = () => "front"
        jaguar.getPlacement = () => "middle"
        bear.castAbility()
        jaguar.castAbility()
        const frameOnSwitch = [bear.frame.name, jaguar.frame.name]
        human.target = enemy
        bear.target = enemy
        jaguar.target = enemy
        human.castAbility() // Back-row Regrowth/Rejuvenation, as well as the bear's self-heal.
        human.landAttack()
        bear.landAttack()
        jaguar.body.reset(enemy.x + 20, enemy.y)
        jaguar.castRake()
        for (const unit of [human, bear, jaguar]) unit.play(`${unit.getAnimationTextureName()}-idle-down`)
        const changed = [human, bear, jaguar].map(describe)
        for (const unit of [human, bear, jaguar, iago, legacyUnit, druid, enemy]) unit.updateDepth()
        const preloaded = forms.map((name) => {
            const texture = game.textures.get(name)
            const page = [texture.source[0].width, texture.source[0].height]
            const resources = performance.getEntriesByType("resource").filter(({ name: url }) => new URL(url).pathname.includes(`/characters/${name}${legacy ? "." : "-rig."}`))
            return { name, page, rgbaBytes: page[0] * page[1] * 4, atlas: texture.has("idle_down_0"), loads: resources.map(({ name: url, duration, decodedBodySize }) => ({ file: new URL(url).pathname.split("/").at(-1), durationMs: Math.round(duration), decodedBodySize })) }
        })
        window.__gri56Restore = () => {
            bear.returnToHuman()
            jaguar.returnToHuman()
            return [bear, jaguar].map(describe)
        }
        scene.scene.pause()
        const druidism = scene.playerTeam.activeTraits.find((trait) => trait.name === "Druid")?.activeStage ?? 0
        return { legacy, state: scene.state, druidism, animations: { before, afterFirst, afterCopies }, reusedTextures, frameOnSwitch, preloaded, base, changed }
    }, { legacy, forms })
    assert.equal(report.state, "fighting")
    assert(report.druidism > 0)
    assert.equal(report.animations.afterCopies, report.animations.afterFirst)
    assert.equal(report.reusedTextures, true)
    assert.deepEqual(report.changed.map(({ texture }) => texture), forms)
    assert.deepEqual(report.changed.map(({ animation }) => animation), forms.map((name) => `${name}-idle-down`))
    assert.equal(report.changed[1].scale / report.base[1].scale, 1.5)
    assert(report.changed.every(({ size, origin }) => size.join() === "64,64" && origin.join() === "0.5,0.75"))
    assert(report.preloaded.every(({ atlas }) => atlas === !legacy))
    for (const { name, loads } of report.preloaded) {
        const base = `${name}${legacy ? "" : "-rig"}`
        assert(loads.some(({ file }) => file === `${base}.png`), `missing PNG load for ${name}`)
        if (!legacy) assert(loads.some(({ file }) => file === `${base}.json`), `missing JSON load for ${name}`)
    }
    const cdp = await page.context().newCDPSession(page)
    try {
        const { data } = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false })
        writeFileSync(join(out, legacy ? "battle-legacy.png" : "battle-atlas.png"), Buffer.from(data, "base64"))
    } finally {
        await cdp.detach()
    }
    report.restored = await page.evaluate(() => window.__gri56Restore())
    assert.deepEqual(report.restored.map(({ texture, scale }) => ({ texture, scale })), report.base.slice(1).map(({ texture, scale }) => ({ texture, scale })))
    return report
}

try {
    const previews = {}
    if (process.env.GF_ONLY !== "combat") {
        for (const name of [...forms, "pilotos"]) {
            console.log(`preview: ${name}`)
            previews[name] = await preview(name)
        }
    }
    console.log("debug menu and saved run")
    await page.setViewportSize({ width: 1350, height: 930 })
    await page.goto(url)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await waitGame()
    async function toggle(legacy) {
        assert.equal(await page.evaluate(() => window.__gri56Game.scene.getScene("Game").saveRunBeforeReload()), true)
        const original = await snapshotRun()
        await page.getByRole("button", { name: "Open debug menu" }).click()
        await page.getByLabel("helyna (LPC)", { exact: true }).click()
        await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "aplicar e recarregar" }).click()])
        assert.deepEqual(await snapshotRun(), original)
        assert.equal(await page.evaluate(() => localStorage.getItem("legacy-creature-visuals")), legacy ? '["helyna"]' : null)
        await page.getByRole("button", { name: "Continuar" }).click()
        await waitGame()
    }
    await toggle(true)
    await toggle(false)
    console.log("combat: atlas")
    const atlas = await combat(false)
    await page.reload()
    await page.getByRole("button", { name: "Continuar" }).click()
    await waitGame()
    console.log("combat: LPC")
    await toggle(true)
    const legacy = await combat(true)
    assert.deepEqual(failures, [])
    writeFileSync(join(out, "helyna-check.json"), JSON.stringify({ previews, reversal: "run keys unchanged", atlas, legacy, failures }, null, 2) + "\n")
} finally {
    await browser.close()
}
