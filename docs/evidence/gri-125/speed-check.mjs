// Playwright, same container and Vite server as combat-check.mjs.
import { chromium } from "playwright"
const browser = await chromium.launch({ args: ["--disable-webgl"] })
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(180000)
    await page.addInitScript(() => {
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.anims && this.textures) window.game = this
            },
        })
    })
    await page.goto("http://127.0.0.1:17425/")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const samples = await page.evaluate(async () => {
        game.loop.sleep()
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { Heal } = await import("/src/game/fx/Heal.ts")
        const { DruidMistFx } = await import("/src/game/fx/DruidMistFx.ts")
        const { RakeBiteFx } = await import("/src/game/fx/RakeBiteFx.ts")
        const s = game.scene.getScene("Game")
        const hero = CharacterRegistry.create("helyna", s, "timing")
        hero.body.reset(400, 380)
        const samples = []
        let time = performance.now()
        const dt = 1000 / 60
        const tick = () => game.step((time += dt), dt)
        for (const Fx of [Heal, DruidMistFx, RakeBiteFx]) {
            for (const mode of ["normal", "fast", "switch"]) {
                const fx = new Fx(hero)
                const clip = fx.texture.customData.clips.play
                const duration = (1000 * clip.count) / clip.fps
                let elapsed = 0, steps = 0
                s.setManualGameSpeed(mode === "fast" ? 2 : 1)
                while (fx.active && elapsed < duration * 2) {
                    if (steps === 3) {
                        const frame = fx.frame.name
                        game.scene.pause("Game")
                        for (let i = 0; i < 6; i++) tick()
                        if (fx.frame.name !== frame) throw Error("advanced while paused")
                        game.scene.resume("Game")
                        if (mode === "switch") s.setManualGameSpeed(2)
                    }
                    elapsed += dt * s.anims.globalTimeScale
                    steps++
                    tick()
                }
                if (fx.active || Math.abs(elapsed - duration) > 2 * dt + 1e-6) throw Error(`${Fx.name} ${mode}: ${elapsed}/${duration}`)
                samples.push({ effect: Fx.name, mode, steps, elapsed, duration })
            }
        }
        return samples
    })
    console.log(JSON.stringify(samples, null, 2))
} finally {
    await browser.close()
}
