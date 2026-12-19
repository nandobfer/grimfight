import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname
const clip = JSON.parse(readFileSync(`${dir}/../../../public/assets/particles/rig/holy-hit.json`, "utf8")).clips.play
const ticks = (60 * clip.count) / clip.fps
const { durations } = JSON.parse(readFileSync(`${dir}/timing-webgl.json`, "utf8"))
assert.deepEqual(
    durations.map((d) => [...new Set(d.speeds)]),
    [[1], [2], [1, 2]],
)
for (const { speeds, completed, remaining } of durations) {
    assert.equal(completed, 1)
    assert.equal(remaining, 0)
    const elapsed = speeds.reduce((a, b) => a + b, 0)
    assert.ok(elapsed >= ticks && elapsed - ticks < speeds.at(-1))
}
async function animate(mode, labels, count, output, delay, diagnosticIndex) {
    const frames = []
    for (let i = 0; i < count; i++) {
        const frame = await sharp({ create: { width: 768, height: 352, channels: 3, background: "black" } })
            .composite(
                labels.map((label, index) => ({
                    input: `${process.argv[2]}/${label}-${mode}-${i}.png`,
                    left: index * 384,
                    top: 0,
                })),
            )
            .removeAlpha()
            .raw()
            .toBuffer()
        if (i === diagnosticIndex) {
            await sharp(frame, { raw: { width: 768, height: 352, channels: 3 } })
                .png()
                .toFile(`${dir}/${output}.png`)
        } else frames.push(frame)
    }
    await sharp(Buffer.concat(frames), { raw: { width: 768, height: 352 * frames.length, pageHeight: 352, channels: 3 } })
        .webp({ quality: 90, loop: 0, delay })
        .toFile(`${dir}/${output}.webp`)
}

function compareTargeting(mode, previous, current) {
    assert.equal(current.remaining, 0)
    assert.equal(previous.remaining, 0)
    assert.equal(current.theme, previous.theme)
    assert.deepEqual(current.requests.sort(), previous.requests.sort())
    assert.equal(current.shots.length, 3)
    assert.equal(previous.shots.length, current.shots.length)
    for (const [i, shot] of current.shots.entries()) {
        const old = previous.shots[i]
        for (const key of ["id", "preset", "speed", "start", "angle", "target", "end"]) assert.deepEqual(shot[key], old[key])
        assert.equal(shot.target, 5)
        assert.equal(shot.end, "hit")
        assert.deepEqual(old.size, [0.5, 80, 40])
        assert.deepEqual(shot.size, [0.25, 40, 20])
        assert.equal(old.damage.length, 1)
        assert.equal(shot.damage.length, 1)
        const [step, victim, ...damage] = shot.damage[0]
        assert.equal(old.damage[0][1], 6)
        assert.equal(victim, shot.target)
        // Same raw attack roll. Armor and remaining health belong to different victims.
        assert.deepEqual(damage.slice(0, 4), old.damage[0].slice(2, 6))
        assert.ok(damage[4] > 0)
        assert.deepEqual(shot.impacts, [[step, victim, 500, 370]])
        assert.equal(shot.flight.length, step - old.flight[0][0])
        // First step inside the stationary target's left edge (64px body).
        assert.equal(shot.flight.length + 1, Math.ceil(((500 - 32 - shot.start[0]) * 60) / (400 * shot.speed)))
        assert.ok(shot.flight.length > old.flight.length)
        for (const [j, row] of shot.flight.entries()) {
            const [frame, x, y, cx, cy, diameter, lx, ly] = row
            assert.equal(frame, old.flight[0][0] + j)
            assert.deepEqual([cx, cy, diameter], [x, y, 1.4])
            assert.equal(x, +(shot.start[0] + (400 * shot.speed * (j + 1)) / 60).toFixed(5))
            assert.equal(y, shot.start[1])
            const lit = mode === "webgl" && shot.preset !== "low"
            assert.deepEqual([lx, ly], lit ? [x, y] : [null, null])
            if (old.flight[j]) {
                assert.deepEqual(row.slice(0, 3), old.flight[j].slice(0, 3))
                assert.deepEqual(row.slice(5), old.flight[j].slice(5))
            }
        }
    }
}

