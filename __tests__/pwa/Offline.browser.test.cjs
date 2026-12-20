// pnpm build-nolog, then pnpm exec node --test __tests__/pwa/Offline.browser.test.cjs
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const { createServer } = require("node:http")
const { readFileSync, writeFileSync } = require("node:fs")
const { createHash } = require("node:crypto")
const dir = process.env.PWA_SHOTS

// Observe the existing game-ready event from the shipped Phaser chunk. No debug build or source imports.
async function observeScene(page) {
    await page.evaluate(async () => {
        const preload = document.querySelector('link[rel="modulepreload"][href*="/phaser-"]')
        const chunk = await import(preload.href)
        const requirePhaser = Object.values(chunk).find((value) => typeof value === "function" && value.length === 0)
        const emitter = requirePhaser().Events.EventEmitter.prototype
        const emit = emitter.emit
        emitter.emit = function (name, ...args) {
            if (name === "game-ready") {
                window.scene = args[0]
                emitter.emit = emit
            }
            return emit.call(this, name, ...args)
        }
    })
}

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
        if (f.file === "index.html" || f.file === "style.css" || (f.file.endsWith(".js") && f.file.includes("/index-"))) {
            const marker = f.file === "index.html" ? "<!-- test release B -->" : "/* test release B */"
            const content = Buffer.from(readFileSync("dist/" + f.file, "utf8").replaceAll(a.version, b.version) + "\n" + marker)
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
        const url = ["/", "/index.html"].includes(req.url.split("?")[0]) ? "/index.html" : req.url
        res.setHeader("Cache-Control", "no-store")
        if (url === "/sw.js") {
            res.setHeader("Content-Type", "application/javascript")
            // Persist the fault switch separately so it survives worker shutdown between navigations.
            const quotaFixture = `
                const originalPut = Cache.prototype.put
                Cache.prototype.put = async function (...args) {
                    if (await caches.has('test-quota')) throw new DOMException('full', 'QuotaExceededError')
                    return originalPut.apply(this, args)
                }`
            return res.end(readFileSync("dist/sw.js", "utf8").replace(JSON.stringify(a), JSON.stringify(current)) + (current === b ? quotaFixture : ""))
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
    // History contains finished runs only. Keep a prior record alongside the new live save.
    await p.evaluate(() => {
        localStorage.gamerecords = JSON.stringify([{ finishedAt: Date.now(), floor: 17, comp: [{ name: "arthas" }] }])
    })
    await ctx.setOffline(true)
    await p.goto(url + "/?origem=link#menu")
    assert.equal(p.url(), url + "/?origem=link#menu")
    await p.getByText("Disponível offline").waitFor()
    await observeScene(p)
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
    await p.waitForFunction(() => window.scene?.canPrepare() && !scene.preparation.motion)
    const tapCourt = async (control) => {
        const [x, y] = await p.evaluate((control) => {
            const hud = scene.preparation
            const offer = hud.layout.offers[0]
            const [x, y] = control === "buy" ? [offer.x + offer.w / 2, offer.foot - 9] : hud.controlCenter("fight")
            const r = scene.game.canvas.getBoundingClientRect()
            return [r.left + x * r.width / scene.scale.width, r.top + y * r.height / scene.scale.height]
        }, control)
        await p.touchscreen.tap(x, y)
    }
    const tower = () => p.evaluate(() => ({ floor: scene.floor, lives: scene.playerLives, team: scene.playerTeam.getChildren().map(u => u.name) }))
    await tapCourt("buy")
    await p.waitForFunction(() => scene.playerTeam.store.items[0].sold && !scene.preparation.motion)
    const start = await tower()
    await tapCourt("fight")
    await p.waitForFunction(() => scene.state === "fighting")
    await shot("offline/tower")
    await p.waitForFunction(() => scene.canPrepare(), null, { timeout: 90000 })
    const result = await tower()
    assert.ok(result.floor > start.floor || result.lives < start.lives)
    t.diagnostic(JSON.stringify({ start, result }))
    await p.reload()
    await observeScene(p)
    await button("Histórico").tap()
    await p.getByRole("tab", { name: "Runs (1)" }).tap()
    await p.getByRole("article").getByText("Andar 17").waitFor()
    await button("Fechar histórico").tap()
    await button("Continuar").tap()
    await button("Open menu").waitFor()
    await p.waitForFunction(() => window.scene?.canPrepare())
    assert.deepEqual(await tower(), result)
    await p.reload()
    await observeScene(p)
    await button("Jogar").tap()
    await button("Aventura").tap()
    assert.ok(await button("Convidar amigos").isDisabled())
    await button(/Laherce/i).tap()
    await p.getByLabel("Seed", { exact: true }).fill("42")
    await button("Iniciar aventura").tap()
    await p.locator(".stick.move").waitFor()
    // DungeonCoverage fixture: closed door between the hero and a stationary target.
    const initial = await p.evaluate(() => {
        window.door = scene.geometry.doors.find(d => d.bounds.width === 64 && !d.bounds.gate)
        const { x, y } = door.bounds
        const enemies = scene.enemyTeam.getChildren()
        window.targetEnemy = enemies.find(u => u.name === "skeleton")
        targetEnemy.teleportTo(x + 160, y + 64)
        for (const enemy of enemies) enemy.frozen = true
        scene.hero.teleportTo(x - 80, y + 64)
        scene.view = undefined
        return { x: scene.hero.x, hp: targetEnemy.health }
    })
    const action = button("Abrir porta")
    await action.waitFor()
    const cdp = await ctx.newCDPSession(p)
    const points = []
    for (const side of ["move", "aim"]) {
        const r = await p.locator(".stick." + side).boundingBox()
        points.push({ id: points.length + 1, x: r.x + r.width * 0.8, y: r.y + r.height * 0.5 })
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points })
    }
    await p.waitForFunction(x => scene.hero.x > x && scene.hero.body.right >= door.bounds.x - 1 && scene.encounter.command.aimX > 0, initial.x)
    assert.ok(await p.evaluate(hp => door.available() && targetEnemy.health === hp, initial.hp))
    await shot("touch/dual")
    const r = await action.boundingBox()
    points.push({ id: 3, x: r.x + r.width / 2, y: r.y + r.height / 2 })
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points })
    await p.waitForFunction(() => door.open && scene.encounter.command.moveX > 0 && scene.encounter.command.aimX > 0)
    // Keep aiming but stop walking before crossing the target.
    points[0].x -= (await p.locator(".stick.move").boundingBox()).width * 0.3
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points })
    await p.waitForFunction(hp => targetEnemy.health < hp, initial.hp, { timeout: 15000 })
    t.diagnostic(JSON.stringify(await p.evaluate(({ x, hp }) => ({ moved: scene.hero.x - x, damage: hp - targetEnemy.health, open: door.open }), initial)))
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
    const link = await ctx.newPage()
    const response = await link.goto(url + "/index.html?origem=link#menu")
    assert.equal(link.url(), url + "/index.html?origem=link#menu")
    assert.equal(response.fromServiceWorker(), true)
    assert.equal(await response.text(), readFileSync("dist/index.html", "utf8"))
    assert.equal(await link.evaluate(async () => (await fetch("/style.css")).text()), readFileSync("dist/style.css", "utf8"))
    await link.close()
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
    const activated = await fresh.goto(url + "/?origem=link")
    assert.match(await activated.text(), /test release B/)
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

    // Reject writes inside the active worker after preparation, leaving network and reads intact.
    const removed = await fresh.evaluate(async hashes => {
        await caches.open("test-quota")
        const cache = await caches.open("grimfight-content-v1")
        return Promise.all(hashes.map(hash => cache.delete("/_grimfight/" + hash)))
    }, b.files.filter(f => ["index.html", "style.css"].includes(f.file)).map(f => f.hash))
    assert.deepEqual(removed, [true, true])
    await fresh.reload()
    await fresh.getByRole("button", { name: "Jogar" }).waitFor()
    await fresh.getByText(/Espaço insuficiente/).waitFor().catch(async error => {
        console.error(await fresh.locator("body").innerText())
        throw error
    })
    assert.match(await fresh.evaluate(async () => (await fetch("/style.css")).text()), /test release B/)
})
