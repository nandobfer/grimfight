const assert = require("node:assert/strict")

module.exports = async function verifyTempest(host, guest) {
    await host.waitForFunction(
        () =>
            window.tempest &&
            tornadoes[0]?.points.length >= 4 &&
            impacts.some((i) => i.id === tempest.id && i.source === tempest.abilityName && i.aligned),
        null,
        { timeout: 10000 },
    )
    const { moving, points, hits, x, y, angle } = await host.evaluate(() => ({
        moving: tempest.moving,
        x: tempest.x,
        y: tempest.y,
        angle: tempest.angle,
        points: tornadoes[0].points,
        hits: impacts.filter((i) => i.id === tempest.id && i.source === tempest.abilityName && i.aligned),
    }))
    if (!guest) assert.ok(moving, "Iago precisa estar em movimento ao lançar Steel Tempest")
    assert.equal(hits.length, 1)
    assert.ok(hits[0].after < hits[0].before)
    const along = (p) => (p.x - x) * Math.cos(angle) + (p.y - y) * Math.sin(angle)
    const offset = (p) => Math.abs((p.x - x) * Math.sin(angle) - (p.y - y) * Math.cos(angle))
    assert.ok(Math.hypot(points[0].x - x, points[0].y - y) < 1)
    assert.ok(points.every((p, i) => offset(p) < 1 && (!i || along(p) >= along(points[i - 1]))))
    assert.ok(along(points.at(-1)) > 0 && along(hits[0]) > 0)
    if (guest) {
        await guest.waitForFunction(() => tornadoes[0]?.points.length > 1, null, { timeout: 6000 })
        const visible = await guest.evaluate(() => tornadoes[0].points.slice(1))
        assert.ok(
            visible.some((p) => offset(p) < 2 && along(p) >= 0 && along(p) <= along(points.at(-1)) + 2),
            "Tornado ausente na trajetória do convidado",
        )
    }
}
