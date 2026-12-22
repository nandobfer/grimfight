// Run against pnpm dev-nolog with PREVIEW_URL set. LOCAL_SIGNAL=1 relays the cooperative signalling in the page.
// NPC_SHOTS=<dir> saves screenshots for evidence.
const { test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const partySignal = require("./partySignal.cjs")
const { openTab, fillSeed } = require("./lobbyBrowser.cjs")
const url = process.env.PREVIEW_URL || "http://localhost:8080"
const shots = process.env.NPC_SHOTS
let browser
before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--disable-webgl"] })
})
after(async () => browser?.close())

async function open(t, { width = 1366, height = 768, hasTouch = false, relay, hash = "" } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch })
    const page = await context.newPage()
    page.setDefaultTimeout(30000)
    page.setDefaultNavigationTimeout(90000)
    const errors = []
    page.on("pageerror", (e) => {
        errors.push(e.message)
        t.diagnostic(e.stack)
    })
    t.after(async () => {
        await context.close()
        assert.deepEqual(errors, [])
    })
    await page.route("https://fonts.googleapis.com/**", (r) => r.abort())
    if (relay) await partySignal(page, relay)
    await page.goto(url + "/" + hash, { waitUntil: "domcontentloaded" })
    await page.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => {
            window.s = scene
            scene.graphicsQuality.setPreset("low")
        })
    })
    return page
}
const button = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" })
const seat = (p, slot) => p.getByRole("listitem", { name: new RegExp(`^Lugar ${slot}\\b`) })
const shot = async (p, id) => {
    if (shots) await p.screenshot({ path: `${shots}/${id}.png` })
}
async function enter(p) {
    await button(p, "Jogar").click()
    await button(p, "Aventura").click()
    await p.getByText("Aventura · Escolha seu herói").waitFor()
}
/** Seats (or switches) the NPC on `slot` through the lobby controls. */
async function pickNpc(p, slot, hero, action = "Adicionar NPC") {
    await openTab(p, "Grupo")
    await seat(p, slot).getByRole("button", { name: action }).click()
    await p.getByText(`Escolha o herói do NPC · Lugar ${slot}`).waitFor()
    await p.getByRole("button", { name: new RegExp(`^${hero} ·`) }).click()
    await openTab(p, "Grupo")
    await seat(p, slot).getByText(hero).waitFor()
}
const npcs = (p) =>
    p.evaluate(() =>
        [...s.formation.npc].map(([serial, n]) => ({ serial, name: n.unit.name, owner: n.owner, level: n.unit.level, active: n.unit.active })),
    )

for (const [width, height] of [
    [1366, 768],
    [390, 844],
]) {
    test(`solo monta o grupo com três NPCs e inicia (${width}x${height})`, async (t) => {
        const compact = width < 900
        const p = await open(t, { width, height, hasTouch: compact })
        await enter(p)
        await fillSeed(p, "42")
        await pickNpc(p, 3, "Megamin")
        await pickNpc(p, 2, "Laherce")
        await pickNpc(p, 4, "Grok")
        if (compact) assert.ok(await p.getByRole("tab", { name: /^Grupo 4\/4/ }).isVisible())
        else await p.getByText("Grupo · 4/4").waitFor()
        // Switching keeps the seat, cancelling keeps the party.
        await pickNpc(p, 4, "Vania", "Trocar personagem")
        await openTab(p, "Grupo")
        await seat(p, 2).getByRole("button", { name: "Trocar personagem" }).click()
        assert.ok(await p.getByRole("button", { name: /^Megamin ·.*reservado por NPC J3/ }).isDisabled())
        await button(p, "Cancelar").click()
        await openTab(p, "Grupo")
        await seat(p, 2).getByText("Laherce").waitFor()
        await shot(p, `solo-${width}`)
        await seat(p, 4).getByRole("button", { name: "Remover" }).click()
        await seat(p, 4).getByRole("button", { name: "Adicionar NPC" }).waitFor()
        await pickNpc(p, 4, "Vania")
        await button(p, "Iniciar aventura").click()
        await p.waitForFunction(() => window.s && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })
        const party = await npcs(p)
        assert.deepEqual(
            party.map((n) => n.name),
            ["laherce", "megumin", "vania"],
        )
        assert.ok(party.every((n) => n.owner === "local" && n.active))
        assert.equal(new Set(party.map((n) => n.serial)).size, 3)
        // Lobby NPCs join one level below the hero, never below the first level.
        const first = await p.evaluate(async () => {
            const { companionLevel } = await import("/src/game/systems/Adventure/Expedition/AdventureExperience.ts")
            return companionLevel(s.hero.level)
        })
        assert.ok(party.every((n) => n.level === first))
        // NPCs join at the entrance, apart from each other and the hero.
        const spread = await p.evaluate(() => {
            const units = s.playerTeam.getChildren()
            let min = Infinity
            for (const a of units) for (const b of units) if (a !== b) min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y))
            return { min, group: s.expedition.floorGroup }
        })
        assert.ok(spread.min >= 30, "units overlap at the entrance")
        assert.equal(spread.group.npcs.length, 3)
        await shot(p, `solo-${width}-entrada`)
    })
}

