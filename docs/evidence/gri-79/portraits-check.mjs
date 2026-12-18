// GRI-79 evidence (adapted from docs/evidence/gri-87/portraits-check.mjs): the avatar shows the rig portrait while a character plays its atlas and the
// legacy portrait after the debug menu switches it back to the legacy visual.
//
//   GF_URL=http://127.0.0.1:7172/ GF_OUT=<dir> node portraits-check.mjs
//
// 1. New run; the debug menu spawns Lucio and Iago, and a saved record with Lucio, Iago and
//    Rodolfo fills the record history (round 48 px avatars).
// 2. Captures the tooltip of a trait of Lucio (30 px avatars), the whole screen (shop, 2.5vw) and
//    the record history, and lists every portrait the page requested.
// 3. Debug menu: Lucio back to the legacy visual ("aplicar e recarregar"), "Continuar", same
//    captures. Then back to the atlas, so the browser profile ends as it started.
import { chromium } from "playwright"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7172/"
const OUT = process.env.GF_OUT ?? "."
mkdirSync(OUT, { recursive: true })

const problems = []
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
const page = await context.newPage()
const requested = new Map()
page.on("pageerror", (error) => problems.push(`pageerror: ${error}`))
page.on("response", (response) => {
    if (/\/portraits\//.test(response.url())) requested.set(response.url().replace(/^.*\/assets\//, ""), response.status())
    if (response.status() >= 400) problems.push(`HTTP ${response.status()} ${response.url()}`)
})

const record = {
    finishedAt: Date.now(),
    floor: 12,
    comp: ["lucio", "iago", "rodolfo"].map((name, index) => ({ name, id: `gri79-${name}`, level: index + 1, items: [] })),
    traits: [],
}

async function waitGame() {
    await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
    await sleep(2500)
}

async function openDebugMenu() {
    await closeMenus()
    // The menu may still be open (its toggle then has another label): open it only when it is closed.
    const open = page.getByRole("button", { name: "Open debug menu" })
    if (await open.isVisible()) await open.click()
    await page.getByLabel("lucio (SVG)").waitFor({ timeout: 30000 })
    await sleep(500)
}

async function closeMenus() {
    // An open MUI modal (the game menu drawer, the history dialog) hides the rest of the page from the
    // accessibility tree, so it is closed first.
    for (let attempt = 0; attempt < 5 && (await page.locator(".MuiModal-root:not(.MuiModal-hidden)").count()) > 0; attempt++) {
        await page.keyboard.press("Escape")
        await sleep(400)
    }
    for (let attempt = 0; attempt < 3 && !(await page.getByRole("button", { name: "Open debug menu" }).isVisible()); attempt++) {
        await page.keyboard.press("Escape")
        await sleep(300)
        // The debug menu (a Popper in a ClickAwayListener) closes on a click outside it.
        await page.evaluate(() => document.body.click())
        await sleep(400)
    }
}

async function spawn(names) {
    await openDebugMenu()
    const input = page.getByRole("combobox", { name: "character" })
    for (const name of names) {
        await input.click()
        await input.fill(name)
        await page.getByRole("option", { name, exact: true }).click()
        await input.locator("xpath=ancestor::form").getByRole("button", { name: "spawn" }).click()
        await sleep(500)
    }
    // The menu may stay open over the board; the screen capture then also shows the visual switches.
    await closeMenus()
    await sleep(800)
}

/** Hovers the traits until one tooltip lists Lucio (30 px avatars) and captures it. */
async function captureTraitTooltip(file) {
    const buttons = page.locator("button").filter({ has: page.locator(".MuiAvatar-square") })
    const count = await buttons.count()
    for (let index = 0; index < count; index++) {
        await buttons.nth(index).hover()
        await sleep(400)
        const tooltip = page.locator('[role="tooltip"]').filter({ has: page.locator('img[src*="portraits/lucio"]') })
        if (await tooltip.count()) {
            const list = await tooltip.first().evaluate((element) =>
                [...element.querySelectorAll('img[src*="portraits/"]')].map((img) => ({ src: img.getAttribute("src"), size: Math.round(img.getBoundingClientRect().width), loaded: img.complete && img.naturalWidth > 0 }))
            )
            await tooltip.first().screenshot({ path: join(OUT, file) })
            await page.mouse.move(800, 990)
            await sleep(300)
            return list
        }
    }
    problems.push(`no trait tooltip lists Lucio (${file})`)
    return []
}

/** Portrait images on screen (src and rendered size). */
const avatars = () =>
    page.evaluate(() =>
        [...document.querySelectorAll('img[src*="portraits/"]')]
            .filter((img) => img.getBoundingClientRect().width > 0)
            .map((img) => ({ src: img.getAttribute("src"), size: Math.round(img.getBoundingClientRect().width), loaded: img.complete && img.naturalWidth > 0 }))
    )

async function captureAround(selector, file) {
    const box = await page.evaluate((query) => {
        const rects = [...document.querySelectorAll(query)].map((element) => element.getBoundingClientRect()).filter((rect) => rect.width > 0)
        if (!rects.length) return null
        const left = Math.min(...rects.map((rect) => rect.left))
        const top = Math.min(...rects.map((rect) => rect.top))
        return { x: Math.max(0, left - 24), y: Math.max(0, top - 24), width: Math.max(...rects.map((rect) => rect.right)) - left + 48, height: Math.max(...rects.map((rect) => rect.bottom)) - top + 48 }
    }, selector)
    if (!box) {
        problems.push(`nothing to capture for ${file}`)
        return
    }
    await page.screenshot({ path: join(OUT, file), clip: box })
}

async function captureHistory(prefix) {
    await page.getByRole("button", { name: "Open menu" }).click()
    await page.getByRole("button", { name: "Histórico" }).click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    await sleep(800)
    const result = await avatars()
    await captureAround('[role="dialog"] img[src*="portraits/"]', `${prefix}-history.png`)
    await page.getByRole("button", { name: "Fechar histórico" }).click()
    await sleep(300)
    await closeMenus()
    return result
}

async function capture(prefix) {
    const hud = await captureTraitTooltip(`${prefix}-traits.png`)
    await page.screenshot({ path: join(OUT, `${prefix}-hud.png`) })
    const history = await captureHistory(prefix)
    return { hud, history }
}

async function switchLucio(useLegacy) {
    await openDebugMenu()
    const toggle = page.getByLabel("lucio (SVG)")
    if ((await toggle.isChecked()) !== useLegacy) await toggle.click()
    await Promise.all([page.waitForEvent("load", { timeout: 120000 }), page.getByRole("button", { name: "aplicar e recarregar" }).click()])
    await page.getByRole("button", { name: "Continuar" }).click()
    await waitGame()
}

await page.goto(URL)
await page.evaluate((value) => localStorage.setItem("gamerecords", JSON.stringify([value])), record)
await page.reload()
await page.getByRole("button", { name: "Nova Masmorra" }).click()
await waitGame()
await spawn(["lucio", "iago"])

const atlas = await capture("atlas")
await switchLucio(true)
const legacy = await capture("legacy")
const legacyChoice = await page.evaluate(() => localStorage.getItem("legacy-creature-visuals"))
await switchLucio(false)
const restored = await captureTraitTooltip("restored-traits.png")

const sources = (list) => [...new Set(list.map((avatar) => avatar.src))].sort()
const expect = (label, list, wanted) => {
    for (const src of wanted) if (!sources(list).includes(src)) problems.push(`${label}: ${src} not shown (got ${sources(list).join(", ")})`)
    for (const avatar of list) if (!avatar.loaded) problems.push(`${label}: ${avatar.src} did not load`)
}
expect("atlas hud", atlas.hud, ["assets/portraits/lucio-rig.webp"])
expect("atlas history", atlas.history, ["assets/portraits/lucio-rig.webp", "assets/portraits/iago-rig.webp", "assets/portraits/rodolfo.webp"])
expect("legacy hud", legacy.hud, ["assets/portraits/lucio.webp"])
expect("legacy history", legacy.history, ["assets/portraits/lucio.webp", "assets/portraits/iago-rig.webp", "assets/portraits/rodolfo.webp"])
if (sources(legacy.hud).includes("assets/portraits/lucio-rig.webp")) problems.push("legacy hud still shows lucio-rig.webp")
if (legacyChoice !== JSON.stringify(["lucio"])) problems.push(`legacy choice stored as ${legacyChoice}`)
expect("restored", restored, ["assets/portraits/lucio-rig.webp"])

const evidence = {
    url: URL,
    checkedAt: new Date().toISOString(),
    browser: `chromium ${browser.version()}`,
    atlas: { hud: atlas.hud, history: atlas.history },
    legacy: { choice: legacyChoice, hud: legacy.hud, history: legacy.history },
    restored,
    requested: Object.fromEntries([...requested].sort()),
    problems,
}
writeFileSync(join(OUT, "portraits-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
await browser.close()
console.log(problems.length ? `problems:\n- ${problems.join("\n- ")}` : "portraits check passed")
process.exit(problems.length ? 1 : 0)
