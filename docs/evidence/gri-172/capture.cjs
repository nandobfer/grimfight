const { chromium } = require("playwright-core")
const fs = require("node:fs")
const assert = require("node:assert/strict")
const label = process.argv[2]
assert.ok(["before", "after"].includes(label))

async function capture(browser, renderer, index, theme) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.on("pageerror", (e) => console.error(e.message))
    await page.addInitScript(() => {
        let n = 104
        Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
        Date.now = () => 1730000000000
    })
    await page.goto(process.env.PREVIEW_URL)
    await page.evaluate(async (index) => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        const { arenas } = await import("/src/game/systems/Arena/ArenaPresets.ts")
        EventBus.on("game-ready", (scene) => {
            window.s = scene
            if (scene.arena.definition === arenas[index]) scene.events.once("create", () => scene.sys.pause())
            else window.resizeArena = () => scene.applyArena(arenas[index], true)
        })
    }, index)
    await page.getByRole("button", { name: /Nova Masmorra/i }).click()
    await page.locator("#arena-store").waitFor()
    if (index) await page.evaluate(() => resizeArena())
    await page.waitForFunction(() => s.sys.isPaused())
    const result = await page.evaluate(
        ({ theme, renderer }) => {
            const { game } = s
            if (!!game.renderer.gl !== (renderer === "webgl")) throw Error("Unexpected renderer")
            game.loop.stop()
            s.physicsRate.dispose()
            s.physics.world.setFPS(60)
            s.sys.resume()
            s.applyArenaTheme({ theme, seed: 42 })
            let tick = 0
            const dt = 1000 / 60,
                start = game.loop.now
            Date.now = () => 1730000000000 + tick * dt
            const step = (draw = false) => {
                tick++
                if (draw) game.step(start + tick * dt, dt)
                else game.headlessStep(start + tick * dt, dt)
            }
            const frames = {},
                metrics = {}
            function record(phase) {
                for (const preset of ["low", "high", "normal"]) {
                    s.graphicsQuality.setPreset(preset)
                    step(true)
                    const key = phase + "-" + preset
                    frames[key] = game.canvas.toDataURL("image/webp", 0.9).split(",")[1]
                    metrics[key] = {
                        tick,
                        state: s.state,
                        flames: s.children.list.filter((o) => o.texture?.key === "fx-torch").length,
                        lights: s.lights.getLightCount(),
                        budget: s.graphicsQuality.lightBudget.inUse,
                        objects: s.children.length,
                        timers: s.time._active.length,
                        tweens: s.tweens.getTweens().length,
                        textures: s.textures.getTextureKeys().length,
                    }
                }
            }
            for (let i = 0; i < 20; i++) step()
            const units = [s.playerTeam, s.enemyTeam].map((t) => t.getChildren().map((u) => [u.name, u.x, u.y]))
            record("idle")
            Phaser.Math.RND.sow(["combat"])
            s.requestStartRound()
            for (let i = 0; i < 90; i++) step()
            record("fight")
            return { units, frames, metrics }
        },
        { theme, renderer },
    )
    const prefix = `${renderer}-${index}-${theme}`
    for (const [key, data] of Object.entries(result.frames)) {
        assert.equal(result.metrics[key].flames, label === "before" ? 4 : 0)
        assert.equal(result.metrics[key].state, key.startsWith("idle") ? "idle" : "fighting")
        fs.writeFileSync(`${label}-${prefix}-${key}.webp`, Buffer.from(data, "base64"))
    }
    delete result.frames
    if (label === "after") assert.deepEqual(result.units, JSON.parse(fs.readFileSync(`before-${prefix}.json`)).units)
    fs.writeFileSync(`${label}-${prefix}.json`, JSON.stringify(result))
    console.log(prefix, result.metrics["idle-normal"])
    await page.close()
}

async function run() {
    for (const renderer of ["canvas", "webgl"]) {
        const browser = await chromium.launch({ args: [renderer === "canvas" ? "--disable-webgl" : "--enable-unsafe-swiftshader"] })
        try {
            for (const index of [0, 1, 2]) for (const theme of ["dark-dungeon", "infernal-throne"]) await capture(browser, renderer, index, theme)
        } finally {
            await browser.close()
        }
    }
}
run().catch((error) => {
    console.error(error)
    process.exitCode = 1
})