test("cooperativo: convidado vê os NPCs, ocupa a vaga livre e o grupo cheio recusa", async (t) => {
    const relay = process.env.LOCAL_SIGNAL ? [] : undefined
    const host = await open(t, { relay })
    await enter(host)
    await fillSeed(host, "182")
    await pickNpc(host, 3, "Megamin")
    await openTab(host, "Grupo")
    await button(host, /Convidar amigos/i).click()
    const room = await host.getByTestId("room").innerText()
    const guest = await open(t, { relay, hash: "#aventura=" + room })
    await guest.getByText("J2").first().waitFor({ timeout: 60000 })
    await openTab(guest, "Grupo")
    await seat(guest, 3).getByText("Megamin").waitFor()
    assert.equal(await seat(guest, 3).getByRole("button").count(), 0)
    assert.equal(await guest.getByRole("button", { name: "Adicionar NPC" }).count(), 0)
    await openTab(guest, "Herói")
    assert.ok(await guest.getByRole("button", { name: /^Megamin ·.*reservado por NPC J3/ }).isDisabled())
    await guest.getByRole("button", { name: /^Laherce ·/ }).click()
    await button(guest, /Estou pronto/i).click()
    await pickNpc(host, 4, "Grok")
    await shot(host, "coop-anfitriao")
    await shot(guest, "coop-convidado")
    const third = await open(t, { relay, hash: "#aventura=" + room })
    await third.getByText(/Grupo cheio/).waitFor({ timeout: 60000 })
    await shot(third, "coop-grupo-cheio")
    // The guest stays ready through NPC edits.
    await openTab(guest, "Grupo")
    await guest.getByText("Pronto").first().waitFor()
    await button(host, /Iniciar aventura/i).click()
    await Promise.all([host, guest].map((p) => p.waitForFunction(() => window.s && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })))
    const [a, b] = await Promise.all([host, guest].map(npcs))
    assert.deepEqual(
        a.map((n) => n.name),
        ["megumin", "grok"],
    )
    await guest.waitForFunction(() => s.formation.npc.size === 2)
    assert.deepEqual(
        (await npcs(guest)).map((n) => [n.serial, n.name]),
        a.map((n) => [n.serial, n.name]),
    )
    assert.ok(b)
    const humans = await host.evaluate(() => s.formation.difficultyGroup().humans.length)
    assert.equal(humans, 2)
})

