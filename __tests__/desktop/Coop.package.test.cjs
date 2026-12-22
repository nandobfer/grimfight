// Cooperative Adventure between the package and a browser, with real signaling and WebRTC.
// CHROME_PATH: browser of the friend. DESKTOP_SITE: a running web image with .env.adventure, built from the same commit (docs/desktop.md).
const assert = require("node:assert/strict")
const { cpSync, rmSync, writeFileSync } = require("node:fs")
const { join } = require("node:path")
const { test } = require("node:test")
const { chromium } = require("playwright-core")
const observeScene = require("../game-adventure/observeScene.cjs")
const { fillSeed } = require("../game-adventure/lobbyBrowser.cjs")
const { open, newProfile, packaged } = require("./packagedApp.cjs")

const site = process.env.DESKTOP_SITE
const shots = process.env.DESKTOP_SHOTS
const LONG = { timeout: 180000 }
const click = (page, name) => page.getByRole("button", { name, exact: typeof name === "string" }).click()

for (const host of ["desktop", "browser"])
    test(`party hosted on the ${host}`, { skip: !site && "DESKTOP_SITE is not set" }, async (t) => {
        const data = newProfile()
        const folder = join(newProfile(), "app")
        const running = []
        t.after(async () => {
            for (const stop of running) await stop()
            for (const path of [data, folder]) rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
        })
        cpSync(packaged, folder, { recursive: true, verbatimSymlinks: true })
        writeFileSync(join(folder, "resources/channel.json"), JSON.stringify({ name: "test", updates: false, site }))
        const game = await open(data, { folder, offline: false })
        running.push(game.kill)
        const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--enable-unsafe-swiftshader"] })
        running.push(() => browser.close())
        const web = await browser.newPage({ viewport: { width: 1280, height: 800 } })
        web.setDefaultTimeout(60000)
        await web.goto(site + "/", { waitUntil: "domcontentloaded" })
        const [leader, guest] = host === "desktop" ? [game.page, web] : [web, game.page]
        for (const page of [leader, guest]) {
            page.on("pageerror", (error) => t.diagnostic(error.stack ?? error.message))
            await observeScene(page)
            await click(page, "Jogar")
            await click(page, "Aventura")
        }
        await fillSeed(leader, "42")
        await click(leader, /Convidar amigos/i)
        const room = await leader.getByTestId("room").innerText()
        if (host === "desktop") {
            // The copied link opens on the friend's browser, not inside this app.
            await click(leader, "Copiar link")
            await leader.getByText("Link copiado").waitFor()
            const link = await leader.evaluate(() => navigator.clipboard.readText().catch(() => "")).catch(() => "")
            assert.equal(link, "", "the page may write the clipboard, never read it")
        }
        await guest.getByLabel("Código da sala").fill(room)
        await click(guest, "Entrar com código")
        await leader.getByText("J2").first().waitFor()
        await click(guest, /Laherce/i)
        await click(guest, /Estou pronto/i)
        await click(leader, /Iniciar aventura/i)
        for (const page of [leader, guest]) await page.waitForFunction(() => window.scene && !scene.loading && scene.combatClock.nowMs > 0, null, LONG)
        // Each side moves its own hero and the other one sees it arrive.
        for (const [mover, watcher] of [[leader, guest], [guest, leader]]) {
            const { id, x } = await mover.evaluate(() => ({ id: scene.hero.id, x: scene.hero.x }))
            await mover.bringToFront()
            await mover.keyboard.down("d")
            await watcher.waitForFunction(({ id, x }) => scene.playerTeam.getChildren(true).some((u) => u.id === id && u.x > x + 40), { id, x }, LONG)
            await mover.keyboard.up("d")
        }
        if (shots) await guest.screenshot({ path: join(shots, `cooperativo-${host}.jpg`), type: "jpeg", quality: 80 })
        assert.equal(await leader.evaluate(() => scene.floor), await guest.evaluate(() => scene.floor))
    })
