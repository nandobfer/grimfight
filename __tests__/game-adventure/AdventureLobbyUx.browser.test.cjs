// Run against pnpm dev-nolog with PREVIEW_URL set. LOBBY_SHOTS=<dir> saves screenshots for evidence.
const { test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const partySignal = require("./partySignal.cjs")
const { openTab } = require("./lobbyBrowser.cjs")
const url = process.env.PREVIEW_URL || "http://localhost:8080"
const shots = process.env.LOBBY_SHOTS
const title = "Aventura · Escolha seu herói"
const key = "grimfight:adventure:expedition"
let browser
before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--disable-webgl"] })
})
after(async () => browser?.close())

async function open(t, { width = 1366, height = 768, hasTouch = false, relay, hash = "", init } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch })
    if (init) await context.addInitScript(init)
    const page = await context.newPage()
    page.setDefaultTimeout(30000)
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
    return page
}
const button = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" })
const shot = async (p, id) => {
    if (shots) await p.screenshot({ path: `${shots}/${id}.png` })
}
async function enter(p) {
    await button(p, "Jogar").click()
    await button(p, "Aventura").click()
    await p.getByText(title).waitFor()
}
/** A saved expedition with Maximus and Laherce (plus `extra` heroes) and `recruits` companions. */
async function seedCheckpoint(p, recruits = 0, extra = []) {
    return p.evaluate(async ([recruits, extra]) => {
        const { AdventureRoster, AdventurePersistence } = await import("/src/game/systems/Adventure/Expedition/AdventurePersistence.ts")
        const { ItemRegistry } = await import("/src/game/systems/Items/ItemRegistry.ts")
        const roster = new AdventureRoster()
        roster.seat("maximus")
        roster.seat("laherce")
        for (const hero of extra) roster.seat(hero)
        const names = ["arthas", "vania", "yue", "grok", "mordred"]
        const members = names.slice(0, recruits).map((name, i) => ({ name, owner: "maximus", serial: i + 1 }))
        new AdventurePersistence(ItemRegistry).write(undefined, roster.snapshot({ floor: 2, seed: 42, size: "small", theme: "dark-dungeon" }, members))
        return localStorage.getItem("grimfight:adventure:expedition")
    }, [recruits, extra])
}

const screens = [
    [1366, 768],
    [1920, 1080],
    [1280, 720],
    [390, 844],
    [360, 720],
    [844, 390],
    [640, 360],
]
for (const [width, height] of screens) {
    test(`lobby fits ${width}x${height} without page scroll`, async (t) => {
        const compact = width < 900 || height < 560
        const p = await open(t, { width, height, hasTouch: compact })
        await enter(p)
        const fits = () => p.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)
        assert.ok(await fits(), "page scrolls")
        const primary = button(p, "Iniciar aventura")
        const box = await primary.boundingBox()
        assert.ok(box && box.y >= 0 && box.y + box.height <= height && box.x + box.width <= width, "primary action off screen")
        assert.equal(await p.getByRole("tab").count(), compact ? 3 : 0)
        await p.locator("[data-testid=hero-preview] img").first().waitFor({ state: "attached" })
        await shot(p, `lobby-${width}x${height}`)
        if (compact) {
            for (const tab of ["Herói", "Expedição", "Grupo"]) {
                await openTab(p, tab)
                assert.ok(await fits(), `${tab} scrolls the page`)
                const small = await p.evaluate(() =>
                    [...document.querySelectorAll("[role=tabpanel] button, [role=tab], footer button")]
                        .filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== "hidden")
                        .map((b) => [b.getAttribute("aria-label") || b.textContent, b.getBoundingClientRect().height])
                        .filter(([, h]) => h < 44),
                )
                assert.deepEqual(small, [], `${tab} has touch targets under 44px`)
                await shot(p, `lobby-${width}x${height}-${tab}`)
            }
        }
    })
}