function compareMixedV4(before, current) {
    // Measured Arcade substeps to first contact in the v4 fixture, clockwise from east.
    // East/north hit enemies, other rays hit walls. At 2x two substeps share a frame.
    const contactTicks = [17, 34, 24, 34, 32, 45, 20, 45]
    const flights = before.events
        .filter((e) => e[2] === "holybolt")
        .map(([start, , , x, y, , angle]) => {
            const direction = (Math.round((angle * 4) / Math.PI) + 8) % 8
            const speed = start === 108 ? 2 : 1
            const stride = (400 / 60) * speed
            const end = start + Math.ceil(contactTicks[direction] / speed) - 1
            const victim = direction === 0 ? 6 : direction === 6 ? 5 : "surface"
            return { start, end, x, y, angle, stride, victim }
        })
    const path = []
    for (let step = 0; step < 184; step += 6) {
        for (const f of flights) {
            if (step < f.start || step >= f.end) continue
            const distance = (step - f.start + 1) * f.stride
            const x = +(f.x + distance * Math.cos(f.angle)).toFixed(5)
            const y = +(f.y + distance * Math.sin(f.angle)).toFixed(5)
            path.push([step, x, y, x, y, 1.4, 0])
        }
    }
    assert.equal(current.path.length, path.length)
    path.forEach((row, i) => assert.deepEqual(current.path[i], row))
    const contacts = flights.sort((a, b) => a.end - b.end)
    assert.deepEqual(
        current.contacts.filter((c) => c[3] === "surface").map((c) => c[0]),
        contacts.filter((f) => f.victim === "surface").map((f) => f.end),
    )
    const strikes = contacts.filter((f) => f.victim !== "surface")
    // The east shot now arrives before the north shot. Keep the original roll sequence
    // and derive mitigation from the legacy hit on the same victim, then track its HP.
    const health = new Map([
        [5, 5000],
        [6, 5000],
    ])
    const expected = before.events.map((event) => {
        if (event[2] !== "hit") return event
        let [step, victim, , attacker, type, raw, damage, , shield, locked] = event
        if (attacker === "melo") {
            const strike = strikes.shift()
            step = strike.end
            victim = strike.victim
            const reference = before.events.find((e) => e[2] === "hit" && e[3] === attacker && e[1] === victim)
            damage = raw * (reference[6] / reference[5])
        }
        health.set(victim, health.get(victim) - damage)
        return [step, victim, "hit", attacker, type, raw, damage, health.get(victim), shield, locked]
    })
    assert.equal(strikes.length, 0)
    assert.equal(current.events.length, expected.length)
    expected.forEach((row, i) => assert.deepEqual(current.events[i], row))
    assert.ok(current.samples.slice(1).every((s) => s.capacity === 0 && s.used === 0))
}

