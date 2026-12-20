const { test } = require("node:test")
const { chromium, firefox } = require("playwright-core")
const assert = require("node:assert/strict")
const url = process.env.ADVENTURE_IMAGE_URL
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
    await a.waitForFunction(
        () =>
            document.querySelectorAll("button[aria-pressed] img").length === 3 &&
            [...document.querySelectorAll("button[aria-pressed] img")].every((i) => i.naturalWidth && i.style.clipPath),
    )
    const frames = await a.locator("button[aria-pressed] img").evaluateAll((list) => list.map((i) => i.style.transform + i.style.clipPath))
    await a.waitForFunction(
        (before) =>
            [...document.querySelectorAll("button[aria-pressed] img")].some((i, k) => before[k] !== i.style.transform + i.style.clipPath),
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
    await start.click()
    await Promise.all([a, b].map((p) => p.getByText(/Menu · Esc/i).waitFor()))
    const c = await open(chromium, hash)
    await c.getByText("Esta aventura já começou.").waitFor()
    await a.keyboard.press("Escape")
    await click(a, /Voltar ao menu/i)
    await b.getByText(/O anfitrião encerrou/).waitFor()
})
