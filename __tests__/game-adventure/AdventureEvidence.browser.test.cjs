const { fillSeed } = require("./lobbyBrowser.cjs")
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
            })
        })
        await click("Jogar")
        await click("Aventura")
        if (name === "Entrada") {
            for (const hero of ["Laherce", "Megumin", "Maximus"]) {
                await click(new RegExp(hero, "i"))
                await p.locator("[data-testid=hero-grid] button[aria-pressed=true] img").evaluate((img) => img.decode())
                await p.mouse.move(960, 805, { steps: 22 })
            }
        } else await click(new RegExp(name, "i"))
        if (name === "Laherce") await fillSeed(p, "42")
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
                const arrows = window.volley?.filter(q => q.active) ?? []
                if (arrows.length > 1 && arrows.some((a) => a.x > h.x + 30)) {
                    note("volley", { count: arrows.length })
                    window.captured = arrows[0]
                    s.scene.pause()
                }
            })
        })
        await p.evaluate(require('./positionFoes.cjs'))
        await p.evaluate((isVolley)=>{
            const room=s.layout.room('chefe')
            const x=room.x*64+32,y=room.y*64+32
            h.teleportTo(x-96,y);s.view=undefined
            if (isVolley) {
                foes[0].teleportTo(x + 24, y)
                foes[0].frozen = true
                h.mana = 0
            } else for(const [i,u] of [foes[0],foes.at(-1)].entries())u.teleportTo(x+60+i*38,y+(i%2)*45)
        }, name === "Laherce")
        if (name === "Laherce") {
            await wait(() => s.view)
            await p.mouse.move(...await p.evaluate(() => [(foes[0].x - s.view.x) * s.camera.zoom, (foes[0].y - s.view.y) * s.camera.zoom]))
        } else await p.mouse.move(1530, 540)
        await wait(()=>record.some(e=>e.event==='attack'))
        if (name === "Laherce") await p.evaluate(require("./observeVolley.cjs"))
        else await p.evaluate(()=>{h.mana=h.maxMana})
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
            await wait(() => window.volleyHit?.target === foes[0].id)
            t.diagnostic(JSON.stringify(await p.evaluate(() => volleyHit)))
        }
        await wait(() => !captured.active || !captured.scene)
    })
