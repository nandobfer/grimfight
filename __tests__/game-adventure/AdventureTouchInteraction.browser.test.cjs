const test = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot } = require("./economyBrowser.cjs")
const controls = require("./touchControls.cjs")
const { zone } = require("./inventoryCanvas.cjs")

for (const portrait of [true, false])
    test(`floating controls ${portrait ? "portrait" : "landscape"}`, async (t) => {
        const [p] = await party(t, portrait ? "touch-portrait" : "touch-landscape", false, portrait ? "Maximus" : "Laherce")
        const { send, point, pause, tap } = await controls(p)
        await p.evaluate(() => {
            for (const e of s.enemyTeam.getChildren()) e.frozen = true
        })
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
        for (const afterAim of [false, true]) {
            await p.evaluate(() => {
                s.economy.authority.put({ kind: "gold", amount: 7 }, { x: h.x, y: h.y + 10 })
                s.economy.changed()
            })
            await wait(p, () => s.geometry.interaction.near?.verb === "Coletar")
            if (afterAim) {
                await send("touchStart", aim)
                const anchor = await point()
                aim.x -= 65
                aim.y += 45
                await send("touchMove", aim)
                await pause()
                assert.deepEqual(await point(), anchor)
                await send("touchEnd", aim)
                assert.deepEqual(await point(), anchor)
            }
            await pause()
            assert.equal(await p.evaluate(() => ec.market.ground.length), 1)
            assert.equal(await zone(p, "interact").innerText(), "Coletar")
            await shot(p, `gold-${w}-${afterAim}`)
            await tap()
            await wait(p, () => !ec.market.ground.length)
            assert.equal(await p.evaluate(() => s.encounter.command.moveX), 1)
        }
        assert.equal(await p.evaluate(() => ec.wallet.gold), 14)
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
