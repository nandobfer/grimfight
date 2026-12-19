const { chromium } = require("playwright-core")
const fs = require("node:fs")
const assert = require("node:assert/strict")

async function run(browser) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    await page.addInitScript(() => {
        let seed = 104
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        Date.now = () => 1730000000000
    })
    await page.goto(process.env.PREVIEW_URL)
    await page.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        const { arenas } = await import("/src/game/systems/Arena/ArenaPresets.ts")
        EventBus.on("game-ready", (scene) => {
            window.s = scene
            if (scene.arena.definition === arenas[2]) scene.events.once("create", () => scene.sys.pause())
            else window.demo = () => scene.applyArena(arenas[2], true)
        })
    })
    await page.getByRole("button", { name: /Nova Masmorra/i }).click()
    await page.locator("#arena-store").waitFor()
    await page.evaluate(() => demo())
    await page.waitForFunction(() => s.sys.isPaused())
    const result = await page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { game } = s
        if (!game.renderer.gl) throw Error("Expected WebGL")
        game.loop.stop()
        s.physicsRate.dispose()
        s.physics.world.setFPS(60)
        s.sys.resume()
        for (const unit of [...s.playerTeam.getChildren()]) {
            if (["megumin", "ymir", "vania", "statikk", "reno", "zairon"].includes(unit.name)) s.playerTeam.benchCharacter(unit)
        }
        const dragon = CharacterRegistry.create("banguela", s, "dragon")
        s.playerTeam.add(dragon)
        s.playerTeam.placeAt(dragon, s.grid.cellToCenter(3, 4))
        const start = game.loop.now,
            dt = 1000 / 60,
            casts = [],
            hits = [],
            frames = {}
        let tick = 0
        Date.now = () => 1730000000000 + tick * dt
        const orbs = () => s.children.list.filter((o) => o.texture?.key === "fx-torch").length
        const cast = dragon.startCastingAbility.bind(dragon)
        dragon.startCastingAbility = () => {
            const event = { tick, mana: dragon.mana, max: dragon.maxMana, target: dragon.target?.name, state: s.state }
            cast()
            casts.push({ ...event, remaining: dragon.mana, orbs: orbs() })
        }
        for (const enemy of s.enemyTeam.getChildren()) {
            const damage = enemy.takeDamage.bind(enemy)
            enemy.takeDamage = (...args) => {
                const hp = enemy.health
                const value = damage(...args)
                if (args[1] === dragon && args[5] === dragon.abilityName) hits.push({ tick, enemy: enemy.name, hp, after: enemy.health })
                return value
            }
        }
        Phaser.Math.RND.sow(["combat"])
        s.requestStartRound()
        for (; tick < 3600 && s.state === "fighting"; tick++) {
            const key = hits.length ? "impact" : casts.length && orbs() < casts[0].orbs ? "launch" : orbs() ? "orbs" : null
            if (key && !frames[key]) {
                game.step(start + tick * dt, dt)
                frames[key] = game.canvas.toDataURL("image/webp", 0.95).split(",")[1]
            } else game.headlessStep(start + tick * dt, dt)
        }
        return { casts, hits, frames, tick, state: s.state, remaining: orbs() }
    })
    for (const [key, data] of Object.entries(result.frames)) fs.writeFileSync(`dragon-${key}.webp`, Buffer.from(data, "base64"))
    delete result.frames
    console.log(result)
    assert.ok(result.casts.length && result.hits.length)
    for (const c of result.casts) assert.ok(c.mana === c.max && c.remaining === 0 && c.orbs && c.target && c.state === "fighting")
    assert.equal(result.remaining, 0)
    fs.writeFileSync("dragon.json", JSON.stringify(result, null, 2) + "\n")
}
chromium.launch({ args: ["--enable-unsafe-swiftshader"] }).then(async (browser) => {
    try {
        await run(browser)
    } finally {
        await browser.close()
    }
})
