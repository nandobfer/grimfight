const { chromium } = require("playwright-core")
const assert = require("node:assert/strict")
const fs = require("node:fs")

async function run() {
    const browser = await chromium.launch()
    try {
        const size = { width: 360, height: 800 }
        const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true, recordVideo: { dir: ".", size } })
        const p = await context.newPage()
        const results = []
        for (const resume of [false, true]) {
            await p.goto(process.env.PREVIEW_URL, { timeout: 90000 })
            await p.evaluate(async () => {
                const { EventBus } = await import("/src/game/tools/EventBus.ts")
                EventBus.once("game-ready", (s) => {
                    window.s = s
                    window.hud = s.preparation
                    window.offers = () => [...hud.recruits.guests.values()]
                    window.state = () => ({ ids: s.playerTeam.store.items.map((o) => o.character.id), gold: s.playerGold })
                    window.first = offers()
                    window.initial = state()
                })
            })
            await p
                .getByRole("button", { name: resume ? /Continuar/i : /Nova Masmorra/i })
                .first()
                .tap()
            await p.waitForFunction(() => window.hud && !hud.motion && !hud.dirty && hud.zones.some((z) => z.source === "store"), null, {
                timeout: 90000,
            })
            const elapsed = await p.evaluate(async () => {
                const t = performance.now()
                let frames = 0
                while (performance.now() - t < 30000) {
                    await new Promise(requestAnimationFrame)
                    frames++
                    if (
                        hud.motion ||
                        offers().length !== 5 ||
                        offers().some((g, i) => g !== first[i] || !g.name.visible || !g.sub.visible || !g.sprite.active || !g.sprite.anims.isPlaying)
                    )
                        throw Error("repeated entrance or missing labels")
                }
                return { ms: performance.now() - t, frames, initial, final: state() }
            })
            assert.deepEqual(elapsed.initial, elapsed.final)
            if (resume) assert.deepEqual(elapsed.initial, results[0].initial)
            results.push(elapsed)
            const point = await p.evaluate(() => {
                const r = hud.zones.find((z) => z.source === "store").rect
                return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
            })
            await p.touchscreen.tap(point.x, point.y)
            await p.waitForTimeout(600)
            await p.keyboard.press("Escape")
        }
        fs.writeFileSync("abertura.json", JSON.stringify(results, null, 2))
        await context.close()
        await p.video().saveAs("abertura.webm")
        await p.video().delete()
    } finally {
        await browser.close()
    }
}
run().catch((e) => {
    console.error(e)
    process.exitCode = 1
})
