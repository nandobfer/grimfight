const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait } = require("./economyBrowser.cjs")
process.env.EXPEDITION_PREVIEW = "1"

test("derrota em outra aba durante o preload impede a criação do andar salvo", { timeout: 120000 }, async t => {
    const [playing] = await party(t, "preload")
    await playing.evaluate(() => s.expedition.descend(2))
    await wait(playing, () => s.floor === 2 && s.combatClock.nowMs > 0)
    const resume = await playing.context().newPage()
    const errors = []
    resume.on("pageerror", e => errors.push(e.message))
    resume.setDefaultTimeout(60000)
    await resume.goto(playing.url(), { waitUntil: "domcontentloaded" })
    await click(resume, "Jogar")
    await click(resume, "Aventura")
    await resume.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        window.ready = false
        EventBus.once("game-ready", () => window.ready = true)
    })
    const blocked = Promise.withResolvers()
    await resume.route("**/skeleton_king-rig.json*", route => blocked.resolve(route), { times: 1 })
    await click(resume, /Continuar sozinho/i)
    const route = await blocked.promise
    await click(playing, /Queda/i)
    await playing.waitForFunction(() => s.adventureHud.panel.texts.some(t => t.visible && t.text.includes('Expedição encerrada')))
    await route.continue()
    await resume.getByRole("alert").filter({ hasText: /checkpoint mudou/i }).waitFor()
    await resume.getByText(/Escolha seu herói/i).waitFor()
    assert.equal(await resume.getByRole("button", { name: /Continuar sozinho/i }).count(), 0)
    assert.equal(await resume.evaluate(() => window.ready), false)
    assert.deepEqual(errors, [])
})

test("J2 reconecta após saída de J3 e volta a controlar Laherce no andar confirmado", async t => {
    const [host, second, third] = await party(t, "reconnect", 3)
    const id = await second.evaluate(() => {
        const net = s.session.net
        window.retry = net.knock.bind(net)
        net.knock = () => {}
        return s.session.id
    })
    await host.evaluate(id => {
        const net = s.session.net
        const send = net.send.bind(net)
        net.send = (kind, ...args) => {
            if (kind === "start") {
                net.send = send
                net.links.get(id).channels.get("state").close()
                return send(kind, args[0], args[1], false, s.session.lobby.members[2].id)
            }
            send(kind, ...args)
        }
        s.expedition.descend(2)
    }, id)
    await wait(host, id => s.floor === 2 && s.session.started && !s.session.lobby.find(id).online, id)
    await wait(second, () => s.floor === 1 && s.session.deadline > 0)
    await third.evaluate(() => s.session.close())
    await wait(host, () => s.session.lobby.members.length === 2)
    await second.evaluate(() => {
        s.session.net.knock = window.retry
        window.retry()
    })
    await wait(second, () => s.floor === 2 && s.replication.ready && !s.loading)
    assert.equal(await host.evaluate(id => s.session.loaded.get(id) === s.session.loaded.get("host"), id), true)
    const position = await host.evaluate(id => s.party.find(p => p.encounter.playerId === id).unit.y, id)
    await second.keyboard.down("s")
    try {
        await Promise.all([wait(second, y => h.active && h.y > y + 12, position), wait(host, ([id, y]) => {
            const p = s.party.find(p => p.encounter.playerId === id)
            return p.ack > 0 && p.unit.active && p.unit.y > y + 12
        }, [id, position])])
    } finally {
        await second.keyboard.up("s")
    }
})