test("landscape phone: with Detalhes open the tab is the only scroll and a tap picks any hero", async (t) => {
    const p = await open(t, { width: 640, height: 360, hasTouch: true })
    await enter(p)
    await openTab(p, "Herói")
    await button(p, "Detalhes").click()
    const grid = p.getByTestId("hero-grid")
    assert.ok(await grid.evaluate((g) => g.scrollHeight <= g.clientHeight + 1), "hero grid scrolls on its own")
    const last = grid.locator("button").last()
    const name = (await last.getAttribute("aria-label")).split(" · ")[0]
    await last.scrollIntoViewIfNeeded()
    const box = await last.boundingBox()
    assert.ok(box && box.height >= 44 && box.y >= 0 && box.y + box.height <= 360, "card is cut off")
    await last.tap()
    await p.getByRole("region", { name: `Herói escolhido: ${name}` }).waitFor()
    // The updated preview comes back into the tab's visible area after the pick.
    await p.waitForFunction(() => {
        const panel = document.querySelector("[role=tabpanel]").getBoundingClientRect()
        const preview = document.querySelector("[data-testid=hero-preview]")?.getBoundingClientRect()
        return !!preview && preview.height > 0 && preview.top >= panel.top - 1 && preview.bottom <= panel.bottom + 1
    })
    assert.ok(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight), "page scrolls")
})

test("landscape guest: a pick confirmed on Grupo keeps that tab's scroll and shows on Herói", async (t) => {
    const relay = []
    const host = await open(t, { relay })
    await seedCheckpoint(host, 0, ["megumin"])
    await enter(host)
    await button(host, "Reunir grupo").click()
    const code = await host.getByTestId("room").innerText()
    const guest = await open(t, { relay, width: 640, height: 360, hasTouch: true, hash: "#aventura=" + code })
    await guest.getByText("Convidado · J2").waitFor()
    await openTab(guest, "Herói")
    const megumin = guest.getByTestId("hero-grid").getByRole("button", { name: /^Megumin/ })
    await megumin.scrollIntoViewIfNeeded()
    await megumin.tap()
    const authorize = host.getByRole("dialog", { name: "Autorizar recuperação?" })
    await authorize.getByText(/^J2 quer recuperar Megumin/).waitFor()
    await openTab(guest, "Grupo")
    const panel = guest.locator("[role=tabpanel]")
    const bottom = await panel.evaluate((el) => {
        el.scrollTop = el.scrollHeight
        return el.scrollTop
    })
    assert.ok(bottom > 0, `Grupo should scroll at 640x360 (${bottom})`)
    await authorize.getByRole("button", { name: "Autorizar" }).click()
    await button(guest, "Estou pronto").and(guest.locator(":enabled")).waitFor()
    await guest.waitForTimeout(300)
    assert.equal(await panel.evaluate((el) => el.scrollTop), bottom, "Grupo jumped when the pick was confirmed")
    await openTab(guest, "Herói")
    await guest.getByRole("region", { name: "Herói escolhido: Megumin" }).waitFor()
    await guest.waitForFunction(() => {
        const panel = document.querySelector("[role=tabpanel]").getBoundingClientRect()
        const preview = document.querySelector("[data-testid=hero-preview]")?.getBoundingClientRect()
        return !!preview && preview.height > 0 && preview.top >= panel.top - 1 && preview.bottom <= panel.bottom + 1
    })
})

/** Lets a test hold the peer messages a page receives and deliver them later, in order. */
function holdablePeerMessages() {
    const native = Object.getOwnPropertyDescriptor(RTCDataChannel.prototype, "onmessage")
    Object.defineProperty(RTCDataChannel.prototype, "onmessage", {
        configurable: true,
        get() {
            return native.get.call(this)
        },
        set(fn) {
            native.set.call(this, fn && ((e) => (window.__held ? window.__held.push(() => fn.call(this, e)) : fn.call(this, e))))
        },
    })
    window.__hold = () => (window.__held = [])
    window.__release = () => {
        const held = window.__held
        window.__held = undefined
        held.forEach((deliver) => deliver())
    }
}