test("autosave guarda os NPCs vivos e a retomada os restaura sem duplicar", async (t) => {
    const p = await open(t)
    await enter(p)
    await fillSeed(p, "42")
    await pickNpc(p, 2, "Megamin")
    await pickNpc(p, 3, "Grok")
    await button(p, "Iniciar aventura").click()
    await p.waitForFunction(() => window.s && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })
    const key = "grimfight:adventure:expedition"
    // Request, then change the party while the write is still pending: the write must read the live party.
    const pending = await p.evaluate(() => {
        s.autosave.request()
        const was = s.autosave.pending
        const [serial] = [...s.formation.npc].find(([, n]) => n.unit.name === "megumin")
        s.formation["remove"](serial)
        return was
    })
    assert.equal(pending, true)
    assert.equal(await p.evaluate(() => s.autosave.flush()), true)
    const saved = await p.evaluate(async (key) => {
        const { AdventurePersistence } = await import("/src/game/systems/Adventure/Expedition/AdventurePersistence.ts")
        const { ItemRegistry } = await import("/src/game/systems/Items/ItemRegistry.ts")
        const save = new AdventurePersistence(ItemRegistry).read()
        return { members: save.members.map((m) => [m.serial, m.name, m.owner]), raw: !!localStorage.getItem(key) }
    }, key)
    assert.deepEqual(saved.members, [[2, "grok", "maximus"]])
    await p.reload({ waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => (window.s = scene))
    })
    await enter(p)
    await openTab(p, "Expedição")
    await p.getByText("Companheiros: Grok").waitFor()
    await shot(p, "retomada")
    await button(p, "Continuar sozinho").click()
    await p.waitForFunction(() => window.s && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })
    assert.deepEqual(
        (await npcs(p)).map((n) => [n.serial, n.name]),
        [[2, "grok"]],
    )
})

test("NPCs do lobby entram um nível abaixo do herói e descer não altera nenhum nível", async (t) => {
    const p = await open(t)
    await enter(p)
    await fillSeed(p, "42")
    await pickNpc(p, 2, "Megamin")
    await pickNpc(p, 3, "Grok")
    await button(p, "Iniciar aventura").click()
    await p.waitForFunction(() => window.s && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })
    const state = () =>
        p.evaluate(() => ({
            hero: s.hero.level,
            party: s.formation.experience.snapshot(),
            npcs: [...s.formation.npc].map(([serial, n]) => [serial, n.unit.name, n.unit.level, s.formation.experience.member(serial)]),
        }))
    const start = await state()
    const entry = await p.evaluate(async () => {
        const { companionLevel } = await import("/src/game/systems/Adventure/Expedition/AdventureExperience.ts")
        return companionLevel(s.hero.level)
    })
    assert.ok(start.npcs.every(([, , level, progress]) => level === entry && progress.level === entry && progress.xp === 0))
    const ready = (floor) => p.waitForFunction((floor) => window.s && s.floor === floor && !s.loading && s.combatClock.nowMs > 0, floor, { timeout: 90000 })
    // A real descent without pending credits keeps level, bar and total of everyone, with the same serials.
    await p.evaluate(() => s.expedition.descend(2))
    await ready(2)
    assert.deepEqual(await state(), start)
    // A kill credit still pending when the stairs are taken enters the checkpoint before the scene rebuilds.
    // Its value comes from the floor's own budget, measured before the descent.
    const pending = await p.evaluate(async () => {
        const { AdventureExperience } = await import("/src/game/systems/Adventure/Expedition/AdventureExperience.ts")
        const sources = [{ id: "probe", strong: true }]
        const probe = new AdventureExperience()
        probe.prepare(s.floor, sources)
        const amount = probe.claim("probe")
        const f = s.formation
        f.experience.prepare(s.floor, sources)
        s.state = "fighting"
        f.defeated("probe")
        s.expedition.descend(3)
        return amount
    })
    assert.ok(pending > 0)
    await ready(3)
    const after = await state()
    // Every member gains the same credit through its own bar; the floor changes nothing.
    const expected = await p.evaluate(
        async ({ start, pending }) => {
            const { gain } = await import("/src/game/systems/Adventure/Expedition/AdventureExperience.ts")
            return {
                hero: gain(start.party, pending).level,
                party: gain(start.party, pending),
                npcs: start.npcs.map(([serial, name, , progress]) => [serial, name, gain(progress, pending).level, gain(progress, pending)]),
            }
        },
        { start, pending },
    )
    assert.deepEqual(after, expected)
})

