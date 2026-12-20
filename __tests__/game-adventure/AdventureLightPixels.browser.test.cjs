const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const fs = require("node:fs")

test("Light2D: cada lado da porta recebe somente a própria fonte até a abertura", async (t) => {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
    t.after(() => browser.close())
    const p = await browser.newPage({ viewport: { width: 960, height: 540 } })
    p.setDefaultTimeout(180000)
    const errors = []
    p.on("pageerror", (e) => {
        console.error(e)
        errors.push(e.message)
    })
    p.on("console", (m) => {
        if (m.type() === "error" || m.text().includes("simplificada")) console.error(m.text().slice(0, 512))
    })
    await p.goto(process.env.PREVIEW_URL, { waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => (window.s = scene))
    })
    for (const name of [/^Jogar$/, /^Aventura$/, /Laherce/i, /Média/]) await p.getByRole("button", { name }).click()
    await p.getByLabel("Seed", { exact: true }).fill("42")
    await p.getByRole("button", { name: /Iniciar aventura/i }).click()
    await p.waitForFunction(() => window.s?.hero?.active)
    await p.evaluate(() => {
        s.hero.teleportTo(848, 1920)
        s.view = undefined
        const other = { x: 1008, y: 1920 },
            update = s.sight.update.bind(s.sight)
        s.sight.update = () => update(s.hero, [s.hero, other])
        window.flags = 3
        s.events.on("postupdate", () => {
            const left = s.lighting.lamps.get(s.hero),
                right = s.lighting.lamps.get(other)
            if (left && right) {
                left.setColor(0xff0000)
                right.setColor(0x0000ff)
                left.intensity = flags & 1 ? 4 : 0
                right.intensity = flags & 2 ? 4 : 0
            }
        })
    })
    const dir = process.env.ADVENTURE_SHOTS
    for (const preset of ["normal", "high"]) {
        await p.evaluate((q) => s.graphicsQuality.setPreset(q), preset)
        await p.waitForFunction(() => s.sight.sources.size === 2 && s.fog.remaining <= 0)
        const state = await p.evaluate(() => [
            s.lighting.lamps.size,
            s.lighting.pipeline?.atlas?.slots.size,
            s.rig.sprites[0].pipeline.name,
            s.rig.sprites[0].texture.dataSource.length,
        ])
        assert.deepEqual(state, [2, 2, "AdventureLight2D", 1])
        const sample = (bits) =>
            p.evaluate(
                (bits) =>
                    new Promise((resolve) => {
                        window.flags = bits
                        s.events.once("postupdate", () =>
                            s.game.events.once("postrender", () => {
                                const { gl } = s.game.renderer,
                                    c = s.camera
                                resolve(
                                    [866, 990].map((x) => {
                                        const z = c.matrix.transformPoint(x - c.scrollX, 1942 - c.scrollY),
                                            buf = new Uint8Array(8 * 8 * 4)
                                        gl.readPixels(
                                            Math.round(z.x),
                                            gl.drawingBufferHeight - Math.round(z.y),
                                            8,
                                            8,
                                            gl.RGBA,
                                            gl.UNSIGNED_BYTE,
                                            buf,
                                        )
                                        return [0, 1, 2].map((i) => buf.filter((_, k) => k % 4 === i).reduce((a, b) => a + b, 0) / 64)
                                    }),
                                )
                            }),
                        )
                    }),
                bits,
            )
        const left = await sample(1),
            right = await sample(2),
            both = await sample(3)
        t.diagnostic(JSON.stringify({ preset, left, right, both }))
        if (dir) {
            fs.mkdirSync(dir, { recursive: true })
            await p.screenshot({ path: `${dir}/closed-${preset}.png` })
        }
        assert.ok(both[0][0] > right[0][0] + 4 && both[1][2] > left[1][2] + 4, "as duas fontes precisam iluminar seu lado")
        for (const [i, single] of [left, right].entries())
            for (let ch = 0; ch < 3; ch++) assert.ok(Math.abs(single[i][ch] - both[i][ch]) < 1, "vazamento " + i)
        if (preset === "high") {
            await p.keyboard.press("e")
            await p.waitForFunction(() => s.geometry.doors.find((d) => d.bounds.x === 896 && d.bounds.y === 1856)?.open)
            const open = await sample(3)
            t.diagnostic(JSON.stringify({ open }))
            assert.ok(open[0][2] > both[0][2] + 1 && open[1][0] > both[1][0] + 1)
            if (dir) await p.screenshot({ path: `${dir}/open.png` })
        }
    }
    assert.deepEqual(errors, [])
})
