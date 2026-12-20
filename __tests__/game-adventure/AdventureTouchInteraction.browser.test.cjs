const test = require("node:test")
const assert = require("node:assert/strict")
const { party, wait } = require("./economyBrowser.cjs")
const controls = require("./touchControls.cjs")
const { zone } = require("./inventoryCanvas.cjs")

test("Coletar stays under the first finger when movement starts", async (t) => {
    const [p] = await party(t, "touch-action-first", false, "Maximus")
    await p.setViewportSize({ width: 390, height: 844 })
    await wait(p, () => s.scale.width === 390 && s.scale.height === 844)
    const { send, point, pause } = await controls(p)
    const aim = { id: 2, x: 200, y: 600 }, move = { id: 1, x: 150, y: 550 }
    await p.evaluate(() => {
        s.economy.authority.put({ kind: "gold", amount: 7 }, { x: h.x, y: h.y })
        s.economy.changed()
    })
    await wait(p, () => s.geometry.interaction.near?.verb === "Coletar")
    for (const cancel of [true, false]) {
        await send("touchStart", aim)
        await send("touchEnd", aim)
        const button = await point()
        await send("touchStart", button)
        await send("touchStart", move)
        await pause()
        assert.ok(await p.evaluate(() => s.adventureHud.pointer.actionPressed && !!s.controls.touch.bounds("move")))
        assert.deepEqual(await point(), button)
        if (cancel) {
            await send("touchMove", { ...button, y: button.y - 70 })
            assert.notDeepEqual(await point(), button)
            assert.equal(await p.evaluate(() => s.adventureHud.pressed), false)
        }
        await send("touchEnd", button)
        assert.ok(await p.evaluate(() => !!s.controls.touch.bounds("move")))
        await send("touchEnd", move)
        if (cancel) {
            await pause()
            assert.equal(await p.evaluate(() => ec.market.ground.length), 1)
        }
    }
    await wait(p, () => !ec.market.ground.length)
    assert.equal(await p.evaluate(() => ec.wallet.gold), 7)
})