function checkMixed(mode, before, after) {
    assert.equal(after.theme, before.theme)
    assert.ok(after.path.length >= 8)
    assert.ok(after.events.some((e) => e[2] === "hit" && e[3] === "melo" && e[6] > 0))
    for (const source of ["Healing Prayer", "Trait: Holy", "Avenging Shield"])
        assert.ok(after.events.some((e) => e[2] === "heal" && e[4] === source && e[6] > 0))
    assert.deepEqual(
        after.events.filter((e) => e[0] === 0 && e[2] === "heal").map((e) => e[1]),
        ["dranho", "iago", "lalatina"],
    )
    assert.ok(after.samples.every((x) => x.peak > 0 && ((mode === "webgl" && x.preset === "normal") || x.lights === 0)))
    assert.equal(after.remaining, 0)
    assert.equal(before.remaining, 0)
    const peaks = (run) => run.samples.map(({ preset, speed, peak }) => [preset, speed, peak])
    assert.deepEqual(peaks(after), peaks(before))
    assert.deepEqual(
        after.impacts.map((h) => [h.step, h.x, h.y]),
        after.contacts.map((row) => row.slice(0, 3)),
    )
    assert.deepEqual(
        after.contacts.filter((c) => c[3] !== "surface").map((c) => [c[0], c[3]]),
        after.events.filter((e) => e[2] === "hit" && e[4] === "holy").map((e) => e.slice(0, 2)),
    )
    assert.ok(after.contacts.some((c) => c[3] === "surface"))
    assert.ok(after.samples.every((s) => s.hitPeak > 0))
    assert.equal(
        after.impacts.some((h) => h.lit),
        mode === "webgl",
    )
    for (const { step, frame, end, lit } of after.impacts) {
        assert.equal(frame, "holy-hit-0")
        if (mode === "canvas" || step >= 108) assert.equal(lit, false)
        let expected = step,
            elapsed = 0
        while (elapsed < ticks && expected < 184) {
            expected++
            elapsed += expected >= 108 && expected < 136 ? 2 : 1
        }
        assert.equal(end, expected)
    }
    assert.equal(after.remainingLights, 0)
    for (const { lights, used, capacity } of after.samples) {
        assert.ok(lights <= used && used <= capacity)
    }
    if (mode === "webgl") assert.ok(after.samples[0].lights > 0)
    assert.equal(after.illumination.length > 0, mode === "webgl")
    for (const [step, x, y, lx, ly] of after.illumination) {
        assert.ok(step < 108)
        assert.deepEqual([lx, ly], [x, y])
        assert.ok(after.path.some(([frame, sx, sy]) => frame === step && sx === +x.toFixed(5) && sy === +y.toFixed(5)))
    }
    assert.deepEqual(
        after.requests.sort(),
        ["holy-heal", "holy-hit", "holybolt"].flatMap((id) => ["json", "png"].map((ext) => `/assets/particles/rig/${id}.${ext}`)),
    )
}

for (const mode of ["canvas", "webgl"]) {
    const read = (label) => JSON.parse(readFileSync(`${dir}/${label}-${mode}.json`, "utf8"))
    const before = read("before"),
        historical = read("after"),
        current = read("mixed-v4")
    assert.deepEqual(historical.events, before.events)
    assert.deepEqual(historical.path, before.path)
    checkMixed(mode, before, historical)
    compareMixedV4(before, current)
    checkMixed(mode, before, current)
    compareTargeting(mode, read("target-v3"), read("target-v4"))
    if (!process.argv[2]) continue
    if (process.argv[3] === "targeting") {
        await animate(mode, ["target-v3", "target-v4"], 69, `holybolt-targeting-${mode}`, 33, 8)
    } else if (process.argv[3] === "mixed-v4") {
        await animate(mode, ["before", "mixed-v4"], 92, `mixed-v4-${mode}`, 33)
    } else {
        await animate(mode, ["before", "after"], 92, mode, 33)
        await animate(mode, ["v2", "after"], 92, `holy-hit-${mode}`, 33)
    }
}

for (const speed of [1, 2]) {
    const { illumination: flight } = JSON.parse(readFileSync(`${dir}/focus${speed}-webgl.json`, "utf8"))
    assert.equal(flight.length, 42 / speed)
    // The first captured frame must already include the first Arcade displacement.
    assert.ok(flight[0][1] > 242)
    assert.ok(new Set(flight.map((row) => row[5])).size > 1)
    assert.ok(new Set(flight.map((row) => row[6])).size > 1)
    for (const [, x, y, lx, ly, radius, intensity] of flight) {
        assert.deepEqual([lx, ly], [x, y])
        assert.ok(radius > 0 && intensity > 0)
    }
    if (process.argv[2] && !process.argv[3])
        await animate("webgl", [`unlit${speed}`, `focus${speed}`], flight.length, `lighting-${speed}x`, 33)
}
