const assert = require("node:assert/strict")
const fs = require("node:fs")

module.exports = async function portrait(p, frames, shot) {
    const session = await p.context().newCDPSession(p)
    const touch = (type, ...touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints })
    const tap = async ([x, y]) => {
        await touch("touchStart", { x, y })
        await touch("touchEnd")
        await frames()
    }
    const drag = async ([x, y], [tx, ty], cancel = false) => {
        await touch("touchStart", { x, y })
        for (let i = 1; i <= 12; i++) await touch("touchMove", { x: x + ((tx - x) * i) / 12, y: y + ((ty - y) * i) / 12 })
        assert.equal(await p.evaluate(() => hud.drag.press?.state), "drag")
        await touch(cancel ? "touchCancel" : "touchEnd")
        await frames()
    }
    const center = async (locator) => {
        const b = await locator.boundingBox()
        assert.ok(b, `Missing ${locator}`)
        return [b.x + b.width / 2, b.y + b.height / 2]
    }
    const close = async () => {
        await tap(await center(p.locator('.MuiDrawer-paper [data-testid="CloseIcon"]').last()))
        await frames(20)
    }
    const snapshot = () =>
        p.evaluate(() => ({
            gold: s.playerGold,
            board: team.getChildren().map((c) => [c.id, c.boardX, c.boardY]),
            bench: team.bench.characters.map((c) => c.id),
            sold: team.store.items.filter((o) => o.sold).map((o) => o.character.id),
        }))
    const cell = () =>
        p.evaluate(() => {
            const g = s.grid.geometry()
            for (let row = g.rows - 1; row >= g.allowedRowStart; row--)
                for (let col = g.cols - 1; col >= 0; col--) {
                    if (team.getCreatureInCell(col, row)) continue
                    const { x, y } = s.grid.cellToCenter(col, row)
                    return { screen: point({ x, y }), x, y }
                }
            throw Error("Missing cell")
        })
    await p.evaluate(() => {
        window.selection = null
        bus.on("select-char", (value) => (window.selection = value))
        s.changePlayerGold(30)
        // Choose distinct types to isolate purchases from automatic triplets.
        team.store.items = ["clover", "dracula", "frank", "jadis", "sorita"].map((name, i) => ({
            character: reg.definition(name).offerDto(`offer-${i}`, 1),
            cost: team.store.getCost(1),
            sold: false,
        }))
        bus.emit("character-store", team.store.items)
    })
    const ready = () => p.waitForFunction(() => !hud.dirty && !hud.motion)
    await ready()
    await shot("toque-360")
    const before = await snapshot()
    const longPress = await p.evaluate(async () => (await import("/src/game/ui/Preparation/PreparationDragController.ts")).LONG_PRESS_MS)
    for (const key of ["reroll", "fight"]) {
        const [x, y] = await p.evaluate((key) => hud.controlCenter(key), key)
        await touch("touchStart", { x, y })
        await p.waitForFunction((ms) => hud.drag.press?.state === "pressed" && performance.now() - hud.drag.press.startedAt > ms, longPress, {
            timeout: 3000,
        })
        await touch("touchEnd")
        await frames()
        assert.equal(await p.evaluate(() => s.state), "idle")
        assert.deepEqual(await snapshot(), before)
    }
    const price = await p.evaluate(() => team.store.getCost(1))
    const fifth = await p.evaluate(() => zone("store", 4))
    await tap(
        await p.evaluate(() => {
            const r = hud.zones.filter((z) => z.source === "store")[4].rect
            return [r.x + r.w / 2, r.y + 20]
        }),
    )
    assert.equal(await p.evaluate(() => selection?.offerId), "offer-4")
    await frames(20)
    await close()
    const target = await cell()
    await drag(fifth, target.screen)
    const placed = await snapshot()
    assert.deepEqual(placed, { ...before, gold: before.gold - price, board: [...before.board, ["offer-4", target.x, target.y]], sold: ["offer-4"] })
    await drag(await p.evaluate(() => zone("store")), await p.evaluate(() => point(s.tavern)))
    const reserved = await snapshot()
    assert.deepEqual(reserved, { ...placed, gold: placed.gold - price, bench: ["offer-0"], sold: ["offer-0", "offer-4"] })
    await p.evaluate(() => {
        team.bench.characters = ["A", "B", "C"].map((id) => reg.definition("clover").offerDto(id, id === "A" ? 3 : 2))
        team.bench.save()
    })
    await ready()
    const group = await p.evaluate(() => zone("bench"))
    const row = (id) => p.locator(`[data-copy="${id}"]`)
    const grip = (id) => center(row(id).locator("[data-grip]"))
    const selected = async (id) => assert.equal(await row(id).getAttribute("aria-current", { timeout: 3000 }), "true")
    for (let attempt = 0; attempt < 2; attempt++) {
        await tap(group)
        await frames(20)
        await selected("A")
        // A captured press on B ends inside C, below the touch drag threshold.
        const b = await row("B").boundingBox()
        const x = b.x + b.width / 2
        await touch("touchStart", { x, y: b.y + b.height - 3 })
        await touch("touchMove", { x, y: b.y + b.height + 3 })
        await touch("touchEnd")
        await frames()
        await selected("A")
        // Suppress the compatibility click: selection must already happen on pointerup.
        await row("B").evaluate((el) => el.addEventListener("click", (e) => e.stopPropagation(), { once: true }))
        await tap(await center(row("B").locator("span:not([data-grip])").last()))
        await selected("B")
        assert.equal(await p.evaluate(() => hud.hit(...zone("bench")).dto.id), "B")
        if (!attempt) await close()
    }
    await shot("toque-ficha")
    const shop = await p.evaluate(() => point(s.shopkeeper))
    const copies = await snapshot()
    await drag(await grip("C"), shop, true)
    assert.deepEqual(await snapshot(), copies)
    await selected("B")
    await drag(await grip("C"), shop)
    const sold = await snapshot()
    assert.deepEqual(sold, { ...copies, gold: copies.gold + (await p.evaluate(() => team.store.getCost(2))), bench: ["A", "B"] })
    await selected("B")
    const destination = await cell()
    await drag(await grip("B"), destination.screen)
    const summoned = await snapshot()
    assert.deepEqual(summoned, { ...sold, bench: ["A"], board: [...sold.board, ["B", destination.x, destination.y]] })
    await selected("A")
    await close()
    const origin = await p.evaluate(() => zone("store"))
    for (const open of [false, true]) {
        assert.deepEqual(
            await p.evaluate((origin) => {
                bus.emit("toggle-store")
                s.tweens.pauseAll()
                return [
                    hud.store.isOpen,
                    !!hud.hit(...hud.controlCenter("fight"))?.plate,
                    hud.hit(...zone("bench"))?.dto?.id,
                    !!hud.hit(...origin)?.dto,
                ]
            }, origin),
            [open, true, "A", false],
        )
        await tap(origin)
        assert.equal(await p.evaluate(() => selection), null)
        await p.evaluate(() => {
            s.tweens.resumeAll()
        })
        await p.waitForFunction(() => !hud.motion && !hud.dirty, null, { timeout: 3000 })
    }
    await p.setViewportSize({ width: 844, height: 390 })
    const settled = (open) =>
        p.waitForFunction((open) => s.scale.width === 844 && !hud.motion && !hud.dirty && hud.store.isOpen === open, open, { timeout: 5000 })
    await settled(true)
    const startClosing = () =>
        p.evaluate(() => {
            bus.emit("toggle-store")
            s.tweens.pauseAll()
        })
    const finishClosing = async () => {
        await p.evaluate(() => {
            s.tweens.resumeAll()
        })
        await settled(false)
    }
    const reopen = async () => {
        await p.evaluate(() => bus.emit("open-store"))
        await settled(true)
    }
    const offers = () => p.evaluate(() => team.store.items.map((o) => o.character.id))
    const originalOffers = await offers()
    const [rx, ry] = await p.evaluate(() => hud.controlCenter("reroll"))
    const reroll = await p.evaluateHandle(() => hud.hit(...hud.controlCenter("reroll")).tap)
    await startClosing()
    await touch("touchStart", { x: rx, y: ry })
    const accepted = await p.evaluate(() => !!hud.drag.press)
    await finishClosing()
    await touch("touchEnd")
    await frames()
    assert.deepEqual(await offers(), originalOffers)
    assert.deepEqual(await snapshot(), summoned)
    assert.equal(accepted, false)
    // Even an already captured callback must recheck visibility at activation.
    await reroll.evaluate((tap) => tap())
    await reroll.dispose()
    assert.deepEqual(await offers(), originalOffers)
    assert.deepEqual(await snapshot(), summoned)

    await reopen()
    const [bx, by] = await p.evaluate(() => zone("bench"))
    const {
        screen: [tx, ty],
    } = await cell()
    await startClosing()
    await touch("touchStart", { x: bx, y: by })
    await touch("touchMove", { x: tx, y: ty })
    assert.equal(await p.evaluate(() => hud.drag.press?.state), "drag")
    await finishClosing()
    assert.equal(await p.evaluate(() => hud.drag.press?.state), "drag")
    await p.setViewportSize({ width: 800, height: 360 })
    await p.waitForFunction(() => s.scale.width === 800)
    const cancelled = await p.evaluate(() => !hud.drag.press)
    await touch("touchEnd") // No new move after the camera changed.
    await frames()
    assert.equal(cancelled, true)
    assert.deepEqual(await snapshot(), summoned)
    await p.setViewportSize({ width: 844, height: 390 })
    await settled(false)
    await reopen()
    await startClosing()
    const fight = await p.evaluate(() => hud.controlCenter("fight"))
    await touch("touchStart", { x: fight[0], y: fight[1] })
    assert.equal(await p.evaluate(() => !!hud.drag.press?.zone.plate), true)
    await touch("touchEnd")
    await p.evaluate(() => {
        s.tweens.resumeAll()
    })
    await p.waitForFunction(() => s.state === "fighting", null, { timeout: 3000 })
    assert.equal(await p.evaluate(() => s.state), "fighting")
    fs.writeFileSync("toque.json", JSON.stringify({ before, placed, reserved, copies, sold, summoned }, null, 2))
}
