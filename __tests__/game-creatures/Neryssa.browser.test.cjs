const test = require("node:test")
const { chromium } = require("playwright-core")
const assert = require("node:assert/strict")
for (const mode of ["tower", "adventure", "companion"])
    test(`Neryssa: ${mode}`, async (t) => {
        const browser = await chromium.launch({
            executablePath: process.env.CHROME_PATH,
            args: process.env.WEBGL ? ["--enable-unsafe-swiftshader"] : ["--disable-webgl"],
        })
        const dir = process.env.SHOTS,
            viewport = { width: 1366, height: 768 }
        const ctx = await browser.newContext({ viewport, recordVideo: dir ? { dir: "/tmp", size: viewport } : undefined })
        const p = await ctx.newPage(),
            errors = []
        p.setDefaultTimeout(60000)
        p.on("pageerror", (e) => {
            if (!errors.length) console.error(e.stack)
            errors.push(e.message)
        })
        t.after(async () => {
            await ctx.close()
            if (dir && !errors.length) await p.video().saveAs(`${dir}/${mode}.webm`)
            await browser.close()
            assert.deepEqual(errors.slice(0, 1), [])
        })
        await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
        await p.goto(process.env.PREVIEW_URL + (mode === "tower" ? "" : "?preview=a10"), { waitUntil: "domcontentloaded" })
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            window.bus = EventBus
            window.log = []
            EventBus.on("game-ready", (s) => (window.scene = s))
        })
        const click = (name) => p.getByRole("button", { name }).click()
        await click(/Jogar/)
        if (mode === "tower") {
            await click(/Torre Infinita/)
            await click(/Masmorra/i)
            await p.waitForFunction(() => window.scene?.preparation)
            await p.evaluate(() => scene.previewTide("Druidas", 300))
            await p.waitForFunction(() => window.scene?.playerTeam.getChildren().length === 4 && scene.state === "fighting")
            const sheet = () =>
                p.evaluate(() => {
                    const u = scene.playerTeam.getChildren()[0]
                    return { ap: u.abilityPower, description: u.constructor.describeAbility(u.abilitySheet()) }
                })
            const natural = await sheet()
            assert.match(natural.description, /3 impacts/)
            await p.evaluate(() => scene.previewTide("Druidas + Rod", 300))
            const equipped = await sheet()
            assert.ok(equipped.ap > natural.ap)
            assert.match(equipped.description, /5 impacts/)
            await p.evaluate(() => {
                scene.events.on("tide-impact", (u, id, v, offensive) => log.push({ id, name: v.name, offensive }))
                scene.previewTide("AP elevado", 300)
            })
            await p.waitForFunction(() => window.scene?.playerTeam.getChildren()[0]?.currents?.size >= 2)
        } else {
            await click(/Aventura/)
            await click(mode === "adventure" ? /Neryssa/i : /Jacrost/i)
            await click(/Iniciar aventura/i)
            await p.waitForFunction(() => window.scene?.combatClock.nowMs > 0)
            if (mode === "companion") {
                await p.evaluate(() => bus.emit("party-preview", "+neryssa"))
                await p.waitForFunction(() => scene.playerTeam.getChildren().some((u) => u.name === "neryssa"))
            }
            await p.evaluate(
                (resume) => {
                    scene.events.on("tide-impact", (u, id, v, offensive) => log.push({ id, name: v.name, offensive }))
                    const target = scene.enemyTeam.getChildren().find((u) => u.active)
                    if (resume) {
                        scene.events.once("tide-impact", () =>
                            scene.events.once("postupdate", () => {
                                scene.scene.pause()
                                if (!scene.flushSave()) throw Error(scene.expedition.saveError)
                                window.saved = [...scene.hero.currents][0].state
                            }),
                        )
                    } else target.health = target.maxHealth = 5000
                    bus.emit("party-preview", "fight")
                    bus.emit("party-preview", "resource")
                },
                mode === "adventure" && !process.env.WEBGL,
            )
            if (mode === "adventure" && !process.env.WEBGL) {
                await p.waitForFunction(() => !!window.saved)
                const before = await p.evaluate(() => ({ state: saved, history: log }))
                assert.equal(before.state.done, 1)
                await p.reload()
                await p.evaluate(async (history) => {
                    window.log = history
                    const { EventBus } = await import("/src/game/tools/EventBus.ts")
                    EventBus.once("game-ready", (s) => {
                        window.scene = s
                        window.loaded = structuredClone([...s.hero.currents][0].state)
                        s.events.on("tide-impact", (u, id, v, offensive) => log.push({ id, name: v.name, offensive }))
                    })
                }, before.history)
                await click(/Jogar/)
                await click(/Aventura/)
                await click(/Continuar sozinho/i)
                await p.waitForFunction(() => !!window.loaded)
                assert.deepEqual(await p.evaluate(() => loaded), before.state)
            }
        }
        await p.waitForFunction(() => log.filter((x) => x.id === log[0].id).length >= 2)
        if (dir) await p.screenshot({ path: `${dir}/${mode}.png` })
        const impacts = await p.evaluate(() => log.filter((x) => x.id === log[0].id))
        assert.deepEqual(
            impacts.slice(0, 2).map((x) => x.offensive),
            [true, false],
        )
        assert.equal(await p.evaluate(() => scene.game.renderer.type), process.env.WEBGL ? 2 : 1)
    })
