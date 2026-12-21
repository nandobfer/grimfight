const { fillSeed } = require("./lobbyBrowser.cjs")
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
    for (const name of [/^Jogar$/, /^Aventura$/, /Laherce/i]) await p.getByRole("button", { name }).click()
    await fillSeed(p, "42")
    await p.getByRole("button", { name: /Média/ }).click()
    await p.getByRole("button", { name: /Iniciar aventura/i }).click()
    await p.waitForFunction(() => window.s?.hero?.active)
    await p.evaluate(() => {
        s.hero.teleportTo(848, 1920)
        s.view = undefined
        const other = (window.other = { x: 1008, y: 1920 }),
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
        await p.waitForFunction(() => s.sight.sources.size === 2 && !s.fog.pending)
        const state = await p.evaluate(() => [
            s.lighting.lamps.size,
            s.lighting.pipeline?.atlas?.slots.size,
            s.rig.sprites[0].pipeline.name,
            s.rig.sprites[0].texture.dataSource.length,
        ])
        assert.deepEqual(state, [2, 2, "AdventureLight2D", 1])
        const sample = (bits, x0 = 896, y = 1942) =>
            p.evaluate(
                ([bits, x0, y]) =>
                    new Promise((resolve) => {
                        window.flags = bits
                        s.events.once("postupdate", () =>
                            s.game.events.once("postrender", () => {
                                const { gl } = s.game.renderer,
                                    c = s.camera
                                resolve(
                                    [-30, 94, 12, 46].map((x) => {
                                        const z = c.matrix.transformPoint(x0 + x - c.scrollX, y - c.scrollY),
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
                [bits, x0, y],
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
        for (const [i, single] of [left, right, left, right].entries())
            for (let ch = 0; ch < 3; ch++) assert.ok(Math.abs(single[i][ch] - both[i][ch]) < 1, "vazamento " + i)
        assert.ok(both[2][0] > right[2][0] && both[3][2] > left[3][2], "relevos iluminados")
        if (preset === "high") {
            await p.evaluate(async () => {
                const renderer = s.game.renderer,
                    ext = renderer.gl.getExtension("WEBGL_lose_context")
                window.recovered = false
                renderer.once("restorewebgl", () => {
                    window.recovered = true
                })
                s.game.canvas.addEventListener("webglcontextlost", () => requestAnimationFrame(() => ext.restoreContext()), {
                    once: true,
                })
                ext.loseContext()
            })
            await p.waitForFunction(
                () =>
                    window.recovered &&
                    [...s.lighting.pipeline.atlas.slots.values()].every((slot) => slot.generation === slot.source.generation),
            )
            const restored = await sample(3)
            t.diagnostic(JSON.stringify({ restored }))
            assert.deepEqual(restored, both)
            await p.keyboard.press("e")
            await p.waitForFunction(() => s.geometry.doors.find((d) => d.bounds.x === 896 && d.bounds.y === 1856)?.open)
            const open = await sample(3)
            t.diagnostic(JSON.stringify({ open }))
            assert.ok(open[0][2] > both[0][2] + 1 && open[1][0] > both[1][0] + 1)
            if (dir) await p.screenshot({ path: `${dir}/open.png` })
            const [x, y] = await p.evaluate(() => {
                const m = s.geometry.map
                for (let row = 1; row < m.height - 1; row++)
                    for (let col = 1; col < m.width - 1; col++) {
                        if (m.free(col, row) || !m.free(col - 1, row) || !m.free(col + 1, row)) continue
                        const x = col * 64,
                            y = row * 64 + 32
                        s.hero.teleportTo(x - 32, y)
                        Object.assign(window.other, { x: x + 96, y })
                        s.view = undefined
                        return [x, y]
                    }
                throw Error("sem parede isolada")
            })
            await p.waitForFunction(
                ([x, y]) => !s.fog.pending && s.sight.sources.get(s.hero).x === x - 32 && s.camera.worldView.contains(x, y),
                [x, y],
            )
            const west = await sample(1, x, y),
                east = await sample(2, x, y),
                wall = await sample(3, x, y)
            t.diagnostic(JSON.stringify({ x, y, west, east, wall }))
            assert.deepEqual(west[2], wall[2])
            assert.deepEqual(east[3], wall[3])
            assert.ok(wall[2][0] > east[2][0] && wall[3][2] > west[3][2])
            if (dir) await p.screenshot({ path: `${dir}/wall.png` })
        }
    }
    assert.deepEqual(errors, [])
})
