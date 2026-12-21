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

async function open(t, { width = 1366, height = 768, hasTouch = false, relay, hash = "" } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch })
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
/** A saved expedition with Maximus and Laherce plus `recruits` companions. */
async function seedCheckpoint(p, recruits = 0) {
    return p.evaluate(async (recruits) => {
        const { AdventureRoster, AdventurePersistence } = await import("/src/game/systems/Adventure/Expedition/AdventurePersistence.ts")
        const { ItemRegistry } = await import("/src/game/systems/Items/ItemRegistry.ts")
        const roster = new AdventureRoster()
        roster.seat("maximus")
        roster.seat("laherce")
        const names = ["arthas", "vania", "yue", "grok", "mordred"]
        const members = names.slice(0, recruits).map((name, i) => ({ name, owner: "maximus", serial: i + 1 }))
        new AdventurePersistence(ItemRegistry).write(undefined, roster.snapshot({ floor: 2, seed: 42, size: "small", theme: "dark-dungeon" }, members))
        return localStorage.getItem("grimfight:adventure:expedition")
    }, recruits)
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
