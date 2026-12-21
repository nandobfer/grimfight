const { fillSeed } = require("./lobbyBrowser.cjs")
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium, firefox } = require("playwright-core")
const url = process.env.PREVIEW_URL || "http://127.0.0.1:18180"
const dir = process.env.ADVENTURE_SHOTS
const reverse = !!process.env.REVERSE
const click = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
const wait = (p, fn) => p.waitForFunction(fn, null, { timeout: 90000 })
test("independent party, authoritative movement, recovery, death and restart", { skip: !process.env.COOP }, async (t) => {
    const clients = [],
        relay = [],
        errors = []
    t.after(async () => {
        for (const [i, { p, b }] of clients.entries()) {
            await p.close()
            if (dir) await p.video().saveAs(`${dir}/party-${i}.webm`)
            await b.close()
        }
        assert.deepEqual(errors, [])
    })
    async function open(hash = "") {
        const engine = !process.env.CHROMIUM_GUEST && (clients.length === 1) !== reverse ? firefox : chromium
        const b = await engine.launch({ executablePath: engine === chromium ? process.env.CHROME_PATH : process.env.FIREFOX_PATH, args: engine === chromium ? ["--disable-webgl"] : [], firefoxUserPrefs: { "webgl.disabled": true } })
        const viewport = clients.length === 1 ? { width: 1280, height: 800 } : { width: 1366, height: 768 }
        const p = await b.newPage({ viewport, recordVideo: dir ? { dir, size: viewport } : undefined })
        clients.push({ b, p })
        p.setDefaultNavigationTimeout(90000)
        t.diagnostic(`${engine.name()} ${b.version()}`)
        p.on("pageerror", (e) => {
            if (!errors.length) console.error(e.stack)
            errors.push(e.message)
        })
        await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
        if (process.env.LOCAL_SIGNAL) await require('./partySignal.cjs')(p,relay)
        await p.goto(url + "/" + hash, { waitUntil: "domcontentloaded" })
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (scene) => {
                window.s = scene
                window.h = s.hero
                s.graphicsQuality.setPreset("low")
            })
        })
        return p
    }
    const a = await open()
    await click(a, "Jogar")
    await click(a, "Aventura")
    await fillSeed(a, "42")
    await click(a, /Convidar amigos/i)
    const hash = "#aventura=" + (await a.getByTestId("room").innerText())
    const b = await open(hash)
    await wait(b, () => document.body.innerText.includes("J2"))
    assert.ok(await b.getByRole("button", { name: /maximus/i }).isDisabled())
    await click(b, /Laherce/i)
    await click(b, /Estou pronto/i)
    const players = [a, b]
    if (!reverse) {
        const c = await open(hash)
        await wait(c, () => document.body.innerText.includes("J3"))
        await click(c, /Megumin/i)
        await click(c, /Estou pronto/i)
        players.push(c)
        const fourth = await open(hash)
        await wait(fourth, () => document.body.innerText.includes('J4'))
        await click(fourth, /Vania/i)
        await click(fourth, /Estou pronto/i)
        players.push(fourth)
        const fifth = await open(hash)
        await fifth.getByText('Grupo cheio: os 4 lugares estão ocupados.').waitFor()
    }
    await click(a, /Iniciar aventura/i)
    await Promise.all(players.map((p) => wait(p, () => window.s && !s.loading && s.combatClock.nowMs > 0)))
    t.diagnostic("loaded")
    for (const p of players) assert.equal(await p.evaluate(() => s.party.length), players.length)
    const x = await b.evaluate(() => h.x)
    await b.keyboard.down("d")
    await a.waitForFunction((x) => s.party[1].unit.x > x + 25, x)
    await b.keyboard.up("d")
    await b.waitForFunction((x) => h.x > x + 25, x)
    t.diagnostic("movement")
    if (process.env.PROFILE) {
        const profile = await a.evaluate(async () => {
            const links = [...s.session.net.links.values()]
            async function counters() {
                const counters = await Promise.all(
                    links.map(async ({ pc }) => {
                        const stats = [...(await pc.getStats()).values()]
                        const pair = stats.find((x) => x.type === "candidate-pair" && x.nominated && x.state === "succeeded")
                        return pair.bytesSent
                    }),
                )
                return counters.reduce((x, y) => x + y, 0)
            }
            const bytes = await counters(),
                times = []
            const start = performance.now()
            let begin = start
            const before = () => {
                begin = performance.now()
            }
            const after = () => {
                times.push(performance.now() - begin)
            }
            s.game.events.on("prestep", before)
            s.game.events.on("poststep", after)
            try {
                const away = s.layout.room("recrutamento"),
                    other = s.layout.room("loja")
                s.party[1].unit.teleportTo(away.x * 64 + 32, away.y * 64 + 32)
                s.party[2].unit.teleportTo(other.x * 64 + 32, other.y * 64 + 32)
                h.scene.game.canvas.dispatchEvent(new PointerEvent("pointermove", { clientX: 700, clientY: 390 }))
                for (const code of ["KeyA", "KeyD", "KeyW", "KeyS"]) {
                    window.dispatchEvent(new KeyboardEvent("keydown", { code }))
                    await new Promise((resolve) => setTimeout(resolve, 1250))
                    window.dispatchEvent(new KeyboardEvent("keyup", { code }))
                }
            } finally {
                s.game.events.off("prestep", before)
                s.game.events.off("poststep", after)
            }
            const seconds = (performance.now() - start) / 1000
            times.sort((x, y) => x - y)
            return {
                frames: times.length,
                seconds,
                fps: times.length / seconds,
                stepMs: times.reduce((x, y) => x + y, 0) / times.length,
                p95: times[Math.floor(times.length * 0.95)],
                bytesPerSecond: ((await counters()) - bytes) / seconds,
            }
        })
        assert.ok(profile.frames > 0 && profile.bytesPerSecond > 0)
        t.diagnostic(JSON.stringify(profile))
    }
    if (process.env.SCENARIOS) {
        const mark = (name) => t.diagnostic(`${name} ${new Date().toISOString()}`)
        mark("separation")
        await a.evaluate(() => {
            window.startPoint = { x: h.x, y: h.y }
            window.remote = s.party[1].unit
            const room = s.layout.room("recrutamento")
            remote.teleportTo(room.x * 64 + 32, room.y * 64 + 32)
        })
        await wait(b, () => Math.hypot(h.x - s.party[0].unit.x, h.y - s.party[0].unit.y) > 500)
        await b.keyboard.down("s")
        await b.waitForTimeout(1500)
        await b.keyboard.up("s")
        await a.evaluate(() => remote.teleportTo(h.x - 64, h.y))
        await b.waitForTimeout(1200)
        mark("door")
        const door = await a.evaluate(() => {
            for (const [i, d] of s.geometry.doors.entries()) {
                const r = d.bounds,
                    x = r.x + r.width / 2,
                    y = r.y + r.height / 2
                for (const sign of [-1, 1]) {
                    const left = r.width === 64,
                        px = x + (left ? sign * 64 : 0),
                        py = y + (!left ? sign * 64 : 0)
                    if (![-28, 28].every((t) => s.layout.free(Math.floor((px + (left ? 0 : t)) / 64), Math.floor((py + (left ? t : 0)) / 64))))
                        continue
                    h.teleportTo(px - (left ? 0 : 26), py - (left ? 26 : 0))
                    remote.teleportTo(px + (left ? 0 : 26), py + (left ? 26 : 0))
                    return i
                }
            }
        })
        await b.waitForTimeout(1500)
        await Promise.all([a, b].map((p) => p.keyboard.press("e")))
        for (const p of [a, b]) await p.waitForFunction((i) => s.geometry.doors[i].open, door)
        mark("combat")
        await a.evaluate(require("./positionFoes.cjs"))
        const target = await a.evaluate(() => {
            window.hits = new Set()
            const victim = foes[0]
            for (const attacker of [h, remote]) {
                attacker.on("dealt-damage", (u, damage) => {
                    if (u === victim && damage > 0) hits.add(attacker)
                })
                attacker.on("kill", (u) => {
                    if (u === victim) hits.add(attacker)
                })
            }
            return { index: s.replication.actors.indexOf(victim), hp: victim.health, name: victim.name }
        })
        await b.evaluate(({ index, name }) => {
            window.victim = s.replication.actors[index]
            if (victim.name !== name) throw Error("Different target")
            const combat = s.replication.combat,
                receive = combat.receive.bind(combat)
            combat.receive = (e) => {
                receive(e)
                if (e.index !== index || e.action !== "impact" || e.value <= 0) return
                if (
                    victim.visible &&
                    s.children.list.some(
                        (o) =>
                            o.visible && o.front?.text === String(Math.round(e.value)) && Math.abs(o.x - victim.x) <= 2 && o.y === victim.y - 54,
                    )
                )
                    window.feedback = true
            }
        }, target)
        await a.evaluate(() => {
            h.teleportTo(startPoint.x, startPoint.y)
            remote.teleportTo(h.x - 64, h.y)
            foes[0].teleportTo(h.x + 60, h.y)
        })
        await b.waitForTimeout(600)
        await Promise.all([a, b].map((p) => p.mouse.move(860, 390)))
        await Promise.all(
            [a, b].map((p) =>
                p.waitForFunction(
                    ({ hp, index }) => {
                        const u = s.replication.actors[index]
                        return u.active && u.health > 0 && u.health < hp
                    },
                    target,
                    { timeout: 10000 },
                ),
            ),
        )
        await a.waitForFunction(() => !foes[0].active, null, { timeout: 20000 })
        assert.equal(await a.evaluate(() => hits.size), 2)
        const hp = await a.evaluate(() => foes[0].health)
        await b.waitForFunction((hp) => window.feedback && !victim.active && victim.health === hp, hp, { timeout: 5000 })
        mark("menu")
    }
    await b.keyboard.press("Escape")
    const {zone}=require('./inventoryCanvas.cjs')
    await zone(b,'Continuar').click()
    const absent = process.env.SCENARIOS && players[2]
    if (absent) {
        await absent.evaluate(() => {
            const net = s.session.net
            window.retry = net.knock.bind(net)
            net.knock = () => {}
            net.links.get("host").channels.get("state").close()
        })
        await wait(a, () => !s.session.lobby.members[2].online)
    }
    const start = Date.now()
    await b.evaluate(() => {
        window.unknown = s.sight.explored.findIndex((x) => !x)
        s.sight.explored[unknown] = 1
        const link = s.session.net.links.get("host")
        link.channels.get("state").close()
    })
    await wait(b, () => s.session.deadline > 0)
    if (process.env.PROFILE) {
        await a.evaluate(() => {
            const u = s.party[1].unit
            u.health = 0
            u.die()
        })
    }
    await b
        .waitForFunction(() => !s.session.deadline && s.replication.ready && !s.sight.explored[unknown], null, { timeout: 15000 })
        .catch(async (error) => {
            for (const p of [a, b])
                t.diagnostic(
                    JSON.stringify(
                        await p.evaluate(() => ({
                            online: s.session.lobby.members.map((m) => m.online),
                            loaded: s.session.loaded.size,
                            ready: s.replication.ready,
                            waiting: !!s.session.deadline,
                            cell: window.unknown,
                            explored: s.sight.explored[window.unknown],
                            tick: s.replication.frames.latest,
                        })),
                    ),
                )
            throw error
        })
    if (absent) {
        const x = await a.evaluate(() => remote.x)
        await b.keyboard.down("a")
        await a.waitForFunction((x) => remote.x < x - 12 && !s.session.lobby.members[2].online, x, { timeout: 5000 })
        await b.keyboard.up("a")
        await absent.evaluate(() => {
            s.session.net.knock = retry
            retry()
        })
        await wait(absent, () => s.replication.ready && !s.session.deadline)
    }
    if (process.env.PROFILE) await wait(b, () => !h.active && s.focus !== h)
    t.diagnostic(`reconnected ${Date.now() - start}ms`)
    await a.evaluate(() => {
        h.health = 0
        h.die()
    })
    await wait(b, () => !s.party[0].unit.active)
    await wait(a, () => s.focus !== h)
    t.diagnostic(JSON.stringify(await a.evaluate(() => ({ fps: s.game.loop.actualFps, revision: s.replication.tick }))))
    if (process.env.SCENARIOS) {
        await a.evaluate(() => {
            Object.defineProperty(document, "hidden", { configurable: true, value: true })
            document.dispatchEvent(new Event("visibilitychange"))
            delete document.hidden
        })
        await wait(b, () => s.session.suspended)
        await b.evaluate(() => {
            const receive = s.session.onPacket
            let resume
            s.session.onPacket = (id, msg, fast) => {
                if (msg.kind === "frame" && !fast && !msg.data.halt) {
                    resume = msg
                    return
                }
                receive(id, msg, fast)
                if (resume && fast && msg.kind === "frame" && msg.data.seq > resume.data.seq) {
                    s.session.onPacket = receive
                    receive(id, resume, false)
                    window.overtaken = s.replication.frames.latest === msg.data.seq
                }
            }
        })
        await zone(a,'Continuar').click()
        await b.waitForFunction(() => window.overtaken && !s.session.suspended && !s.scene.isPaused(), null, { timeout: 5000 })
        await b.waitForTimeout(1200)
    }
    await a.evaluate(() => {
        for (const p of s.party)
            if (p.unit.active) {
                p.unit.health = 0
                p.unit.die()
            }
    })
    await wait(b, () => s.encounter.phase === "defeat")
    await zone(a,'Nova partida').click()
    await wait(b, () => s.attempt === 2 && h.active && !s.loading)
    await a.keyboard.press("Escape")
    await zone(a,'Voltar ao menu').click()
    await zone(a,'Confirmar').click()
    await b.getByText(/O anfitrião encerrou/).waitFor({ timeout: 40000 })
})
