const { fillSeed } = require("./lobbyBrowser.cjs")
const { chromium } = require("playwright-core")
const fs = require("node:fs")
const route = [
    [606, 1952],
    [606, 1890],
    [660, 1914],
    [848, 1914],
    [848, 1950],
    [1000, 1920],
    [1200, 1920],
    [800, 1920],
    [606, 1920],
    [480, 1952],
]
const viewport = { width: 960, height: 540 }
async function run(profile, record) {
    const dir = process.env.ADVENTURE_SHOTS
    fs.mkdirSync(dir, { recursive: true })
    const browser = await chromium.launch({ args: [profile === "canvas" ? "--disable-webgl" : "--enable-unsafe-swiftshader"] })
    try {
        const p = await browser.newPage({ viewport, recordVideo: record ? { dir: "/tmp", size: viewport } : undefined })
        p.setDefaultTimeout(90000)
        p.on("pageerror", console.error)
        p.on("console", (m) => {
            if (m.type() === "error") console.error(m.text().slice(0, 400))
        })
        await p.goto(process.env.PREVIEW_URL, { waitUntil: "domcontentloaded" })
        await p.evaluate(async (profile) => {
            localStorage.setItem("graphics-preset", profile === "canvas" ? "normal" : profile)
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (s) => {
                window.s = s
                s.graphicsQuality.setPreset(profile === 'canvas' ? 'normal' : profile)
            })
        }, profile)
        for (const name of [/^Jogar$/, /^Aventura$/, /Laherce/i]) await p.getByRole("button", { name }).click()
        await fillSeed(p, "42")
        await p.getByRole("button", { name: /Média/ }).click()
        await p.getByRole("button", { name: /Iniciar aventura/i }).click()
        await p.waitForFunction(() => window.s?.hero?.active && !s.loading && s.combatClock.nowMs > 0)
        if (await p.evaluate(() => !!s.game.renderer.gl) !== (profile !== 'canvas')) throw Error('renderizador incorreto')
        const data = await p.evaluate(async (route) => {
            const h = s.hero,
                times = [],
                positions = [],
                costs = {}
            let last = performance.now(),
                index = 0
            for (const [o, key, name] of [
                [s.sight, "update", "vision"],
                [s.fog, "sync", "fog"],
                [s.lighting, "sync", "lighting"],
            ]) {
                const fn = o[key]
                costs[name] = 0
                o[key] = function (...args) {
                    const t = performance.now()
                    const r = fn.apply(this, args)
                    costs[name] += performance.now() - t
                    return r
                }
            }
            const sample = s.controls.sample.bind(s.controls)
            s.controls.sample = (...a) => {
                sample(...a)
                const c = s.encounter.command
                if (!c || !route[index]) return
                const [x, y] = route[index],
                    d = Math.hypot(x - h.x, y - h.y)
                c.moveX = (x - h.x) / Math.max(22, d)
                c.moveY = (y - h.y) / Math.max(22, d)
                if (index >= 5 && s.geometry.interaction.near) c.interaction = "key"
                if (d < 16) {
                    positions.push([h.x, h.y])
                    index++
                }
            }
            await new Promise((resolve, reject) => {
                const start = last
                s.events.on("postupdate", () => {
                    const now = performance.now()
                    times.push(now - last)
                    last = now
                    if (index === route.length) resolve()
                    if (now - start > 900000 || !h.active) reject(Error(JSON.stringify([index, h.x, h.y, s.layout.room("entrada")])))
                })
            })
            times.sort((a, b) => a - b)
            const mean = times.reduce((a, b) => a + b) / times.length
            return {
                route,
                positions,
                mean,
                fps: 1000 / mean,
                percentiles: [0.5, 0.95, 0.99].map((q) => times[Math.floor(times.length * q)]),
                frames: times.length,
                costs,
                renderer: s.game.renderer.type,
                lights: s.lights.lights.length,
                textures: s.textures.getTextureKeys().length,
                objects: s.children.list.length,
                regions: s.rig.chunks.size,
            }
        }, route)
        console.log(profile, data)
        await p.screenshot({ path: `${dir}/${profile}.jpg` })
        await p.close()
        if (record) await p.video().saveAs(`${dir}/${profile}.webm`)
        else fs.writeFileSync(`${dir}/${profile}.json`, JSON.stringify(data, null, 2))
    } finally {
        await browser.close()
    }
}
;(async () => {
    for (const preset of process.argv.slice(2)) {
        await run(preset, false)
        await run(preset, true)
    }
})()
