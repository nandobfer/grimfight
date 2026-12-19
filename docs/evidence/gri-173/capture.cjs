const { chromium } = require("playwright-core")
const fs = require("node:fs")
const assert = require("node:assert/strict")
const themes = ["dark-dungeon", "infernal-throne", "frozen-cathedral", "forgotten-forest"]
const mode = process.argv[2] || "canvas"
const sizes = [
    [1280, 720],
    [390, 844],
    [360, 800],
    [844, 390],
]
process.chdir(__dirname)
async function open(browser, index, video = false) {
    const page = await browser.newPage({
        hasTouch: mode !== "webgl",
        viewport: { width: 1280, height: 720 },
        ...(video ? { recordVideo: { dir: ".", size: { width: 1280, height: 720 } } } : {}),
    })
    page.on("pageerror", (e) => console.error(e))
    page.setDefaultTimeout(90000)
    await page.addInitScript(() => {
        let n = 104
        Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
        Date.now = () => 1730000000000
    })
    await page.goto(process.env.PREVIEW_URL || "http://localhost:7613", { waitUntil: "domcontentloaded" })
    await page.evaluate(async () => {
        window.bus = (await import("/src/game/tools/EventBus.ts")).EventBus
        bus.on("game-ready", (s) => (window.s = s))
    })
    const steps = mode === "before" ? [/Nova Masmorra/i] : ["Jogar", "Torre Infinita", "Masmorra"]
    for (const name of steps) await page.getByRole("button", { name }).click()
    await page.locator("#arena-store").waitFor()
    await page.mouse.move(3, 3)
    await page.evaluate(async (index) => {
        Date.now = () => 1730000000000 + performance.now()
        if (index) {
            const { arenas } = await import("/src/game/systems/Arena/ArenaPresets.ts")
            await new Promise((resolve) => {
                bus.once("game-ready", () => resolve())
                s.applyArena(arenas[index], true)
            })
        } else {
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const p = s.grid.cellToCenter(0, 2)
            const unit = CharacterRegistry.create("ymir", s, "demo", p.x, p.y)
            s.playerTeam.add(unit)
            s.playerTeam.placeAt(unit, p)
            s.playerTeam.reset()
        }
    }, index)
    await page.waitForTimeout(700)
    assert.equal(await page.evaluate(() => !!s.game.renderer.gl), mode === "webgl")
    return page
}
async function capture(browser) {
    for (const i of mode === "before" ? [0] : [0, 1, 2])
        for (const theme of themes) {
            const p = await open(browser, i)
            await p.evaluate((theme) => s.applyArenaTheme({ theme, seed: 42 }), theme)
            const shot = async (suffix) => {
                await p.waitForTimeout(310)
                await p.screenshot({ path: `${mode}-${i}-${theme}-${suffix}.jpg`, quality: 91 })
            }
            if (i === 2)
                for (const preset of ["high", "low", "normal"]) {
                    await p.evaluate((q) => s.graphicsQuality.setPreset(q), preset)
                    if (preset !== "normal") await shot(preset)
                }
            for (const state of ["idle", "fight"]) {
                if (state === "fight") {
                    await p.evaluate(() => s.requestStartRound())
                    await p.waitForFunction(() => s.state === "fighting" && s.combatClock.nowMs > 450)
                }
                for (const [width, height] of mode === "canvas" ? sizes : [sizes[0]]) {
                    await p.setViewportSize({ width, height })
                    await shot(`${state}-${width}`)
                }
                await p.setViewportSize({ width: 1280, height: 720 })
            }
            await p.close()
        }
}
chromium.launch({ args: ["--enable-unsafe-swiftshader"] }).then(async (b) => {
    try {
        await capture(b)
    } finally {
        await b.close()
    }
})
