const { fillSeed } = require("./lobbyBrowser.cjs")
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")

test("WebGL: a interpolação da névoa coincide com a textura contínua nas duas emendas", async (t) => {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
    page.setDefaultTimeout(120000)
    await page.goto(process.env.PREVIEW_URL, { waitUntil: "domcontentloaded" })
    await page.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => (window.s = scene))
    })
    for (const name of [/^Jogar$/, /^Aventura$/, /Laherce/i]) await page.getByRole("button", { name }).click()
    await fillSeed(page, "42")
    await page.getByRole("button", { name: /Média/ }).click()
    await page.getByRole("button", { name: /Iniciar aventura/i }).click()
    await page.waitForFunction(() => window.s?.hero?.active && !s.loading)
    const samples = await page.evaluate(async () => {
        const { DungeonFog } = await import("/src/game/systems/Adventure/Dungeon/DungeonFog.ts")
        const { DungeonLayout } = await import("/src/game/systems/Adventure/Dungeon/DungeonGenerator.ts")
        const { DungeonGeometry } = await import("/src/game/systems/Adventure/Dungeon/DungeonGeometry.ts")
        const { DungeonVisibility } = await import("/src/game/systems/Adventure/Dungeon/DungeonVisibility.ts")
        const { gl } = s.game.renderer
        const center = 1024,
            view = { x: center - 480, y: center - 270, width: 960, height: 540 }
        // Isolate the real fog renderer from camera follow, moving actors and lighting.
        s.scene.pause()
        s.camera.stopFollow().setZoom(1).setScroll(view.x, view.y)
        s.fog.dispose()
        s.add.rectangle(center, center, 128, 128, 0xffffff).setDepth(11499)
        const map = new DungeonLayout(40, 40, 1)
        map.carve(1, 1, 38, 38)
        const sight = new DungeonVisibility(new DungeonGeometry(map))
        sight.floorMemory.fill(-1)
        sight.explored.fill(1)
        const render = async (wrap) => {
            const fog = new DungeonFog(s, sight, { recall() {} })
            sight.floorView.fill(0)
            if (wrap) {
                // Start with physical slot (0,0) at the future center, then scroll in both axes.
                fog.sync({ ...view, x: center + 64, y: center + 64 })
            }
            fog.sync(view)
            const patches = []
            for (const sign of [1, -1]) {
                for (let y = -16; y < 16; y++)
                    for (let x = -16; x < 16; x++) {
                        const col = center / 2 + x,
                            row = center / 2 + y
                        const index = ((row >> 5) * map.width + (col >> 5)) * 32 + (row & 31)
                        const bit = 1 << (col & 31)
                        if (sign * (x + y + 1) > 0) sight.floorView[index] |= bit
                        else sight.floorView[index] &= ~bit
                    }
                sight.revision++
                do {
                    fog.sync(view)
                } while (fog.pending)
                patches.push(
                    await new Promise((resolve) =>
                        s.game.events.once("postrender", () => {
                            const pixels = new Uint8Array(16 * 16 * 4)
                            gl.readPixels(472, gl.drawingBufferHeight - 278, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
                            resolve(Array.from(pixels.filter((_, i) => i % 4 === 0)))
                        }),
                    ),
                )
            }
            const parts = fog.images.filter((image) => image.visible).length
            fog.dispose()
            return { parts, patches }
        }
        return [await render(false), await render(true)]
    })
    const [plain, wrapped] = samples
    assert.deepEqual(
        samples.map((s) => s.parts),
        [1, 4],
    )
    for (const [i, ref] of plain.patches.entries()) {
        assert.ok(Math.min(...ref) < 30 && Math.max(...ref) > 230 && ref.some((v) => v > 40 && v < 210))
        const delta = Math.max(...ref.map((v, k) => Math.abs(v - wrapped.patches[i][k])))
        t.diagnostic(`diagonal ${i}: diferença máxima ${delta}`)
        assert.ok(delta <= 2, `emenda: diferença ${delta} no canal vermelho`)
    }
})
