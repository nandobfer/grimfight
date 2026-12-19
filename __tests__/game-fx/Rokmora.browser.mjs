// Runs inside Chromium via docs/evidence/gri-144/combat-check.mjs (checks canvas).
import { EventBus } from "../../src/game/tools/EventBus.ts"

function check(ok, message) {
    if (!ok) throw Error(message)
}

export function checkCombat({ scene, rock, target, other, tick }) {
    const find = (key) => scene.children.list.find((o) => o.active && o.texture?.key === `fx-${key}`)
    const until = (predicate, limit) => {
        for (let i = 0; i < limit && !predicate(); i++) tick()
        check(predicate(), `Timeout: ${predicate}`)
    }
    check(scene.state === "fighting", "inactive battle")
    rock.landAttack()
    rock.target = other
    until(() => find("rokmora-star-flight"), 30)
    const flight = find("rokmora-star-flight")
    const zone = scene.perRoundFx.getChildren().find((o) => o.type === "Zone" && o.body?.isCircle)
    other.body.reset((zone.x + target.x) / 2, (zone.y + target.y) / 2)
    const initial = [target.health, other.health]
    const hits = []
    const onHit = rock.onHit.bind(rock)
    rock.onHit = (unit, ...args) => {
        hits.push(unit)
        return onHit(unit, ...args)
    }
    until(() => zone.active && scene.physics.overlap(zone, other), 30)
    check(target.health === initial[0] && other.health === initial[1] && !find("holyhit"), "premature impact")
    until(() => !zone.active, 40)
    const contact = find("holyhit")
    check(contact && contact.x === target.x && contact.y === target.y, "HolyHit missing at target")
    check(!flight.active && !find("rokmora-star-flight"), "flight survived impact")
    const damage = initial[0] - target.health
    tick()
    check(damage > 0 && initial[0] - target.health === damage && other.health === initial[1], "wrong health delta")
    check(hits.length === 1 && hits[0] === target, "wrong onHit")

    const sources = [[rock, "died"], [rock, "destroy"], [scene.events, "shutdown"], [EventBus, "gamestate"]]
    const listeners = () => sources.map(([source, name]) => source.listeners(name))
    let before, prior
    until(() => {
        if (find("rokmora-chalice-wave")) return true
        before = listeners()
        prior = scene.tweens.getTweens()
        return false
    }, 480)
    const wave = find("rokmora-chalice-wave")
    const added = listeners().map((list, i) => list.filter((fn) => !before[i].includes(fn)))
    check(added.every((list) => list.length > 0), "missing wave subscriptions")
    const counters = scene.tweens.getTweens().filter((t) => !prior.includes(t) && t.data?.[0]?.key === "value")
    check(counters.length === 1, `wave counters: ${counters.length}`)
    const [counter] = counters
    const { animations, meta } = wave.texture.customData
    const rim = meta.logical.w * meta.resolution * 50 / 120
    const samples = []
    function sample(ms) {
        const progress = ms / counter.duration
        const radius = 10 + 155 * Math.sin(progress * Math.PI / 2)
        const frame = animations.play[Math.floor(progress * animations.play.length)]
        samples.push([ms, wave.frame.name, wave.scaleX * rim])
        check(wave.frame.name === frame && Math.abs(wave.scaleX * rim - radius) < 0.01,
            `expected ${frame} at radius ${radius}, got ${JSON.stringify(samples)}`)
    }
    until(() => counter.progress > 0, 5)
    // Phaser starts a counter on its first update; use the first moving frame as the epoch.
    const start = counter.elapsed
    sample(start)
    for (let i = 0; i < 5; i++) tick()
    sample(start + 100)
    scene.game.pause()
    for (let i = 0; i < 45; i++) tick()
    sample(start + 100)
    scene.game.resume()
    scene.setManualGameSpeed(2)
    for (let i = 0; i < 5; i++) tick()
    sample(start + 300)
    scene.setManualGameSpeed(1)
    for (let i = 0; i < 3; i++) tick()
    sample(start + 360)
    check(wave.active && counter.isPlaying() && scene.state === "fighting", "wave ended early")
    const elapsed = counter.elapsed
    scene.finishRound()
    check(scene.state === "idle" && !wave.active && !wave.scene, "wave survived idle")
    for (let i = 0; i < 40; i++) tick()
    check(!scene.tweens.getTweens().includes(counter) && counter.elapsed === elapsed, "wave kept updating")
    check(!find("rokmora-chalice-wave"), "wave restarted")
    listeners().forEach((list, i) => check(!list.some((fn) => added[i].includes(fn)), `listener leaked: ${sources[i][1]}`))
    return { damage, bystanderDamage: initial[1] - other.health, hits: hits.length, samples, cleanup: true }
}