for (const portrait of [true, false])
    test(`floating controls ${portrait ? "portrait" : "landscape"}`, async (t) => {
        const [p] = await party(t, portrait ? "touch-portrait" : "touch-landscape", false, portrait ? "Maximus" : "Laherce")
        const { send, point, pause, tap } = await controls(p)
        await p.evaluate(() => {
            for (const e of s.enemyTeam.getChildren()) e.frozen = true
        })
        const width = portrait ? 390 : 844, height = portrait ? 844 : 390
        await p.setViewportSize({ width, height })
        await wait(p, ([w, h]) => s.scale.width === w && s.scale.height === h, [width, height])
        // Seed 42: open east-west passage in the starting room, before the first door.
        await p.evaluate(() => {
            h.teleportTo(310, 1920)
            for (const x of [500, 730]) s.economy.authority.put({ kind: "gold", amount: 7 }, { x, y: h.y })
            s.economy.changed()
        })
        await wait(p, () => ec.market.ground.length === 2 && !s.geometry.interaction.near)
        const walk = { id: 1, x: portrait ? 150 : 110, y: portrait ? 515 : 280 }
        const sight = { id: 2, x: portrait ? 200 : 580, y: portrait ? 600 : 260 }
        const position = () => p.evaluate(() => h.x)
        assert.ok(await p.evaluate(() => !s.adventureHud.origin && !s.adventureHud.zones.some(z => z.name === "interact")))
        await send("touchStart", walk)
        await send("touchMove", { ...walk, x: walk.x + 38 })
        for (const afterAim of [false, true]) {
            const count = afterAim ? 1 : 2
            await wait(p, () => s.geometry.interaction.near?.verb === "Coletar")
            if (afterAim) {
                await send("touchStart", sight)
                const anchor = await point()
                await send("touchMove", { ...sight, x: sight.x + 50 })
                assert.deepEqual(await point(), anchor)
                await send("touchEnd", sight)
                assert.deepEqual(await point(), anchor)
                assert.ok(await p.evaluate(() => {
                    const hud = s.adventureHud, b = hud.buttonBox, m = s.controls.touch.bounds("move")
                    return hud.root.getIndex(hud.pads) < hud.root.getIndex(hud.panel.root) &&
                        (b.x >= m.left + m.width || b.x + b.width <= m.left || b.y >= m.top + m.height || b.y + b.height <= m.top)
                }))
            } else assert.ok(await p.evaluate(() => !s.adventureHud.origin))
            assert.equal(await zone(p, "interact").innerText(), "Coletar")
            const button = await point(), before = await position()
            await send("touchStart", button)
            await wait(p, x => h.x > x + 5, before)
            assert.deepEqual(await point(), button)
            assert.equal(await p.evaluate(() => ec.market.ground.length), count)
            if (process.env.ADVENTURE_SHOTS) await p.screenshot({ path: `${process.env.ADVENTURE_SHOTS}/gold-${width}-${afterAim}.png` })
            const held = await position()
            await send("touchEnd", button)
            await wait(p, n => ec.market.ground.length === n - 1, count)
            const collected = await position()
            await wait(p, x => h.x > x + 5, collected)
            assert.equal(await p.evaluate(() => ec.wallet.gold), (3 - count) * 7)
            assert.equal(await p.evaluate(() => s.controls.touch.vector("move").x), 1)
            t.diagnostic(JSON.stringify({ afterAim, before, held, collected, after: await position() }))
        }
        await send("touchEnd", walk)
        for (const [width, height] of portrait
            ? [
                  [320, 568],
                  [390, 568],
                  [390, 844],
              ]
            : [
                  [568, 320],
                  [960, 540],
                  [844, 390],
              ]) {
            await p.setViewportSize({ width, height })
            await wait(p, ([w, h]) => s.scale.width === w && s.scale.height === h, [width, height])
            const a = { id: 1, x: 6, y: height * 0.72 },
                b = { id: 2, x: width - 7, y: height - 14 }
            const first = portrait ? a : b,
                second = portrait ? b : a
            await send("touchStart", first)
            await send("touchStart", second)
            await pause()
            assert.deepEqual(await p.evaluate(() => ["move", "aim"].map((k) => s.controls.touch.vector(k))), [
                { x: 0, y: 0 },
                { x: 0, y: 0 },
            ])
            for (let i = 1; i <= 6; i++) {
                a.x = 6 + width * 0.1 * i
                b.x = width - 7 - width * 0.1 * i
                await send("touchMove", a, b)
            }
            await pause()
            await wait(p, () => s.encounter.command.moveX > 0 && s.encounter.command.aimX < 0)
            await send("touchEnd", first)
            await pause()
            assert.deepEqual(await p.evaluate(() => ["move", "aim"].map((k) => !!s.controls.touch.vector(k))), [!portrait, portrait])
            first.y = height * 0.57
            first.x = portrait ? width * 0.25 : width * 0.65
            await send("touchStart", first)
            await pause()
            await send("touchCancel")
            await wait(p, () => !s.encounter.command.moveX && !s.encounter.command.aimX)
        }
        const { width: w, height: h } = p.viewportSize()
        await p.evaluate(() => {
            const e = s.economy
            e.authority.put({ kind: "item", item: { key: "rod", id: e.authority.next() } }, { x: h.x + 30, y: h.y + 30 })
            e.changed()
        })
        await wait(p, () => s.geometry.interaction.near?.drop?.item?.key === "rod")
        const obj = await p.evaluate(() => {
            const o = s.geometry.interaction.near,
                v = s.view,
                r = s.game.canvas.getBoundingClientRect()
            return { id: 1, x: r.x + ((o.x - v.x) * r.width) / v.width, y: r.y + ((o.y - v.y) * r.height) / v.height }
        })
        await send("touchStart", obj)
        await send("touchMove", { ...obj, x: obj.x + 50 })
        await send("touchMove", obj)
        await send("touchEnd", obj)
        await pause()
        assert.equal(await p.evaluate(() => ec.market.ground.length), 1)
        await p.touchscreen.tap(obj.x, obj.y)
        await wait(p, () => !ec.market.ground.length)
        await p.evaluate(() => {
            const e = s.economy
            const id = e.authority.nextPotion()
            e.authority.market.ground.push({ id: "drop:" + id, kind: "item", item: { key: "healthpotion", id }, x: h.x + 15, y: h.y })
            e.changed()
        })
        await wait(p, () => s.geometry.interaction.near?.drop?.item?.key === "healthpotion")
        await tap()
        await wait(p, () => !ec.market.ground.length)
        await p.evaluate(() => {
            for (const key of ["left", "right", "top", "bottom"])
                document.documentElement.style.setProperty("--" + key, key === "left" || key === "right" ? "30px" : "15px")
        })
        await p.setViewportSize({ width: w + 60, height: h + 30 })
        await wait(p, ([w, h]) => s.scale.width === w && s.scale.height === h, [w, h])
        const move = { id: 1, x: 65, y: h * 0.8 },
            aim = { id: 2, x: w * 0.74, y: h * 0.48 }
        await p.evaluate(() => {
            const door = s.geometry.doors.find((d) => d.bounds.width === 64 && !d.bounds.gate)
            h.teleportTo(door.bounds.x - 65, door.bounds.y + 64)
            s.view = undefined
            window.door = door
        })
        await wait(p, () => s.geometry.interaction.near === door)
        await send("touchStart", move)
        move.x += 38
        await send("touchMove", move)
        await wait(p, () => h.body.right >= door.bounds.x - 1)
        if (!portrait) {
            await p.evaluate(() => {
                window.enemy = s.enemyTeam.getChildren().find((u) => u.name === "skeleton" && u.active)
                // Creature.teleportTo ignores movement while frozen.
                enemy.frozen = false
                enemy.teleportTo(door.bounds.x + 160, door.bounds.y + 64)
                enemy.frozen = true
                window.hp = enemy.health
            })
            aim.x = w * 0.78
            aim.y = h * 0.82
            await send("touchStart", aim)
            aim.x += 36
            await send("touchMove", aim)
            await pause()
            assert.ok(await p.evaluate(() => enemy.health === hp))
        }
        await tap()
        await send("touchEnd", move)
        await wait(p, () => door.open)
        if (!portrait) {
            await p.waitForFunction(() => enemy.health < hp, null, { timeout: 15000 })
            await pause()
            await send("touchEnd", aim)
        }
        for (const [open, close] of [
            ["map", "close-map"],
            ["hero-sheet", "close-character"],
            ["chest", "chest"],
            ["menu", "Continuar"],
        ]) {
            await send("touchStart", move)
            await tap(open)
            await pause()
            if (open !== "map") assert.equal(await p.evaluate(() => !!s.controls.touch.vector("move")), false)
            await send("touchEnd", move)
            await tap(close)
            await wait(p, () => s.adventureHud.layer === "world")
        }
    })
