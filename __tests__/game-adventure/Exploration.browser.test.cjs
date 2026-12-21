const { fillSeed } = require("./lobbyBrowser.cjs")
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const dir = process.env.ADVENTURE_SHOTS
const perf = process.env.PERF
const viewport = { width: 1366, height: 768 }
for (const [name, size, hero] of perf
    ? [["perf", "Grande", "Laherce"]]
    : [
          ["exploracao", "Média", "Laherce"],
          ["grande", "Grande", "Megamin"],
          ["patrulha", "Pequena", "Maximus"],
      ])
    test(name, async (t) => {
        const browser = await chromium.launch({ args: [process.env.WEBGL ? "--enable-unsafe-swiftshader" : "--disable-webgl"] })
        const p = await browser.newPage({ viewport, recordVideo: dir ? { dir, size: viewport } : undefined })
        const errors = []
        p.on("pageerror", (e) => {
            errors.push(e.message)
            console.error(e.stack)
        })
        t.after(async () => {
            await p.close()
            if (dir) await p.video().saveAs(`${dir}/${name}.webm`)
            await browser.close()
            assert.deepEqual(errors, [])
        })
        await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
        await p.goto(process.env.PREVIEW_URL || "http://localhost:6198", { waitUntil: "domcontentloaded" })
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (scene) => {
                window.s = scene
                window.h = s.hero
            })
        })
        const click = (name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
        await click("Jogar")
        await click("Aventura")
        await click(new RegExp(hero, "i"))
        await click(size)
        await fillSeed(p, "42")
        await click(/Iniciar aventura/i)
        await p.waitForFunction(() => window.h?.active)
        const route = await p.evaluate((name) => {
            const m = s.layout,
                start = m.room("entrada").id
            const paths = new Map([[start, []]])
            for (const [id, path] of paths)
                for (const l of m.links) {
                    const to = id === l.a ? l.b : id === l.b ? l.a : null
                    if (to === null || paths.has(to)) continue
                    const [a, b, end] = (id === l.a ? l.path : [...l.path].reverse())
                        .slice(1)
                        .map((p) => ({ x: 64 * p.x + 32, y: 64 * p.y + 32 }))
                    const d = l.door
                    if (d) {
                        if (a.x === b.x) a.x = b.x = d.x + d.width / 2
                        else a.y = b.y = d.y + d.height / 2
                    }
                    paths.set(to, [...path, { a, b, end }])
                }
            window.stats = { times: [], peak: 0, nav: 0, searches: 0, vision: 0, events: new Set() }
            for (const [obj, key, label] of [
                [s.nav, "route", "nav"],
                [s.sight, "update", "vision"],
            ])
                if (obj) {
                    const fn = obj[key]
                    obj[key] = function (...args) {
                        if (label === 'nav') stats.searches++
                        const start = performance.now()
                        const result = fn.apply(this, args)
                        stats[label] += performance.now() - start
                        return result
                    }
                }
            window.trails = new Map()
            s.events.on("postupdate", () => {
                stats.times.push(performance.now())
                stats.peak = Math.max(stats.peak, s.rig.chunks.size)
                for (const u of s.enemyTeam.getChildren()) if (u.control?.behavior) stats.events.add(u.control.behavior.state)
                if (name !== "exploracao") return
                for (const u of s.enemyTeam.getChildren()) {
                    if (!u.active || !u.control?.behavior) continue
                    const { behavior: { state }, spawn: { origin } } = u.control
                    if (!trails.has(u.id)) trails.set(u.id, [])
                    const trail = trails.get(u.id)
                    if (trail.at(-1)?.state === state) continue
                    trail.push({ state, hp: u.health, distance: Math.hypot(u.x - origin.x, u.y - origin.y) })
                }
            })
            return paths.get(name === "patrulha" ? Number(s.groups[0].agents[0].spawn.id.split(":")[0]) : m.room("chefe").id)
        }, name)
        const move = async (target) => {
            for (const axis of ["x", "y"]) {
                const diff = target[axis] - (await p.evaluate((k) => h[k], axis))
                if (Math.abs(diff) < 14) continue
                const key = axis === "x" ? (diff > 0 ? "d" : "a") : diff > 0 ? "s" : "w"
                await p.mouse.move(683 + (axis === "x" ? 280 * Math.sign(diff) : 0), 384 + (axis === "y" ? 270 * Math.sign(diff) : 0))
                if (!perf) {
                    // Issue keyup on the rendered frame that reaches the destination.
                    // A round trip through the test process otherwise overshoots tight doors on software renderers.
                    await p.evaluate(
                        ([axis, goal, key, sign]) =>
                            new Promise((resolve, reject) => {
                                const code = "Key" + key.toUpperCase(),
                                    start = performance.now()
                                const emit = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }))
                                const step = () => {
                                    if (s.geometry.interaction.near) {
                                        emit("keydown", "KeyE")
                                        emit("keyup", "KeyE")
                                    }
                                    if ((goal - h[axis]) * sign > 6 && h.active && performance.now() - start < 30000) return
                                    emit("keyup", code)
                                    s.events.off("postupdate", step)
                                    if ((goal - h[axis]) * sign > 6) reject(Error(`Destino ${axis}=${goal}, posição ${h.x},${h.y}`))
                                    else resolve()
                                }
                                emit("keydown", code)
                                s.events.on("postupdate", step)
                            }),
                        [axis, target[axis], key, Math.sign(diff)],
                    )
                    continue
                }
                await p.keyboard.down(key)
                try {
                    await p.waitForFunction(
                        ([k, v, sign]) => !h.active || (v - h[k]) * sign < 9,
                        [axis, target[axis], Math.sign(diff)],
                        { timeout: 18000 },
                    )
                } finally {
                    await p.keyboard.up(key)
                }
            }
        }
        const interact = setInterval(() => p.keyboard.press("e").catch(() => {}), 240)
        t.after(() => clearInterval(interact))
        const steps = route.slice(0, perf ? 2 : name === "grande" ? 3 : 2)
        if (!perf && name !== "exploracao") {
            const aim = setInterval(async () => {
                try {
                    const point = await p.evaluate(() => {
                        const enemy = s.enemyTeam.getChildren().find((u) => u.visible && u.active)
                        if (enemy) return [(enemy.x - s.view.x) * s.camera.zoom, (enemy.y - s.view.y) * s.camera.zoom]
                    })
                    if (point) await p.mouse.move(...point)
                } catch {}
            }, 160)
            t.after(() => clearInterval(aim))
        }
        for (const { a, b, end } of steps) {
            await move(a)
            await move(b)
            await move(end)
            if (dir) await p.screenshot({ path: `${dir}/${name}-${end.x}-${end.y}.jpg` })
        }
        if (name === "patrulha") await p.waitForTimeout(4500)
        if (name === "exploracao") {
            await p.mouse.move(683, 384)
            for (const { a, b } of steps.reverse()) {
                await move(b)
                await move(a)
            }
            const returned = await p.waitForFunction(() => [...trails].find(([, path]) => path.some((step, i) => {
                const search = path[i - 2], back = path[i - 1]
                // The sprite is sampled after physics, one step after the controller tests arrival.
                return step.state === "patrol" && back?.state === "return" && search?.state === "search" &&
                    path.slice(0, i - 2).some(p => p.state === "pursuit") && step.distance < 16 &&
                    step.distance < back.distance && step.hp <= back.hp && back.hp <= search.hp
            })))
            t.diagnostic(JSON.stringify(await returned.jsonValue()))
        }
        clearInterval(interact)
        const result = await p.evaluate(() => {
            const { times, peak, nav, vision, events } = stats,
                seconds = (times.at(-1) - times[0]) / 1000
            const ms = times
                .slice(1)
                .map((x, i) => x - times[i])
                .sort((a, b) => a - b)
            return {
                seconds,
                fps: ms.length / seconds,
                p95: ms[Math.floor(ms.length * 0.95)],
                p99: ms[Math.floor(ms.length * 0.99)],
                peak,
                nav,
                vision,
                searches: stats.searches,
                events: [...events],
                hp: h.health,
                open: s.geometry.doors.filter((d) => d.open).length,
                counts: s.groups?.reduce((a, g) => ((a[g.band] += g.agents.length), a), { near: 0, middle: 0, far: 0 }),
                textures: s.textures.getTextureKeys().length,
                lights: s.lights.lights.length,
                objects: s.children.list.length,
                listeners: s.events.listenerCount("postupdate"),
            }
        })
        t.diagnostic(JSON.stringify(result))
        assert.ok(result.peak <= 16 && result.open > 0 && result.hp > 0)
        if (!perf) assert.ok(result.events.includes("pursuit") || result.events.includes("combat"))
    })
