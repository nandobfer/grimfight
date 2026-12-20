// pnpm build-nolog, then pnpm exec node --test __tests__/pwa/Offline.browser.test.cjs
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const { createServer } = require("node:http")
const { readFileSync, writeFileSync } = require("node:fs")
const { createHash } = require("node:crypto")
const dir = process.env.PWA_SHOTS

test("production install, offline solo modes, multitouch and deferred incremental update", async (t) => {
    if (dir)
        for (const folder of ["installation", "offline", "touch", "updates"])
            require("node:fs").mkdirSync(dir + "/" + folder, { recursive: true })
    const a = JSON.parse(readFileSync("dist/offline.json"))
    const b = structuredClone(a)
    b.version += "b"
    const changes = new Map()
    for (const f of b.files) {
        f.url = f.url.replace("?v=" + a.version, "?v=" + b.version)
        if (f.file === "style.css" || (f.file.endsWith(".js") && f.file.includes("/index-"))) {
            const content = Buffer.from(readFileSync("dist/" + f.file, "utf8").replaceAll(a.version, b.version) + "\n/* test release B */")
            changes.set(f.file, content)
            f.hash = createHash("sha256").update(content).digest("hex")
            f.size = content.length
        }
    }
    let current = a,
        fail = false,
        throttle = true
    const requests = []
    const server = createServer((req, res) => {
        const url = req.url === "/" ? "/index.html" : req.url
        res.setHeader("Cache-Control", "no-store")
        if (url === "/sw.js") {
            res.setHeader("Content-Type", "application/javascript")
            return res.end(readFileSync("dist/sw.js", "utf8").replace(JSON.stringify(a), JSON.stringify(current)))
        }
        const f = current.files.find((f) => f.url === url)
        if (!f || (fail && f.file === "style.css")) {
            res.writeHead(404)
            return res.end()
        }
        requests.push(f)
        res.setHeader("Content-Type", f.type)
        const deliver = () => res.end((current === b && changes.get(f.file)) || readFileSync("dist/" + f.file))
        if (throttle && requests.length > 30) setTimeout(deliver, 120)
        else deliver()
    })
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
    t.after(() => server.close())
    const url = "http://127.0.0.1:" + server.address().port
    const browser = await chromium.launch()
    t.after(() => browser.close())
    t.diagnostic(browser.version())
    const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } })
    const p = await ctx.newPage()
    p.on("console", (m) => {
        if (m.type() === "error") t.diagnostic(m.text().slice(0, 180))
    })
    p.setDefaultTimeout(60000)
    p.on("pageerror", (error) => t.diagnostic(error.stack))
    p.on("requestfailed", (r) => {
        if (r.failure().errorText !== "net::ERR_ABORTED") t.diagnostic(r.url())
    })
    const shot = async (name) => {
        if (dir) await p.screenshot({ path: `${dir}/${name}.jpg`, quality: 85 })
    }
    const button = (name) => p.getByRole("button", { name, exact: typeof name === "string" })
    await p.goto(url)
    await p.evaluate(() => {
        window.promptCount = 0
        window.offer = () =>
            window.dispatchEvent(
                Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
                    prompt: async () => {
                        window.promptCount++
                    },
                    userChoice: Promise.resolve({ outcome: "dismissed" }),
                }),
            )
        window.offer()
    })
    await button("Instalar jogo").tap()
    assert.equal(await p.evaluate(() => window.promptCount), 1)
    await button("Instalar jogo").waitFor({ state: "hidden" })
    await p.evaluate(() => {
        window.offer()
        window.dispatchEvent(new Event("appinstalled"))
    })
    await button("Instalar jogo").waitFor({ state: "hidden" })
    await button("Interromper").waitFor()
    await shot("installation/progress")
    await button("Interromper").tap()
    throttle = false
    await button("Retomar").tap()
    await p.getByText("Disponível offline").waitFor()
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    const apple = await ctx.newPage()
    await apple.addInitScript(() => {
        Object.defineProperty(navigator, "userAgent", { value: "iPhone Safari" })
        Object.defineProperty(navigator, "standalone", { value: location.hash === "#installed" })
    })
    await apple.goto(url)
    await apple.getByRole("button", { name: "Instalar jogo" }).tap()
    await apple.getByText(/No Safari, toque em Compartilhar/).waitFor()
    await apple.goto(url + "#installed")
    await apple.reload()
    await apple.getByRole("button", { name: "Jogar" }).waitFor()
    assert.equal(await apple.getByRole("button", { name: "Instalar jogo" }).count(), 0)
    await apple.close()
    await ctx.setOffline(true)
    await p.reload()
    await p.getByText("Disponível offline").waitFor()
    await shot("offline/menu")
    await button("Jogar").tap()
    await button("Torre Infinita").tap()
    await button("Masmorra").tap()
    await button("Open menu")
        .waitFor({ timeout: 90000 })
        .catch(async (error) => {
            console.error(await p.locator("body").innerText())
            throw error
        })
    await shot("offline/tower")
    await p.reload()
    await button("Continuar").tap()
    await button("Open menu").waitFor()
    await p.reload()
    await button("Jogar").tap()
    await button("Aventura").tap()
    assert.ok(await button("Convidar amigos").isDisabled())
    await button(/Maximus/i).tap()
    await button("Iniciar aventura").tap()
    await p.locator(".stick.move").waitFor()
    const cdp = await ctx.newCDPSession(p)
    const points = []
    for (const side of ["move", "aim"]) {
        const r = await p.locator(".stick." + side).boundingBox()
        points.push({ id: points.length + 1, x: r.x + r.width * 0.8, y: r.y + r.height * 0.5 })
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points })
    }
    await p.waitForFunction(() => document.querySelectorAll(".stick[style]").length === 2)
    await shot("touch/dual")
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] })
    await p.waitForFunction(() => [...document.querySelectorAll(".stick")].every((s) => !s.style.getPropertyValue("--knob")))
    await p.setViewportSize({ width: 360, height: 800 })
    await shot("touch/portrait")
    await ctx.setOffline(false)
    const other = await ctx.newPage()
    await other.goto(url)
    await other.getByText("Disponível offline").waitFor()
    current = b
    requests.length = 0
    fail = true
    await p.evaluate(async () => (await navigator.serviceWorker.ready).update())
    await other.getByText(/Download interrompido/).waitFor()
    await other.waitForFunction(async () => !(await navigator.serviceWorker.ready).installing)
    fail = false
    await other.getByRole("button", { name: "Retomar" }).click()
    await other.getByText(/Atualização pronta/).waitFor()
    await other.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting)
    assert.ok(await p.locator(".stick.move").isVisible())
    assert.ok(requests.every((f) => changes.has(f.file)))
    const comparison = {
        browser: browser.version(),
        version: a.version,
        groups: a.groups,
        initialBytes: [...new Map(a.files.map((f) => [f.hash, f])).values()].reduce((n, f) => n + f.size, 0),
        update: requests.map((f) => f.file),
        updateBytes: requests.reduce((n, f) => n + f.size, 0),
    }
    t.diagnostic(JSON.stringify(comparison))
    if (dir) {
        writeFileSync(dir + "/update-comparison.json", JSON.stringify(comparison, null, 2) + "\n")
        await other.screenshot({ path: dir + "/updates/waiting.jpg" })
    }
    await p.close()
    await other.close()
    await ctx.setOffline(true)
    const fresh = await ctx.newPage()
    await fresh.goto(url)
    await fresh.getByText("Disponível offline").waitFor({ timeout: 60000 })
    assert.match(await fresh.evaluate(async () => (await fetch("/style.css")).text()), /test release B/)
    assert.ok(await fresh.getByRole("button", { name: "Continuar" }).isEnabled())
    await fresh.evaluate(
        async (hash) => {
            const cache = await caches.open("grimfight-content-v1")
            await cache.put("/_grimfight/" + hash, new Response("<html>wrong</html>"))
        },
        b.files.find((f) => f.file === "style.css").hash,
    )
    await fresh.reload()
    await fresh.getByText(/Alguns arquivos precisam/).waitFor()
    await ctx.setOffline(false)
    await fresh.getByText("Tentar novamente").click()
    await fresh.getByText("Disponível offline").waitFor({ timeout: 60000 })
})
