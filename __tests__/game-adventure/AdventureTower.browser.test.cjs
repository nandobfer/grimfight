const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const dir = process.env.ADVENTURE_SHOTS
const viewport = { width: 1366, height: 768 }
const timeout = 60000
test("Tower → Adventure → Continue: preserve the entire run and play the next round", async (t) => {
    const browser = await chromium.launch({ args: ["--disable-webgl"] })
    const p = await browser.newPage({ viewport, recordVideo: dir ? { dir, size: viewport } : undefined })
    const errors = []
    p.on("pageerror", (e) => {
        errors.push(e.message)
        console.error(e.stack)
    })
    t.after(async () => {
        await p.close()
        if (dir) await p.video().saveAs(`${dir}/Torre.webm`)
        await browser.close()
        assert.deepEqual(errors, [])
    })
    const click = (name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
    const wait = (fn) => p.waitForFunction(fn, null, { timeout })
    const watch = () =>
        p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (scene) => {
                window.s = scene
                window.h = s.playerTeam.getChildren()[0]
            })
            window.keys = ["characters", "store", "bench", "progress", "gamerecords", "runjournal"]
            window.snap = () => keys.map((key) => localStorage.getItem(key))
            window.tower = () => [
                s.floor,
                s.playerGold,
                s.playerLives,
                s.arena.definition.id,
                s.appearance,
                s.playerTeam.getChildren().map((u) => u.getDto()),
                localStorage.bench,
                localStorage.store,
            ]
        })
    await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
    await p.goto(process.env.PREVIEW_URL || "http://localhost:6193", { waitUntil: "domcontentloaded" })
    await watch()
    await click("Jogar")
    await click("Torre Infinita")
    await click(/Ampliado/)
    await click("Catedral Congelada")
    await wait(() => window.s?.canPrepare())
    const before = await p.evaluate(() => [snap(), tower()])
    await p.reload({ waitUntil: "domcontentloaded" })
    await watch()
    await p.evaluate(() => {
        window.writes = []
        for (const method of ["setItem", "removeItem", "clear"]) {
            const original = Storage.prototype[method]
            Storage.prototype[method] = function (key, ...args) {
                if (!key || keys.includes(key)) writes.push(key)
                return original.call(this, key, ...args)
            }
        }
    })
    await click("Jogar")
    await click("Aventura")
    for (const [i, name] of ["Maximus", "Laherce", "Megumin"].entries()) {
        await click(new RegExp(name, "i"))
        await click(/Iniciar aventura/i)
        await p.waitForFunction((hero) => window.h?.name === hero && s.combatClock.nowMs > 0, name.toLowerCase(), { timeout })
        if (!i) {
            await p.mouse.move(900, 400)
            await p.keyboard.down("a")
            await wait(() => h.body.x <= s.arenaBounds.left + 0.1)
            await p.keyboard.up("a")
            await wait(() => s.camera.scrollX + (s.camera.width - s.camera.width / s.camera.zoom) / 2 < 0.1)
            await p.keyboard.down("w")
            await p.setViewportSize({ width: 1100, height: 670 })
            await wait(() => s.camera.width === 1100 && h.body.y <= s.arenaBounds.top + 0.1)
            await p.keyboard.up("w")
            const pointer = await p.evaluate(() => {
                const c = s.camera,
                    point = s.controls.cursor
                return [point, c.getWorldPoint(900, 400), h.x, h.y]
            })
            t.diagnostic(JSON.stringify(pointer))
            assert.ok(Math.hypot(pointer[0].x - pointer[1].x, pointer[0].y - pointer[1].y) < 1)
            await p.setViewportSize(viewport)
        }
        await p.keyboard.press("Escape")
        await click(/Reiniciar encontro/i)
        await wait(() => s.attempt === 2 && s.combatClock.nowMs > 0)
        await p.keyboard.press("Escape")
        await click(i === 2 ? /Voltar ao menu/i : /Trocar de herói/i)
        assert.deepEqual(await p.evaluate(() => [snap(), writes]), [before[0], []])
    }
    await click("Continuar")
    await wait(() => s.usesBoard && s.canPrepare())
    assert.deepEqual(await p.evaluate(() => tower()), before[1])
    await p.evaluate(() => {
        writes.length = 0
        s.requestStartRound()
    })
    await wait(() => s.state === "fighting")
    await wait(() => s.state === "idle" && writes.includes("progress"))
})
