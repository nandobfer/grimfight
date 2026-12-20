const { chromium } = require("playwright-core")
const fs = require("node:fs")
const phase = process.argv[2] ?? "after"
const dir = __dirname
async function capture() {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
    try {
        const p = await browser.newPage({ recordVideo: { dir: "/tmp/grim-video" } })
        const failures = [],
            requests = []
        p.on("pageerror", (e) => failures.push(e.message))
        p.on("console", (m) => {
            if (/missing (texture|frame)|texture.*not found/i.test(m.text())) failures.push(m.text())
        })
        p.on("response", (r) => {
            if (r.status() >= 400) failures.push(r.url())
        })
        p.on("request", (r) => {
            const path = new URL(r.url()).pathname
            if (path.startsWith("/assets/")) requests.push(path)
        })
        await p.goto(process.env.PREVIEW_URL ?? "http://127.0.0.1:5187", { timeout: 90000 })
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (s) => (window.scene = s))
        })
        for (const name of [/^Jogar$/, /Torre Infinita/, /Masmorra/i]) await p.getByRole("button", { name }).first().click()
        await p.waitForFunction(() => window.scene?.preparation, null, { timeout: 90000 })
        for (const [label, width] of [
            ["desktop", 1280],
            ["compact", 812],
        ]) {
            await p.setViewportSize({ width, height: width === 812 ? 375 : 720 })
            await p.waitForTimeout(900)
            await p.screenshot({ path: `${dir}/${phase}-${label}.png` })
            await p.evaluate(() => window.scene.addPlayerGold(8))
            await p.waitForTimeout(240)
            await p.screenshot({ path: `${dir}/${phase}-gold-${label}.png` })
            await p.waitForTimeout(900)
            await p.evaluate(() => {
                const s = window.scene
                s.particleBursts.burst("smoke", s.cameras.main.worldView.centerX, s.cameras.main.worldView.centerY, 25)
            })
            await p.screenshot({ path: `${dir}/${phase}-smoke-${label}.png` })
        }
        await p.context().close()
        await p.video().saveAs(`${dir}/${phase}.webm`)
        if (phase !== "before")
            for (const url of requests)
                if (Object.hasOwn(require("./removed.json"), "public" + url) || /^\/assets\/particles\/(?!rig\/)/.test(url))
                    failures.push(url)
        fs.writeFileSync(`${dir}/${phase}.json`, JSON.stringify({ requests, failures }, null, 2))
        if (failures.length) throw Error(failures.join("\n"))
    } finally {
        await browser.close()
    }
}
capture()