test("cooperativo: o convidado vê os companheiros salvos no lobby de retomada", async (t) => {
    const relay = process.env.LOCAL_SIGNAL ? [] : undefined
    const host = await open(t, { relay })
    await enter(host)
    await fillSeed(host, "182")
    await pickNpc(host, 3, "Grok")
    await button(host, "Iniciar aventura").click()
    await host.waitForFunction(() => window.s && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })
    await host.evaluate(() => {
        s.autosave.request()
        return s.autosave.flush()
    })
    await host.reload({ waitUntil: "domcontentloaded" })
    await enter(host)
    await openTab(host, "Expedição")
    await button(host, "Reunir grupo").click()
    await openTab(host, "Grupo")
    const room = await host.getByTestId("room").innerText()
    const guest = await open(t, { relay, hash: "#aventura=" + room })
    await guest.getByText("J2").first().waitFor({ timeout: 60000 })
    await openTab(guest, "Grupo")
    const saved = guest.getByRole("region", { name: "Companheiros da expedição" })
    await saved.getByText(/Grok/).waitFor()
    await saved.getByText("Companheiros da expedição · 1").waitFor()
    // Read-only and apart from the seats players take.
    assert.equal(await guest.getByRole("button", { name: "Adicionar NPC" }).count(), 0)
    assert.equal(await saved.getByRole("button").count(), 0)
    await host.getByRole("region", { name: "Companheiros da expedição" }).getByText(/Grok/).waitFor()
    await shot(guest, "retomada-convidado")
})

test("prévia com trait comum marcada no solo mantém o NPC escolhido e lança com o herói do jogador", async (t) => {
    const p = await open(t, { hash: "?preview=party" })
    await enter(p)
    await fillSeed(p, "42")
    await pickNpc(p, 3, "Laherce")
    await openTab(p, "Expedição")
    await button(p, "Prévia · Humanos com trait comum").click()
    await openTab(p, "Grupo")
    await seat(p, 3).getByText("Laherce").waitFor()
    await button(p, "Iniciar aventura").click()
    await p.waitForFunction(() => window.s && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })
    assert.equal(await p.evaluate(() => s.hero.name), "maximus")
    assert.deepEqual(
        (await npcs(p)).map((n) => n.name),
        ["laherce"],
    )
})

test("prévia com trait comum no cooperativo mantém o herói da prévia depois que o último convidado sai e o grupo desce", async (t) => {
    const relay = process.env.LOCAL_SIGNAL ? [] : undefined
    const host = await open(t, { relay, hash: "?preview=party&shared" })
    await enter(host)
    await fillSeed(host, "182")
    await openTab(host, "Grupo")
    await button(host, /Convidar amigos/i).click()
    const room = await host.getByTestId("room").innerText()
    const guest = await open(t, { relay, hash: "#aventura=" + room })
    await guest.getByText("J2").first().waitFor({ timeout: 60000 })
    await openTab(guest, "Herói")
    await guest.getByRole("button", { name: /^Megamin ·/ }).click()
    await button(guest, /Estou pronto/i).click()
    await button(host, /Iniciar aventura/i).click()
    await Promise.all([host, guest].map((p) => p.waitForFunction(() => window.s && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })))
    const expected = await host.evaluate(async () => {
        const { sharedHeroes } = await import("/src/game/systems/Adventure/Multiplayer/AdventureLobby.ts")
        return sharedHeroes[0]
    })
    // The host picked Maximus, but the shared preview fights as the fixed hero of seat 1.
    assert.notEqual(expected, "maximus")
    assert.equal(await host.evaluate(() => s.hero.name), expected)
    // The last guest leaves for good: the host keeps the cooperative session alone.
    await guest.evaluate(() => s.session.close())
    await host.waitForFunction(() => s.session.lobby.members.length === 1, null, { timeout: 60000 })
    await host.evaluate(() => s.expedition.descend(2))
    await host.waitForFunction(() => window.s && s.floor === 2 && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })
    assert.equal(await host.evaluate(() => s.hero.name), expected)
})