test("landscape guest: the confirmed pick shows even when a later pick is refused", async (t) => {
    const relay = []
    const host = await open(t, { relay })
    await seedCheckpoint(host, 0, ["megumin"])
    await enter(host)
    await button(host, "Reunir grupo").click()
    const code = await host.getByTestId("room").innerText()
    const guest = await open(t, { relay, width: 640, height: 360, hasTouch: true, hash: "#aventura=" + code, init: holdablePeerMessages })
    await guest.getByText("Convidado · J2").waitFor()
    await openTab(guest, "Herói")
    const grid = guest.getByTestId("hero-grid")
    await grid.getByRole("button", { name: /^Megumin/ }).tap()
    const authorize = host.getByRole("dialog", { name: "Autorizar recuperação?" })
    await authorize.getByText(/^J2 quer recuperar Megumin/).waitFor()
    // Megumin's confirmation is held on its way to the guest, who picks Laherce before it lands.
    await guest.evaluate(() => window.__hold())
    await authorize.getByRole("button", { name: "Autorizar" }).click()
    await authorize.waitFor({ state: "hidden" })
    await grid.getByRole("button", { name: /^Laherce/ }).tap()
    await authorize.getByText(/^J2 quer recuperar Laherce/).waitFor()
    const panel = guest.locator("[role=tabpanel]")
    assert.ok((await panel.evaluate((el) => el.scrollTop)) > 0, "the grid should be scrolled past the detail")
    await guest.evaluate(() => window.__release())
    await authorize.getByRole("button", { name: "Recusar" }).click()
    await guest.getByRole("region", { name: "Herói escolhido: Megumin" }).waitFor()
    await guest.waitForTimeout(300)
    assert.equal(await grid.locator("button[aria-pressed=true]").getAttribute("aria-label").then((l) => l.split(" · ")[0]), "Megumin")
    await guest.waitForFunction(() => {
        const panel = document.querySelector("[role=tabpanel]").getBoundingClientRect()
        const preview = document.querySelector("[data-testid=hero-preview]")?.getBoundingClientRect()
        return !!preview && preview.height > 0 && preview.top >= panel.top - 1 && preview.bottom <= panel.bottom + 1
    })
})

test("copy feedback stays with the room it was produced for", async (t) => {
    const p = await open(t)
    await enter(p)
    const result = await p.evaluate(async () => {
        // Same React instance as the app: reuse the optimized deps the page already loaded.
        const dep = (name) => performance.getEntriesByType("resource").map((e) => e.name).find((u) => u.includes(`/.vite/deps/${name}.js`))
        const react = await import(dep("react"))
        const React = react.default ?? react
        const client = await import(dep("react-dom_client"))
        const { createRoot } = client.createRoot ? client : client.default
        const { InvitePanel } = await import("/src/ui/Adventure/Lobby/InvitePanel.tsx")
        const host = document.body.appendChild(document.createElement("div"))
        const root = createRoot(host)
        const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))
        const render = async (invite) => {
            root.render(React.createElement(InvitePanel, { invite, code: "", onCode() {}, onInvite() {}, onJoin() {}, busy: false }))
            await frame()
        }
        const manual = () => host.querySelector("input[readonly]")?.value
        const copyLink = async () => {
            ;[...host.querySelectorAll("button")].find((b) => b.textContent === "Copiar link").click()
            await frame()
        }
        const steps = {}
        let reject
        navigator.clipboard.writeText = () => Promise.reject(new Error("denied"))
        await render({ kind: "room", code: "A".repeat(16) })
        await copyLink()
        steps.failedA = manual()
        // The room closes (back to solo) and the host opens room B without leaving the lobby.
        await render({ kind: "create", enabled: true })
        await render({ kind: "room", code: "B".repeat(16) })
        steps.roomB = manual()
        // A copy still pending when the room changes never reports on the new room.
        navigator.clipboard.writeText = () => new Promise((_, r) => (reject = r))
        await copyLink()
        await render({ kind: "room", code: "C".repeat(16) })
        reject(new Error("denied"))
        await frame()
        steps.roomC = manual()
        root.unmount()
        host.remove()
        return steps
    })
    assert.match(result.failedA, /#aventura=A{16}$/)
    assert.equal(result.roomB, undefined)
    assert.equal(result.roomC, undefined)
})

