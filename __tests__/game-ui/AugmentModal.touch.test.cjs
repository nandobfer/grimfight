// Against pnpm dev-nolog, with playwright-core on NODE_PATH and its Chromium installed:
// pnpm exec node --test __tests__/game-ui/AugmentModal.touch.test.cjs
const assert = require("node:assert/strict")
const { test, before, after } = require("node:test")
const { chromium } = require("playwright-core")

let browser
before(async () => {
    browser = await chromium.launch()
})
after(async () => browser?.close())

for (const reroll of [true, false]) {
    test(`tapping the ${reroll ? "rerolled" : "original"} card applies the displayed augment`, async t => {
        const page = await browser.newPage({ hasTouch: true, viewport: reroll ? {width:390,height:844} : {width:844,height:390} })
        t.after(() => page.close())
        await page.goto(process.env.PREVIEW_URL ?? "http://localhost:8080")
        await page.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.once("game-ready", scene => { window.scene = scene })
        })
        for (const name of ['Jogar','Torre Infinita','Masmorra']) await page.getByRole('button', {name}).tap()
        await page.waitForFunction(() => !!window.scene, null, { timeout: 60000 })

        // Fix only the draws in this isolated page. The scene owns the offer and validates the pick.
        await page.evaluate(async () => {
            const { AugmentsRegistry } = await import("/src/game/systems/Augment/AugmentsRegistry.ts")
            const { AUGMENT_OFFER_FLOOR_INTERVAL } = await import("/src/game/systems/Run/RunProgression.ts")
            const original = AugmentsRegistry.create("colossus")
            const replacement = AugmentsRegistry.create("caster")
            AugmentsRegistry.randomList = () => [original, AugmentsRegistry.create("attacker"), AugmentsRegistry.create("critical")]
            AugmentsRegistry.random = () => replacement
            window.scene.floor = AUGMENT_OFFER_FLOOR_INTERVAL
            window.scene.handleAugmentsFloor()
        })

        const dialog = page.getByRole("dialog")
        const original = dialog.getByRole("button", { name: /^colossus\b/i })
        await original.waitFor()
        if (reroll) {
            await dialog.getByRole("button", { name: /^Trocar melhoria: colossus$/i }).tap()
            await original.waitFor({ state: "hidden" })
        }
        const expected = reroll ? "caster" : "colossus"
        await dialog.getByRole("button", { name: new RegExp(`^${expected}\\b`, "i") }).tap()
        const picked = await page.evaluate(() => Array.from(window.scene.playerTeam.augments, augment => augment.name))
        assert.deepEqual(picked, [expected])
        await dialog.waitFor({ state: "hidden" })
    })
}
