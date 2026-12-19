const fs = require("node:fs")
const assert = require("node:assert/strict")
module.exports = async (p, ready, frames, drag, shot) => {
    const version = process.env.COMPACT
    const reference = version === "v2"
    const report = { sizes: [] }
    await p.evaluate(() => {
        team.store.items = ["clover", "dracula", "frank", "jadis", "sorita"].map((name, i) => ({
            character: reg.definition(name).offerDto("offer-" + i, 1),
            sold: false,
            cost: team.store.getCost(1),
        }))
        bus.emit("character-store", team.store.items)
    })
    await ready()
    await p.evaluate(() => {
        window.trace = []
        window.original = hud.recruits
        window.unit = () => [...hud.recruits.guests.values()][0]
        window.first = unit().sprite
        window.snapshot = () => ({
            ms: Math.round(performance.now()),
            canvas: s.game.canvas.getBoundingClientRect().toJSON(),
            height: visualViewport.height,
            parent: s.scale.parent.clientHeight,
            dimensions: [s.scale.width, s.scale.height],
            same: first === unit()?.sprite,
            group: original === hud.recruits,
            moving: hud.motion,
            open: hud.store.isOpen,
            offers: team.store.items.map((i) => i.character.id),
            gold: s.playerGold,
        })
        trace.push(snapshot())
        window.logResize = () => trace.push(snapshot())
        s.scale.on("resize", logResize)
    })
    await p.waitForTimeout(reference ? 1200 : 30000)
    await p.evaluate(() => trace.push(snapshot()))
    // Simulate a mobile browser moving the canvas between ScaleManager bounds checks.
    for (let i = 0; i < 8; i++) {
        await p.evaluate((i) => {
            s.game.canvas.style.transform = `translateY(${i % 2 ? 0 : 0.5}px)`
        }, i)
        await p.waitForTimeout(510)
    }
    await ready()
    report.trace = await p.evaluate(() => {
        s.scale.off("resize", logResize)
        return trace
    })
    console.log(
        "Resize log",
        report.trace.map((x) => [x.ms, x.same, x.moving]),
    )
    if (!reference) assert.ok(report.trace.every((x) => x.same && x.group && !x.moving))
    for (const [width, height] of [
        [360, 800],
        [800, 360],
        [1280, 720],
        [390, 844],
        [412, 915],
        [360, 670],
        [640, 200],
        [620, 360],
        [640, 360],
        [700, 360],
        [844, 390],
        [1920, 1080],
    ]) {
        await p.setViewportSize({ width, height })
        await p.waitForFunction(([w, h]) => hud.layout.w === w && hud.layout.h === h, [width, height])
        await ready()
        await frames()
        report.sizes.push(
            await p.evaluate(() => {
                const { w, h, offers, side, bottom, yard, zoom, floorTop } = hud.layout
                return {
                    w,
                    h,
                    yard,
                    zoom,
                    depth: side ? bottom + yard - (floorTop ?? offers[0].y - 68) : yard,
                    figure: unit().sprite.scaleX * 64,
                    same: unit().sprite === first,
                    names: team.store.items.map((i) => i.character.name),
                }
            }),
        )
        if ([360, 800, 1280, 640].includes(width)) await shot(`${version}-${width}-${height}`)
    }
    if (!reference) {
        const base = JSON.parse(fs.readFileSync("v2.json"))
        report.sizes.forEach((r, i) => {
            const low = r.h < 360
            for (const k of low ? ["yard"] : ["yard", "depth", "figure"]) assert.ok(Math.abs(r[k] * 2 - base.sizes[i][k]) < 0.001, JSON.stringify(r))
            if (low) assert.ok(r.figure >= 32)
            assert.ok(r.same)
            assert.deepEqual(r.names, base.sizes[i].names)
        })
    }
    await p.setViewportSize({ width: 390, height: 844 })
    await frames()
    await ready()
    const state = () =>
        p.evaluate(() => ({
            ids: team.getChildren().map((c) => c.id),
            gold: s.playerGold,
            offers: team.store.items.map((o) => [o.character.id, o.sold]),
            inventory: [...s.inventory].map((i) => i.id),
        }))
    report.before = await state()
    await drag(
        await p.evaluate(() => {
            const u = team.getChildren()[0]
            return Object.values(s.grid.worldToReact(u.boardX, u.boardY - 8))
        }),
        await p.evaluate(() => zone("store")),
    )
    report.after = await state()
    console.log(report.before, report.after)
    fs.writeFileSync(`${version}.json`, JSON.stringify(report, null, 2))
    if (!reference) {
        assert.ok(report.after.gold > report.before.gold)
        assert.deepEqual(report.before.offers, report.after.offers)
    }
}
