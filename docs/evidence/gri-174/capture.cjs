const { chromium } = require("playwright-core")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const webgl = !!process.env.WEBGL
async function run() {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
    try {
        const context = await browser.newContext({
            viewport: process.env.TOUCH || process.env.COMPACT ? { width: 360, height: 800 } : { width: 1280, height: 720 },
            hasTouch: !webgl,
            ...(process.env.RECORD ? { recordVideo: { dir: ".", size: { width: 1280, height: 720 } } } : {}),
        })
        const p = await context.newPage()
        if (process.env.COMPACT)
            await p.addInitScript(() => {
                let seed = 104
                const started = performance.now()
                Date.now = () => 1730000000000 + Math.floor(performance.now() - started)
                Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            })
        let errors = []
        p.on("pageerror", (e) => {
            if (errors.length < 2) console.log(e.stack)
            errors.push(e.message)
        })
        p.on("console", (m) => {
            if (m.type() === "error") console.log(m.text().slice(0, 160))
        })
        await p.goto(process.env.PREVIEW_URL || "http://localhost:7614", { timeout: 90000 })
        await p.evaluate(async () => {
            window.bus = (await import("/src/game/tools/EventBus.ts")).EventBus
            window.presets = (await import("/src/game/systems/Arena/ArenaPresets.ts")).arenas
            window.themes = (await import("/src/game/systems/Arena/ArenaThemeRegistry.ts")).themes
            window.reg = (await import("/src/game/creature/CharacterRegistry.ts")).CharacterRegistry
            bus.on("game-ready", (s) => {
                window.s = s
                window.team = s.playerTeam
                window.hud = s.preparation
            })
            window.zone = (source, index = 0) => {
                const r = hud.zones.filter((z) => z.source === source)[index].rect
                return [r.x + r.w / 2, r.y + r.h / 2]
            }
            window.point = (o) => Object.values(s.grid.worldToReact(o.x, o.y))
            window.free = () => {
                const g = s.grid.geometry()
                for (let row = g.rows - 1; row >= g.allowedRowStart; row--)
                    for (let col = g.cols - 1; col >= 0; col--) if (!team.getCreatureInCell(col, row)) return point(s.grid.cellToCenter(col, row))
            }
            window.stats = () => ({
                objects: s.children.length,
                textures: s.textures.getTextureKeys().length,
                sprites: hud.root.getAll().reduce((n, g) => n + (g.list?.filter((o) => o.list?.some((c) => c.type === "Sprite")).length ?? 0), 0),
                anims: Object.keys(s.anims.anims.entries).length,
                physics: s.physics.world.bodies.size,
                tweens: s.tweens.getTweens().length,
                timers: s.time._active.length,
                listeners: bus.eventNames().reduce((n, k) => n + bus.listenerCount(k), 0),
                interactive: s.input._list.length,
            })
        })
        await p.getByRole("button", { name: /Nova Masmorra/i }).click()
        const ready = () =>
            p.waitForFunction(() => window.hud && !hud.disposed && !hud.dirty && !hud.motion && hud.zones.length > 1 && s.sys.isActive(), null, {
                timeout: webgl ? 150000 : 90000,
            })
        await ready()
        const frames = (n = 5) =>
            p.evaluate(
                (n) =>
                    new Promise((done) => {
                        function frame() {
                            if (--n > 0) requestAnimationFrame(frame)
                            else done(true)
                        }
                        frame()
                    }),
                n,
            )
        async function shot(name) {
            await frames()
            await p.screenshot({ path: `${name}.png` })
        }
        const drag = async (from, to, cancel = false) => {
            console.log({ from, to })
            await p.mouse.move(...from)
            await p.mouse.down()
            await p.mouse.move(...to, { steps: 20 })
            if (cancel) await p.evaluate(() => window.dispatchEvent(new Event("blur")))
            await p.mouse.up()
            await frames()
        }
        if (process.env.COMPACT) {
            await require("./revisao-visual-v3/compact.cjs")(p, ready, frames, drag, shot)
            assert.deepEqual(errors, [])
            await context.close()
            return
        }
        if (!process.env.MATRIX && !process.env.MERGES && !process.env.TOUCH) await shot(webgl ? "webgl" : "loja")
        const crowd = async () => {
            await p.evaluate(() => {
                team.bench.characters = ["clover", "dracula", "frank", "jadis", "sorita", "lizwan", "banguela", "vania"].map((name, i) =>
                    reg.definition(name).offerDto("guest-" + i, 1),
                )
                team.bench.save()
            })
            await ready()
        }
        if (process.env.TOUCH) {
            await require("./touch.cjs")(p, frames, shot)
        } else if (process.env.MATRIX) {
            for (let i = 0; i < 8; i++) {
                const [width, height] = [
                    [1280, 720],
                    [390, 844],
                    [844, 390],
                    [1920, 1080],
                    [800, 360],
                    [360, 800],
                ][i % 6]
                await p.setViewportSize({ width, height })
                await frames()
                await p.evaluate(
                    (i) =>
                        new Promise((resolve) => {
                            const preset = presets[i % 3],
                                appearance = { theme: themes[i].id, seed: 42 }
                            if (s.arena.definition === preset) {
                                s.applyArenaTheme(appearance)
                                resolve(true)
                            } else {
                                bus.once("game-ready", () => resolve(true))
                                s.applyArena(i % 3 ? preset : null, i % 3 !== 0, appearance)
                            }
                        }),
                    i,
                )
                await ready()
                await frames()
                await p.evaluate((i) => {
                    if (s.arenaDebug.appearance.theme !== themes[i].id) s.applyArenaTheme({ theme: themes[i].id, seed: 42 })
                }, i)
                await ready()
                await crowd()
                await shot(`${webgl ? "webgl" : "canvas"}-${i}-${width}`)
                console.log(`Captured ${webgl ? "webgl" : "canvas"} theme ${i}`)
            }
        } else if (process.env.MERGES) {
            const cases = []
            for (const [field, reserve] of [
                [0, true],
                [0, false],
                [1, true],
                [2, false],
            ]) {
                const before = await p.evaluate(
                    ({ field, reserve }) => {
                        const name = ["clover", "dracula", "frank", "jadis", "ruka", "vania"].find(
                            (n) => reg.has(n) && !team.getChildren().some((c) => c.name === n),
                        )
                        const dto = (id) => reg.definition(name).offerDto(`${name}-${id}`, 1)
                        team.bench.characters = [dto("a"), dto("b")]
                        for (const c of team.bench.characters.slice(0, field)) if (!team.bench.summon(c.id)) throw Error("setup failed")
                        team.bench.save()
                        const cost = team.store.getCost(1)
                        team.store.items = [{ character: dto("offer"), sold: false, cost }]
                        s.changePlayerGold(0)
                        bus.emit("character-store", team.store.items)
                        return { field, reserve, name, cost, keeper: field ? point(team.getById(`${name}-a`)) : null }
                    },
                    { field, reserve },
                )
                await ready()
                const offer = await p.evaluate(() => zone("store"))
                const dest = await p.evaluate((reserve) => (reserve ? point(s.tavern) : free()), reserve)
                await drag(offer, dest)
                assert.equal(await p.evaluate(() => team.store.items[0].sold), false)
                await p.evaluate((cost) => s.changePlayerGold(cost), before.cost)
                await frames()
                await drag(offer, await p.evaluate(() => point(team.getChildren()[0])))
                assert.equal(await p.evaluate(() => team.store.items[0].sold), false)
                await drag(offer, dest)
                await p.waitForFunction(() => team.store.items[0].sold && !team.getChildren().some((c) => c.merging), null, { timeout: 5000 })
                const after = await p.evaluate(
                    (name) => ({
                        gold: s.playerGold,
                        board: team
                            .getChildren()
                            .filter((c) => c.name === name)
                            .map((c) => [c.level, point(c)]),
                        bench: team.bench.characters.map((c) => c.level),
                    }),
                    before.name,
                )
                assert.deepEqual(after, {
                    gold: 0,
                    board: !field && reserve ? [] : [[2, before.keeper ?? dest]],
                    bench: !field && reserve ? [2] : [],
                })
                cases.push({ before, dest, after })
            }
            fs.writeFileSync("fusoes.json", JSON.stringify(cases, null, 2))
        } else {
            await p.evaluate(() => s.changePlayerGold(0))
            await frames()
            const first = await p.evaluate(() => zone("store"))
            await p.mouse.click(...first)
            await p.locator(".MuiDrawer-paper:visible").last().waitFor({ timeout: 5000 })
            await frames(22)
            await shot("ficha-loja")
            await p.evaluate(() => {
                bus.emit("select-char", null)
                s.changePlayerGold(30)
            })
            await frames(20)
            const cell = await p.evaluate(() => free())
            await drag(first, cell)
            assert.equal(await p.evaluate(() => team.store.items[0].sold), true)
            await p.mouse.click(...cell)
            await frames(20)
            await shot("ficha-campo")
            await drag(await p.evaluate(() => zone("store")), await p.evaluate(() => point(s.tavern)))
            assert.equal(await p.evaluate(() => team.store.items[1].sold), true)
            await p.evaluate(() => {
                bus.emit("select-char", null)
                const def = reg.definition("clover")
                team.bench.characters = ["A", "B", "C"].map((id) => def.offerDto(id, id === "A" ? 3 : 2))
                team.bench.save()
            })
            await ready()
            await shot("taverna")
            await p.mouse.click(...(await p.evaluate(() => zone("bench"))))
            const copy = (id) => p.locator(`[data-copy="${id}"]`)
            await copy("B").waitFor({ timeout: 5000 })
            await frames(20)
            await copy("B").click()
            await shot("ficha-taverna")
            const row = async (id) => {
                const b = await copy(id).boundingBox()
                return [b.x + 12, b.y + 18]
            }
            const shop = await p.evaluate(() => point(s.shopkeeper))
            const before = await p.evaluate(() => s.playerGold)
            await drag(await row("C"), shop, true)
            assert.equal(await p.evaluate(() => s.playerGold), before)
            await drag(await row("C"), shop)
            assert.equal(await p.evaluate(() => s.playerGold - team.store.getCost(2)), before)
            assert.equal(await copy("B").getAttribute("aria-current"), "true")
            await drag(await row("B"), await p.evaluate(() => free()))
            assert.ok(await p.evaluate(() => !!team.getById("B")))
            assert.equal(await copy("A").getAttribute("aria-current"), "true")
            await drag(await row("A"), shop)
            assert.equal(await copy("A").count(), 0)
            await p.evaluate(async () => s.changePlayerGold((await import("/src/game/creature/character/StoreReroll.ts")).PAID_REROLL_COST))
            await frames()
            await p.mouse.click(...(await p.evaluate(() => hud.controlCenter("reroll"))))
            await frames()
            assert.equal(await p.evaluate(() => s.playerGold), 0)
            await p.mouse.click(...(await p.evaluate(() => hud.controlCenter("reroll"))))
            assert.equal(await p.evaluate(() => s.playerGold), 0)
            await ready()
            await p.mouse.click(...(await p.evaluate(() => point(s.shopkeeper))))
            await p.waitForFunction(() => !hud.store.isOpen && !hud.motion, null, { timeout: 5000 })
            await shot("recolhida")
            await p.mouse.click(...(await p.evaluate(() => point(s.shopkeeper))))
            await p.waitForFunction(() => hud.store.isOpen && hud.motion, null, { timeout: 5000 })
            await p.waitForFunction(() =>
                hud.recruits.group.list.some((g) => g.alpha > 0 && g.alpha < 1 && g.list.some((o) => o.anims?.currentAnim?.key.includes("walking"))),
            )
            await ready()
            await crowd()
            await shot("cheia")
            await p.mouse.move(...(await p.evaluate(() => zone("bench"))))
            await p.mouse.wheel(0, 120)
            await p.waitForFunction(() => hud.offset > 0 && !hud.motion && !hud.dirty)
            await shot("pagina")
            await p.mouse.wheel(0, -120)
            await p.waitForFunction(() => hud.offset === 0 && !hud.motion && !hud.dirty)
            const settled = async () => {
                await ready()
                await frames(4)
            }
            await settled()
            const camera = () => p.evaluate(() => [s.camera.zoom, s.camera.scrollX, s.camera.scrollY, point(s.tavern), point(s.shopkeeper)])
            const cameraBefore = await camera()
            assert.equal(
                await p.evaluate(() => {
                    const stable = hud.zones.find((z) => z.source === "store").figure
                    hud.refresh()
                    hud.update()
                    return (
                        hud.zones.some((z) => z.figure === stable) &&
                        hud.zones
                            .filter((z) => z.dto)
                            .every((z) => !z.figure.body && z.figure.anims.currentAnim.key.includes("idle") && !team.contains(z.figure))
                    )
                }),
                true,
            )
            const a = await p.evaluate(() => stats())
            for (let i = 0; i < 20; i++) {
                await p.evaluate(() => bus.emit("toggle-bench"))
                await settled()
                assert.deepEqual(await camera(), cameraBefore)
            }
            await settled()
            const b = await p.evaluate(() => stats())
            console.log({ a, b })
            assert.deepEqual(b, a)
            fs.writeFileSync("estabilidade.json", JSON.stringify({ a, b }, null, 2))
            await p.mouse.click(...(await p.evaluate(() => hud.controlCenter("fight"))))
            await p.waitForFunction(() => s.state === "fighting", null, { timeout: 5000 })
            if (process.env.CONTINUE_RUN) {
                await shot("combate")
                await p.waitForFunction(() => s.canPrepare() && hud.zones.length > 1, null, { timeout: 120000 })
                await ready()
                await shot("retorno")
                const saved = await p.evaluate(() =>
                    team
                        .getChildren()
                        .map((c) => c.id)
                        .sort(),
                )
                await p.keyboard.press("Escape")
                await p.getByRole("button", { name: "Sair", exact: true }).click()
                await p.getByRole("button", { name: "Continuar", exact: true }).click()
                await ready()
                assert.deepEqual(
                    await p.evaluate(() =>
                        team
                            .getChildren()
                            .map((c) => c.id)
                            .sort(),
                    ),
                    saved,
                )
                await p.keyboard.press("Space")
                await p.waitForFunction(() => s.state === "fighting", null, { timeout: 5000 })
            }
        }
        assert.deepEqual(errors, [])
        await context.close()
        if (p.video()) {
            await p.video().saveAs("operacoes.webm")
            await p.video().delete()
        }
    } finally {
        await browser.close()
    }
}
run().catch((e) => {
    console.error(e)
    process.exitCode = 1
})
