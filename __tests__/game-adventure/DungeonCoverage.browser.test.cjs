const { test } = require("node:test")
const { chromium } = require("playwright-core")
const assert = require("node:assert/strict")
const viewport = { width: 1366, height: 768 },
    dir = process.env.ADVENTURE_SHOTS

test("Porta real: mira, passo físico, rajada, passagem e retorno", async (t) => {
    const browser = await chromium.launch({ args: [process.env.WEBGL ? "--enable-unsafe-swiftshader" : "--disable-webgl"] })
    const p = await browser.newPage({ viewport, recordVideo: dir ? { dir, size: viewport } : undefined })
    // SwiftShader runs the lighting pipeline on CPU in headless CI.
    if(process.env.WEBGL) p.setDefaultTimeout(120000)
    const errors = []
    p.on("pageerror", (e) => {
        errors.push(e.message)
        console.error(e.stack)
    })
    t.after(async () => {
        await p.close()
        if (dir) await p.video().saveAs(`${dir}/cobertura.webm`)
        await browser.close()
        assert.deepEqual(errors, [])
    })
    const click = (name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
    await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
    await p.goto(process.env.PREVIEW_URL || "http://localhost:6193", { waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => {
            window.s = scene
            window.h = s.hero
        })
    })
    await click("Jogar")
    await click("Aventura")
    await click(/Laherce/i)
    await p.getByLabel("Seed", { exact: true }).fill("42")
    await click(/Iniciar aventura/i)
    await p.waitForFunction(() => window.h?.active)
    const renderer = await p.evaluate(() => {
        s.graphicsQuality.setPreset("low")
        window.d = s.geometry.doors.find((d) => d.bounds.width === 64 && !d.bounds.gate)
        const { x, y } = d.bounds
        window.enemy = s.enemyTeam.getChildren().find(u=>u.name==='skeleton')
        enemy.teleportTo(x + 160, y + 64)
        for (const u of s.enemyTeam.getChildren()) u.frozen = true
        h.teleportTo(x - 80, y + 64)
        s.view = undefined
        window.hp = enemy.health
        return s.game.renderer.type
    })
    assert.equal(renderer, process.env.WEBGL ? 2 : 1)
    await p.waitForFunction(() => s.geometry.interaction.near === d)
    await p.mouse.move(985, 384)
    await p.keyboard.down("d")
    await p.waitForFunction(() => h.body.right >= d.bounds.x - 1)
    await p.keyboard.up("d")
    assert.ok(await p.evaluate(() => !enemy.visible && !enemy.hud.healthBar.elements.some(o=>o.visible) && !h.target && !enemy.target && !h.control.clearLine(h, enemy)))
    await p.evaluate(async () => {
        const { Arrow } = await import("/src/game/objects/Projectile/Arrow.ts")
        window.shots = [-0.18, 0, 0.18].map((angle) => new Arrow(s, h.x - 50, h.y, h).fireAtAngle(angle, h.x - 50, h.y))
        s.physics.world.once("worldstep", () => {
            window.first = shots.map((q) => [q.body.center.x, q.body.center.y])
        })
    })
    await p.waitForFunction(() => shots.every((q) => q.lifecycle.hasHitWall))
    assert.ok(await p.evaluate(() => enemy.health === hp && first.every(([x]) => x < d.bounds.x)))
    const pointer = await p.evaluate(() => [
        (d.bounds.x + 32 - s.view.x) * s.camera.zoom,
        (d.bounds.y + 64 - s.view.y) * s.camera.zoom,
    ])
    await p.mouse.move(...pointer)
    await p.waitForFunction(() => s.geometry.interaction.hovered === d)
    if (dir) await p.screenshot({ path: `${dir}/hover.jpg` })
    await p.keyboard.down("e")
    await p.waitForFunction(() => d.open)
    await p.keyboard.up("e")
    await p.waitForFunction(() => enemy.health < hp)
    t.diagnostic(JSON.stringify(await p.evaluate(() => ({ first, door: d.bounds, damage: hp - enemy.health }))))
    await p.keyboard.down("d")
    await p.waitForFunction(() => h.body.x > d.bounds.x + 64)
    await p.keyboard.up("d")
    await p.keyboard.down("a")
    await p.waitForFunction(() => h.body.right < d.bounds.x)
    await p.keyboard.up("a")
    await p.keyboard.press("Escape")
    await click(/Inspecionar/)
    await p.getByLabel("Mostrar colisões").check()
    if (dir) await p.screenshot({ path: `${dir}/colisoes.jpg` })
    await p.getByLabel("Ir para área").selectOption(await p.evaluate(() => String(s.layout.room("chefe").id)))
    await p.waitForFunction(() => s.encounter.phase === "playing" && s.view)
    assert.ok(
        await p.evaluate(() => {
            const { area: r } = s.layout.room("chefe")
            return h.x >= r.x * 64 && h.x < (r.x + r.width) * 64 && h.y >= r.y * 64 && h.y < (r.y + r.height) * 64
        }),
    )
})
