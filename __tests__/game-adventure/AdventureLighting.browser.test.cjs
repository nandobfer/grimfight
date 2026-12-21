const { fillSeed } = require("./lobbyBrowser.cjs")
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")

test("luz após física, presets e arqueiro na sala inspecionada", async (t) => {
    const dir = process.env.ADVENTURE_SHOTS
    const viewport = { width: 960, height: 540 }
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] })
    const p = await browser.newPage({ viewport, recordVideo: dir ? { dir:'/tmp', size: viewport } : undefined })
    p.on('console',m=>{if(m.type()==='error'||m.text().includes('simplificada'))console.error(m.text().slice(0,500))})
    const errors = []
    p.on("pageerror", (e) => {
        errors.push(e.message)
        console.error(e.stack)
    })
    t.after(async () => {
        await p.close()
        if (dir) await p.video().saveAs(`${dir}/archer.webm`)
        await browser.close()
        assert.deepEqual(errors, [])
    })
    p.setDefaultTimeout(180000)
    await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
    await p.goto(new URL('?preview=expedition',process.env.PREVIEW_URL || "http://localhost:6198").href, { waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => {
            window.s = scene
            window.h = s.hero
        })
    })
    const click = (name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
    await click("Jogar")
    await click("Aventura")
    await click(/Laherce/i)
    await fillSeed(p, "42")
    await click(/Iniciar aventura/i)
    await p.waitForFunction(() => window.h?.active)
    const room = await p.evaluate(() => {
        window.archer = s.enemyTeam.getChildren().find((u) => u.name === "skeleton_archer")
        for (const u of s.enemyTeam.getChildren()) if (u !== archer) u.frozen = true
        const add = s.projectiles.add.bind(s.projectiles)
        s.projectiles.add = (shot, ...args) => {
            const hit = shot.onHit.bind(shot)
            shot.onHit = (target) => {
                if (shot.owner !== archer || window.impact) return hit(target)
                const before = target.health
                const existing = new Set(s.children.list.filter(c => c.front && c.visible))
                hit(target)
                const loss = before - target.health
                window.impact = {
                    hero: target === h, loss,
                    feedback: s.children.list.some(c => c.front && c.visible && !existing.has(c) &&
                        Math.abs(c.x - target.x) <= 2 && c.y === target.y - 54 &&
                        c.front.visible && c.front.text === String(Math.round(loss)))
                }
            }
            return add(shot, ...args)
        }
        s.events.on("postupdate", () => {
            const l = s.lighting.light
            if (l && (l.x !== h.x || l.y !== h.y)) throw Error("Atraso na luz")
        })
        return archer.control.spawn.id.split(":")[0]
    })
    assert.equal(await p.evaluate(() => s.game.renderer.type), 2)
    const known = await p.evaluate(() => s.sight.explored.join(""))
    for (const preset of ["low", "normal", "high"]) {
        await p.evaluate((preset) => new Promise(resolve => {
            s.graphicsQuality.setPreset(preset)
            s.events.once('postupdate', () => resolve())
        }), preset)
        await p.waitForFunction((preset) => s.game.renderer.type === 2 && !!s.lighting.light === (preset !== "low"), preset)
        assert.equal(await p.evaluate(() => s.sight.explored.join("")), known)
        if (dir) await p.screenshot({ path: `${dir}/${preset}.jpg` })
    }
    await p.keyboard.down("d")
    await p.waitForFunction(() => h.moving)
    await p.keyboard.up("d")
    await p.keyboard.press("Escape")
    await click(/Inspecionar/)
    await p.getByLabel("Ir para área").selectOption(room)
    await p.waitForFunction(() => s.encounter.phase === "playing" && archer.visible)
    await p.waitForFunction(() => window.impact)
    const impact = await p.evaluate(() => window.impact)
    assert.ok(impact.hero && impact.loss > 0 && impact.feedback, JSON.stringify(impact))
    const point = await p.evaluate(() => [(archer.x - s.view.x) * s.camera.zoom, (archer.y - s.view.y) * s.camera.zoom])
    await p.mouse.move(...point)
    await p.waitForFunction(() => h.health < h.maxHealth)
    if (dir) await p.screenshot({ path: `${dir}/archer.jpg` })
    await p.waitForTimeout(3000)
    t.diagnostic(`sala ${room}`)
})