test("hero search, filters and empty state", async (t) => {
    const p = await open(t)
    await enter(p)
    const cards = p.locator("[data-testid=hero-grid] button")
    const total = await cards.count()
    await p.getByRole("button", { name: "À distância", exact: true }).click()
    const ranged = await cards.count()
    assert.ok(ranged > 0 && ranged < total)
    await p.getByRole("searchbox", { name: "Buscar herói" }).fill("zzzz")
    await p.getByText("Nenhum herói encontrado.").waitFor()
    await button(p, "Limpar filtros").click()
    assert.equal(await cards.count(), total)
    await p.getByRole("searchbox", { name: "Buscar herói" }).fill("megumin")
    assert.equal(await cards.count(), 1)
    await cards.first().focus()
    await p.keyboard.press("Enter")
    await p.getByRole("region", { name: /Herói escolhido: Megumin/ }).waitFor()
})

test("Nova aventura asks in the game dialog and only discards on confirm", async (t) => {
    const p = await open(t)
    const saved = await seedCheckpoint(p)
    await enter(p)
    await p.getByRole("region", { name: "Continuar expedição" }).waitFor()
    await button(p, "Nova aventura").click()
    const dialog = p.getByRole("dialog", { name: "Começar nova aventura?" })
    await dialog.waitFor()
    await shot(p, "nova-aventura")
    await dialog.getByRole("button", { name: "Cancelar" }).click()
    await dialog.waitFor({ state: "hidden" })
    assert.equal(await p.evaluate((key) => localStorage.getItem(key), key), saved)
    await button(p, "Nova aventura").click()
    await dialog.getByRole("button", { name: "Apagar e começar" }).click()
    await p.waitForFunction((key) => JSON.parse(localStorage.getItem(key) || "{}").ended === true, key)
    await p.getByText(title).waitFor({ state: "detached" })
})

test("Nova aventura keeps the checkpoint when the room stops being ready with the dialog open", async (t) => {
    const relay = []
    const host = await open(t, { relay })
    const saved = await seedCheckpoint(host)
    await enter(host)
    await button(host, "Convidar amigos").click()
    const guest = await open(t, { relay, hash: "#aventura=" + (await host.getByTestId("room").innerText()) })
    await button(guest, /^Megumin/).click()
    await button(guest, "Estou pronto").click()
    await host.getByText("Pronto", { exact: true }).waitFor()
    await button(host, "Nova aventura").click()
    const dialog = host.getByRole("dialog", { name: "Começar nova aventura?" })
    await dialog.waitFor()
    await button(guest, "Cancelar prontidão").click()
    await host.getByText("Pronto", { exact: true }).waitFor({ state: "detached" })
    await dialog.getByRole("button", { name: "Apagar e começar" }).click()
    await dialog.getByRole("alert").getByText(/Nada foi apagado/).waitFor()
    assert.equal(await host.evaluate((key) => localStorage.getItem(key), key), saved)
    await dialog.getByRole("button", { name: "Cancelar" }).click()
    await dialog.waitFor({ state: "hidden" })
    await host.getByText(title).waitFor()
    assert.equal(await host.evaluate((key) => localStorage.getItem(key), key), saved)
})

