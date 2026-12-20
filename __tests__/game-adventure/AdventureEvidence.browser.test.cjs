// Short capture sequences. The longer Adventure.browser suite checks the whole lifecycle.
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const fs = require("node:fs")
const dir = process.env.ADVENTURE_SHOTS
const viewport = { width: 1920, height: 1080 }
const timeout = 60000
const minPixels = 30

for (const name of ["Entrada", "Maximus", "Laherce", "Megumin"])
    test(name, async (t) => {
        const browser = await chromium.launch({ args: ["--disable-webgl"] })
        const p = await browser.newPage({ viewport, recordVideo: dir ? { dir, size: viewport } : undefined })
        const errors = []
        p.on("pageerror", (e) => {
            errors.push(e.message)
            console.error(e.stack)
        })
        t.after(async () => {
            await p.close()
            if (dir) await p.video().saveAs(`${dir}/${name}.webm`)
            await browser.close()
            assert.deepEqual(errors, [])
        })
        const click = (name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
        const wait = (fn) =>
            p.waitForFunction(fn, null, { timeout }).catch(async (e) => {
                console.error(String(fn), await p.evaluate(() => [window.s?.encounter.phase, window.h?.health, window.record?.slice(-4)]))
                throw e
            })
        await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
        await p.goto(process.env.PREVIEW_URL || "http://localhost:6193", { waitUntil: "domcontentloaded" })
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (s) => {
                window.s = s
                window.h = s.playerTeam.getChildren()[0]
                window.foes = s.enemyTeam.getChildren()
            })
        })
        await click("Jogar")
        await click("Aventura")
        if (name === "Entrada") {
            for (const hero of ["Laherce", "Megumin", "Maximus"]) {
                await click(new RegExp(hero, "i"))
                await p.locator("button[aria-pressed=true] img").evaluate((img) => img.decode())
                await p.mouse.move(960, 805, { steps: 22 })
            }
        } else await click(new RegExp(name, "i"))
        await click(/Iniciar aventura/i)
        await wait(() => window.h?.active && s.combatClock.nowMs > 0)
        if (name === "Entrada") return
        await p.evaluate(() => {
            window.record = []
            const note = (event, extra) =>
                record.push({ event, t: s.combatClock.nowMs, x: h.x, y: h.y, mana: h.mana, hp: h.health, ...extra })
            h.on("cast", () => note("cast", { ability: h.abilityName, shield: h.shield }))
            h.on("afterAttack", (enemy) => note("attack", { enemy: enemy.id, hpAfter: enemy.health }))
            let previous = null
            s.events.on("postupdate", () => {
                if (previous !== h.target) {
                    previous = h.target
                    note("target", { id: h.target?.id })
                }
                if (window.captured || !record.some((e) => e.event === "attack")) return
                const fx = s.children.list.find((f) => ["magic_shield", "explosion"].includes(f.sprite) && f.active && f.visible)
                if (fx) {
                    const frame = fx.anims.currentFrame?.index
                    if (frame === fx.last) return
                    note("effect", { kind: fx.sprite, frame, at: [fx.x, fx.y] })
                    if (fx.last && frame >= 4) {
                        window.captured = fx
                        s.scene.pause()
                    }
                    fx.last = frame
                }
                const arrows = s.projectiles.getChildren().filter((q) => q.owner === h && q.active)
                if (arrows.length > 1 && arrows.some((a) => a.x > h.x + 30)) {
                    note("volley", { count: arrows.length })
                    window.captured = arrows[0]
                    s.scene.pause()
                }
            })
        })
        await p.mouse.move(1530, 540)
        await p.keyboard.down("d")
        await wait(() => h.x >= 710)
        await p.keyboard.up("d")
        await wait(() => record.some((e) => e.event === "attack"))
        await p.keyboard.down("a")
        await wait(() => h.x <= 680)
        await p.keyboard.up("a")
        if (name !== "Maximus") {
            await p.mouse.move(930, 120)
            if (name === "Laherce") {
                await p.keyboard.down("a")
                await wait(() => h.x <= 480)
                await p.keyboard.up("a")
                await wait(() => h.mana === h.maxMana)
            }
            await p.keyboard.down("d")
            await wait(() => h.x >= 1100)
            await p.keyboard.up("d")
            await wait(() => Math.abs(s.view.x + s.view.width / 2 - h.x) < 5)
            await p.mouse.move(1450, 370)
            await wait(() => h.target === foes[1] || !foes[1].active)
            await p.mouse.move(1450, 585)
            await wait(() => h.target === foes[2] || window.captured)
        }
        await wait(() => window.captured && s.scene.isPaused())
        const result = await p.evaluate((min) => {
            const fx = captured,
                c = s.camera,
                canvas = s.game.canvas
            const x = Math.round((fx.x - s.view.x) * c.zoom),
                y = Math.round((fx.y - s.view.y) * c.zoom)
            const pixels = canvas.getContext("2d").getImageData(x - 90, y - 90, 180, 180).data
            let lit = 0
            for (let i = 0; i < pixels.length; i += 4) {
                const r = pixels[i],
                    g = pixels[i + 1],
                    b = pixels[i + 2]
                if (
                    fx.sprite === "explosion"
                        ? r > 190 && r > 1.5 * b
                        : fx.sprite === "magic_shield"
                          ? b > 150 && b > r * 1.15
                          : Math.max(r, g, b) > 140
                )
                    lit++
            }
            if (lit < min) throw Error(`${fx.sprite} pixels: ${lit}`)
            return { record, lit, x, y, frame: fx.anims.currentFrame.index }
        }, minPixels)
        t.diagnostic(JSON.stringify(result))
        if (dir) {
            fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(result, null, 2))
            await p.screenshot({ path: `${dir}/${name}.png` })
        }
        await p.evaluate(() => { s.scene.resume() })
        if (name === "Laherce") {
            // The volley can pause the scene before the second pointer move is sampled.
            await wait(() => !s.scene.isPaused())
            const next = await p.evaluate(() => ({
                x: (foes[2].x - s.view.x) * s.camera.zoom,
                y: (foes[2].y - s.view.y) * s.camera.zoom,
            }))
            await p.mouse.move(next.x, next.y)
            await wait(() => h.target === foes[2] || !foes[2].active)
            await p.keyboard.down("w")
            await wait(() => h.y <= 680)
            await p.keyboard.up("w")
            await p.keyboard.down("d")
            await wait(() => h.body.right >= 1499)
            await p.keyboard.up("d")
            await wait(() => !foes.at(-1).target && !h.target)
            await p.keyboard.down("s")
            await wait(() => h.body.top >= 780)
            await p.keyboard.up("s")
            await p.keyboard.down("d")
            await wait(() => h.x >= 1590)
            await p.keyboard.up("d")
            await wait(() => Math.abs(s.view.x + s.view.width / 2 - h.x) < 5)
            const archer = await p.evaluate(() => ({
                x: (foes.at(-1).x - s.view.x) * s.camera.zoom,
                y: (foes.at(-1).y - s.view.y) * s.camera.zoom,
            }))
            await p.mouse.move(archer.x, archer.y)
            await wait(() => h.target === foes.at(-1))
        }
        await wait(() => !captured.active || !captured.scene)
    })
