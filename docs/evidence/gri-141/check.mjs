import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
import { interrupt } from "./interrupt.mjs"
const browser = await chromium.launch({ args: ["--disable-webgl"] })
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(240000)
    await page.addInitScript(() => {
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.anims && this.textures) window.game = this
            },
        })
    })
    await page.goto("http://127.0.0.1:17841")
    await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((b) => b.click())
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const results = await interrupt(page)
    console.log(results)
    writeFileSync("interrupt.json", JSON.stringify(results))
} finally {
    await browser.close()
}
