const fs = require("node:fs")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")

async function measure() {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
    try {
        const webgl = !!process.env.WEBGL
        const p = await browser.newPage({ hasTouch: !webgl, viewport: { width: 360, height: 800 } })
        p.setDefaultTimeout(90000)
        await p.goto(process.env.PREVIEW_URL)
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            const { arenas } = await import("/src/game/systems/Arena/ArenaPresets.ts")
            EventBus.on("game-ready", (s) => {
                window.s = s
                window.hud = s.preparation
            })
            window.change = (i) =>
                new Promise((resolve) => {
                    EventBus.once("game-ready", () => resolve(true))
                    s.applyArena(arenas[i], true)
                })
        })
        await p.getByRole("button", { name: /Nova Masmorra/i }).click()
        const ready = () => p.waitForFunction(() => window.hud && !hud.dirty && !hud.motion && hud.zones.some((z) => z.source === "store"))
        await ready()
        const results = []
        for (let i = 0; i < 3; i++) {
            if (i) await p.evaluate((i) => change(i), i)
            await ready()
            for (const { w, h } of [...JSON.parse(fs.readFileSync("v3.json")).sizes, { w: 640, h: 140 }]) {
                await p.setViewportSize({ width: w, height: h })
                await p.waitForFunction(([w, h]) => hud.layout.w === w && hud.layout.h === h, [w, h])
                await ready()
                if (h <= 200 && !i && !webgl) {
                    const frames = () => p.evaluate(() => [...hud.recruits.guests.values()].map(({ sprite }) => sprite.frame.name))
                    const initial = await frames()
                    await p.screenshot({ path: `paisagem-${h}.png` })
                    await p.waitForFunction((first) => [...hud.recruits.guests.values()].every(({ sprite }, j) => sprite.frame.name !== first[j]), initial)
                    await p.screenshot({ path: `paisagem-${h}-idle.png` })
                }
                const report = await p.evaluate(async () => {
                    await new Promise((resolve) => s.game.events.once("postrender", () => resolve(true)))
                    const l = hud.layout
                    const guests = [...hud.recruits.guests.values()]
                    const rect = (o) => {
                        const r = o.getBounds()
                        return [s.grid.worldToReact(r.left, r.top), s.grid.worldToReact(r.right, r.bottom)]
                    }
                    return {
                        webgl: !!s.game.renderer.gl,
                        cols: s.grid.cols,
                        w: l.w,
                        h: l.h,
                        zoom: l.zoom,
                        touch: [l.offers[0].w, l.offers[0].h],
                        targets: l.offers.map((r) => hud.targetAt(r.x + r.w / 2, r.y + r.h / 2)),
                        labels: guests.map((g) => [rect(g.name), rect(g.sub), rect(g.coin)]),
                        bell: rect(hud.fixtures.list.find((o) => o.texture?.key === "goldcoin")),
                    }
                })
                assert.equal(report.webgl, webgl)
                assert.equal(report.cols, [5, 7, 9][i])
                assert.equal(report.labels.length, 5)
                assert.deepEqual(report.targets, Array(5).fill("store"))
                for (const [a, b] of [report.bell, ...report.labels.flat()])
                    assert.ok(a.x >= 0 && a.y >= 0 && b.x <= w && b.y <= h, JSON.stringify({ w, h, a, b }))
                results.push(report)
            }
            console.log("Measured", results.length, "layouts")
        }
        fs.writeFileSync(
            `bounds-${webgl ? "webgl" : "canvas"}.json`,
            JSON.stringify(results, (_, v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v)),
        )
    } finally {
        await browser.close()
    }
}
measure().catch((e) => {
    console.error(e)
    process.exitCode = 1
})