test("a press on Autorizar held while the request changes does not approve the next one", async (t) => {
    const relay = []
    const host = await open(t, { relay })
    await seedCheckpoint(host, 0, ["megumin"])
    await enter(host)
    await button(host, "Reunir grupo").click()
    const code = await host.getByTestId("room").innerText()
    const first = await open(t, { relay, hash: "#aventura=" + code })
    await first.getByText("Convidado · J2").waitFor()
    const second = await open(t, { relay, hash: "#aventura=" + code })
    await second.getByText("Convidado · J3").waitFor()
    await button(first, /^Laherce/).click()
    const authorize = host.getByRole("dialog", { name: "Autorizar recuperação?" })
    await authorize.getByText(/^J2 quer recuperar Laherce/).waitFor()
    await button(second, /^Megumin/).click()
    const press = await authorize.getByRole("button", { name: "Autorizar" }).boundingBox()
    await host.mouse.move(press.x + press.width / 2, press.y + press.height / 2)
    await host.mouse.down()
    // J2 leaves while the button is held; J3's request takes over the same dialog.
    await button(first, "Voltar").click()
    await authorize.getByText(/^J3 quer recuperar Megumin/).waitFor()
    await host.mouse.up()
    await host.waitForTimeout(500)
    assert.equal(await second.locator("[data-testid=hero-grid] button[aria-pressed=true]").count(), 0)
    await authorize.getByText(/^J3 quer recuperar Megumin/).waitFor()
    await authorize.getByRole("button", { name: "Autorizar" }).click()
    await second.waitForFunction(() => document.querySelector("[data-testid=hero-grid] button[aria-pressed=true]")?.getAttribute("aria-label")?.startsWith("Megumin"))
    await authorize.waitFor({ state: "hidden" })
})

test("cooperative lobby: seats, reserved hero, copy feedback, authorization and dismissal", async (t) => {
    const relay = []
    const host = await open(t, { relay })
    await seedCheckpoint(host, 5)
    await enter(host)
    await host.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(url).origin })
    await button(host, "Reunir grupo").click()
    const code = await host.getByTestId("room").innerText()
    await button(host, "Copiar código").click()
    await host.getByText("Código copiado").waitFor()
    await host.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new Error("denied"))))
    await button(host, "Copiar link").click()
    assert.match(await host.getByRole("textbox", { name: "Copie manualmente" }).inputValue(), new RegExp(`#aventura=${code}$`))
    await host.getByText("Lugar livre · convide um amigo").first().waitFor()

    const guest = await open(t, { relay, hash: "#aventura=" + code })
    await guest.getByText("Convidado · J2").waitFor()
    const reserved = guest.getByRole("button", { name: /^Maximus/ })
    assert.ok(await reserved.isDisabled())
    assert.match(await reserved.getAttribute("aria-label"), /reservado por J1/)
    await guest.getByText("Com J1").waitFor()
    const settings = guest.getByRole("region", { name: "Expedição" })
    assert.equal(await settings.locator("button").count(), 0)
    assert.equal(await guest.getByLabel("Seed", { exact: true }).count(), 0)
    await shot(guest, "convidado")

    await button(guest, /^Laherce/).click()
    const authorize = host.getByRole("dialog", { name: "Autorizar recuperação?" })
    await authorize.waitFor()
    await shot(host, "autorizar")
    await authorize.getByRole("button", { name: "Autorizar" }).click()
    await guest.waitForFunction(() => document.querySelector("[data-testid=hero-grid] button[aria-pressed=true]")?.getAttribute("aria-label")?.startsWith("Laherce"))
    await button(guest, "Estou pronto").click()
    await host.getByText("Pronto", { exact: true }).waitFor()

    await button(host, "Iniciar aventura").click()
    const dismiss = host.getByRole("dialog", { name: "Dispensar companheiros" })
    await dismiss.waitFor()
    await shot(host, "dispensar")
    await dismiss.getByRole("button", { name: "Cancelar" }).click()
    await dismiss.waitFor({ state: "hidden" })
    await host.getByText(title).waitFor()
    await button(host, "Iniciar aventura").click()
    assert.ok(await dismiss.getByRole("button", { name: "Dispensar e iniciar" }).isDisabled())
    await dismiss.getByRole("checkbox").first().check()
    await dismiss.getByRole("button", { name: "Dispensar e iniciar" }).click()
    await Promise.all([host, guest].map((p) => p.getByText(title).waitFor({ state: "detached", timeout: 60000 })))
})
