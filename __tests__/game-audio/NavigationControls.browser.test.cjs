// One Chromium tab, local Vite modules, no signalling service or audio device needed.
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")

test("menu, retorno, foco e recusa passam pelos controles do lobby", async t => {
    const { createServer } = await import("vite")
    const { default: config } = await import("../../vite/config.dev.mjs")
    const server = await createServer({ ...config, configFile: false, cacheDir: `/tmp/vite-navigation-${process.pid}`,
        server: { host: "127.0.0.1", port: 0 } })
    t.after(() => server.close())
    await server.listen()
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--disable-webgl"] })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
    page.on("pageerror", error => t.diagnostic(error.stack))
    await page.route("**/adventure/signal", route => route.fulfill({ status: 404 }))
    await page.route("https://**", route => route.abort())
    await page.goto(server.resolvedUrls.local[0], { waitUntil: "domcontentloaded" })
    const button = name => page.getByRole("button", { name, exact: typeof name === "string" })
    await button("Jogar").waitFor()
    await page.evaluate(async () => {
        const { AudioMixer, BufferCache } = await import("/src/game/systems/Audio/AudioMixer.ts")
        window.started = []
        window.time = 0
        performance.now = () => window.time
        BufferCache.prototype.ready = () => ({})
        AudioMixer.prototype.start = voice => { window.started.push(voice.key); return true }
    })
    const heard = () => page.evaluate(() => window.started)
    const tick = () => page.evaluate(() => { window.time += 500 })
    for (const name of ["Jogar", "Torre Infinita", /^Ampliado/, "Voltar", "Aventura"]) {
        await tick()
        await button(name).click()
    }
    const path = ["uiPress", "uiMode", "uiSelect", "uiBack", "uiMode"]
    const grid = page.getByTestId("hero-grid")
    const chosen = grid.locator('button[aria-pressed="true"]')
    await tick()
    await chosen.press("ArrowRight")
    assert.equal(await grid.locator('button[aria-pressed="false"]:focus').count(), 1)
    assert.deepEqual(await heard(), path)
    await page.keyboard.press("Enter")
    path.push("uiHero")
    assert.deepEqual(await heard(), path)
    await tick()
    // Both the controlled field and compact layout change trigger real React renders.
    await page.getByLabel("Código da sala").fill("0123456789ABCDEF")
    await page.setViewportSize({ width: 800, height: 720 })
    await page.getByRole("tab").first().waitFor()
    await page.setViewportSize({ width: 1366, height: 768 })
    await button("Entrar com código").waitFor()
    assert.deepEqual(await heard(), path)
    await button("Entrar com código").click()
    await page.getByText(/Esta sala não está mais disponível/).first().waitFor()
    assert.deepEqual(await heard(), [...path, "uiReject"])
})
