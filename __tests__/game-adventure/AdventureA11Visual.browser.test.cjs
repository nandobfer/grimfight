const { test } = require("node:test")
const { chromium } = require("playwright-core")
const { party } = require("./economyBrowser.cjs")
const dir = process.env.ADVENTURE_SHOTS
const viewport = { width: 1024, height: 640 }
Object.assign(process.env, {
    WIDTH: "1024",
    HEIGHT: "640",
    DUNGEON_SIZE: "Pequena",
    DUNGEON_SEED: "42",
    PRESET: "low",
})

async function measure(t, p) {
    t.diagnostic(
        JSON.stringify(
            await p.evaluate(
                () =>
                    new Promise((resolve) => {
                        const frames = []
                        const record = (_, dt) => {
                            frames.push(dt)
                            if (frames.length < 120) return
                            s.events.off("postupdate", record)
                            resolve({
                                fps: 120000 / frames.reduce((a, b) => a + b),
                                p95: frames.sort((a, b) => a - b)[113],
                            })
                        }
                        s.events.on("postupdate", record)
                    }),
            ),
        ),
    )
}
for (const [theme, label] of [
    ["frozen-cathedral", "Catedral Congelada"],
    ["forgotten-forest", "Floresta Esquecida"],
    ["dark-dungeon", null],
]) {
    if (label)
        test("Torre " + theme, async (t) => {
            const b = await chromium.launch({ args: ["--disable-webgl"] })
            const p = await b.newPage({
                viewport,
                recordVideo: dir ? { dir: "/tmp", size: viewport } : undefined,
            })
            t.after(async () => {
                await p.close()
                if (dir) await p.video().saveAs(`${dir}/torre-${theme}.webm`)
                await b.close()
            })
            await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
            await p.addInitScript((theme) => {
                const configuration = {
                    mode: "infinite-tower",
                    arenaSizeId: "rectangular",
                    appearance: { theme, seed: 42 },
                }
                localStorage.progress = JSON.stringify({
                    floor: 1,
                    playerGold: 15,
                    playerLives: 6,
                    configuration,
                })
                localStorage.characters = JSON.stringify([
                    {
                        id: "maximus",
                        name: "maximus",
                        level: 1,
                        boardX: 0,
                        boardY: 0,
                        items: [],
                    },
                ])
            }, theme)
            await p.goto(process.env.PREVIEW_URL, { waitUntil: "domcontentloaded" })
            await p.evaluate(async () => {
                ;(await import("/src/game/tools/EventBus.ts")).EventBus.once("game-ready", (scene) => {
                    window.s = scene
                    s.graphicsQuality.setPreset("low")
                })
            })
            await p.getByRole("button", { name: "Continuar" }).click()
            await p.waitForFunction((theme) => window.s?.canPrepare() && s.appearance.theme === theme, theme, { timeout: 90000 })
            await measure(t, p)
        })
    test("Aventura " + theme, async (t) => {
        process.env.DUNGEON_THEME = label || ""
        const [p] = await party(t, "aventura-" + theme, false, "Maximus")
        await p.waitForFunction((theme) => s.settings.theme === theme, theme)
        await Promise.all([
            measure(t, p),
            (async () => {
                for (const key of ["d", "s", "a", "w"]) {
                    await p.keyboard.down(key)
                    await p.waitForTimeout(850)
                    await p.keyboard.up(key)
                }
            })(),
        ])
    })
}
