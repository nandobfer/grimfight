const assert = require("node:assert/strict")

module.exports = async function verifyTempest(host, guest) {
    await host.waitForFunction(
        (coop) =>
            window.tempest?.track?.points.length >= 4 &&
            (!coop || Number.isSafeInteger(tempest.track.shotId)) &&
            impacts.some((i) => i.id === tempest.id && i.source === tempest.abilityName && i.aligned),
        Boolean(guest),
        { timeout: 10000 },
    )
    const { moving, points, hits, x, y, angle, shotId } = await host.evaluate(() => ({
        moving: tempest.moving,
        x: tempest.x,
        y: tempest.y,
        angle: tempest.angle,
        points: tempest.track.points,
        shotId: tempest.track.shotId,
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
        assert.ok(Number.isSafeInteger(shotId), "Tornado do NPC sem identificação de rede")
        await guest.waitForFunction(
            ({ shotId, x, y, angle, distance }) =>
                tornadoes.some(
                    (track) =>
                        track.shotId === shotId &&
                        track.points.some((p, i) => {
                            const dx = p.x - x,
                                dy = p.y - y
                            const forward = dx * Math.cos(angle) + dy * Math.sin(angle)
                            const lateral = Math.abs(dx * Math.sin(angle) - dy * Math.cos(angle))
                            return i > 0 && lateral < 2 && forward >= 0 && forward <= distance + 2
                        }),
                ),
            { shotId, x, y, angle, distance: along(points.at(-1)) },
            { timeout: 6000 },
        )
    }
}
