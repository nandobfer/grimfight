const { test } = require("node:test")
const { chromium, firefox } = require("playwright-core")
const assert = require("node:assert/strict")
const url = process.env.ADVENTURE_IMAGE_URL
const observeScene = require('./observeScene.cjs')
const { zone } = require('./inventoryCanvas.cjs')
const click = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
test("packaged lobby: real clip, shared settings, readiness and late rejection", { skip: !url, timeout: 120000 }, async (t) => {
    const clients = []
    t.after(async () => {
        for (const b of clients) await b.close()
    })
    async function open(engine, hash = "", width = 1366, height = 768) {
        const b = await engine.launch({ args: engine === chromium ? ["--disable-webgl"] : [], firefoxUserPrefs: { "webgl.disabled": true } })
        clients.push(b)
        const p = await b.newPage({ viewport: { width, height } })
        p.setDefaultTimeout(45000)
        await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
        await p.goto(url + "/" + hash, { waitUntil: "domcontentloaded" })
        return p
    }
    const a = await open(chromium)
    await click(a, "Jogar")
    await click(a, "Aventura")
    // A single animated preview lives in the chosen-hero panel; the grid shows static portraits.
    await a.waitForFunction(
        () =>
            document.querySelectorAll("[data-testid=hero-preview] img").length === 1 &&
            [...document.querySelectorAll("[data-testid=hero-preview] img")].every((i) => i.naturalWidth && i.style.clipPath),
    )
    const frames = await a.locator("[data-testid=hero-preview] img").evaluateAll((list) => list.map((i) => i.style.transform + i.style.clipPath))
    await a.waitForFunction(
        (before) =>
            [...document.querySelectorAll("[data-testid=hero-preview] img")].some((i, k) => before[k] !== i.style.transform + i.style.clipPath),
        frames,
    )
    const start = a.getByRole("button", { name: /Iniciar aventura/i })
    const box = await start.boundingBox()
    assert.ok(box.y + box.height <= 768)
    await click(a, /Convidar amigos/i)
    const hash = "#aventura=" + (await a.getByTestId("room").innerText())
    const b = await open(firefox, hash, 1920, 1080)
    await b.waitForFunction(() => document.body.innerText.includes("J2"))
    await click(b, /Megumin/i)
    await click(b, /Estou pronto/i)
    await a.waitForFunction(() => document.body.innerText.includes("Pronto"))
    await click(a, "Pequena")
    await b.getByRole("button", { name: /Estou pronto/i }).waitFor()
    assert.ok(await start.isDisabled())
    await click(b, /Estou pronto/i)
    await Promise.all([a, b].map(observeScene))
    await start.click()
    await Promise.all([a, b].map((p) => zone(p, 'menu').waitFor()))
    const c = await open(chromium, hash)
    await c.getByText("Esta aventura já começou.").waitFor()
    await a.keyboard.press("Escape")
    await zone(a, 'Voltar ao menu').click()
    await zone(a, 'Confirmar').click()
    await b.getByText(/O anfitrião encerrou/).waitFor()

    // Hold the new guest in the preloader until the host leaves before game-ready.
    await a.evaluate(() => {
        const send = RTCDataChannel.prototype.send
        RTCDataChannel.prototype.send = function (text) {
            if (this.label === "control" && text.startsWith("{")) {
                const packet = JSON.parse(text)
                if (packet.kind === "start") window.leave = () => send.call(this, JSON.stringify({ ...packet, kind: "leave", data: null }))
            }
            return send.call(this, text)
        }
    })
    await click(a, "Jogar")
    await click(a, "Aventura")
    await click(a, /Convidar amigos/i)
    const guest = await open(chromium, "#aventura=" + (await a.getByTestId("room").innerText()))
    await guest.waitForFunction(() => document.body.innerText.includes("J2"))
    await click(guest, /Laherce/i)
    await click(guest, /Estou pronto/i)
    const blocked = Promise.withResolvers()
    const release = Promise.withResolvers()
    const hold = async (route) => {
        blocked.resolve()
        await release.promise
        await route.continue()
    }
    await guest.route("**/assets/**", hold)
    try {
        await start.click()
        await blocked.promise
        await a.evaluate(() => window.leave())
        await guest.getByText(/O anfitrião encerrou/).waitFor()
    } finally {
        await guest.unroute("**/assets/**", hold)
        release.resolve()
    }
    await observeScene(guest)
    await click(guest, /Iniciar aventura/i)
    await zone(guest, 'menu').waitFor()
})
