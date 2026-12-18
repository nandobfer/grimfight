// With Playwright installed externally, run against the Vite server with an empty FX manifest.
import assert from "node:assert/strict"
import { chromium } from "playwright"

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--enable-unsafe-swiftshader"] })
try {
    const page = await browser.newPage({ baseURL: process.env.GF_URL })
    const checkEmpty = async () => {
        await page.getByRole("tab", { name: "FX", selected: true }).waitFor()
        await page.getByText("Nenhum asset em FX.").waitFor()
        const back = page.getByRole("link", { name: "Voltar ao jogo" })
        await back.waitFor()
        assert.equal(await back.getAttribute("href"), "/")
        assert.equal(new URL(page.url()).pathname, "/preview/fx")
    }
    await page.goto("/preview/creature-arthas")
    await page.getByRole("heading", { name: "arthas", exact: true }).waitFor()
    await page.getByRole("tab", { name: "FX" }).click()
    await checkEmpty()
    await page.reload()
    await checkEmpty()
    await page.goBack()
    await page.getByRole("heading", { name: "arthas", exact: true }).waitFor()
    await page.goForward()
    await checkEmpty()
    await page.getByRole("link", { name: "Voltar ao jogo" }).click()
    await page.waitForURL("/")
} finally {
    await browser.close()
}
