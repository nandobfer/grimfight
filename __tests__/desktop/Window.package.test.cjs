// Window of the real package. Linux with a window manager and xdotool: see docs/desktop.md.
// The keys are real ones: those sent through the debugging port never reach the shell.
const assert = require("node:assert/strict")
const { execFileSync } = require("node:child_process")
const { readFileSync, rmSync } = require("node:fs")
const { join } = require("node:path")
const { test } = require("node:test")
const { open, newProfile } = require("./packagedApp.cjs")

const shots = process.env.DESKTOP_SHOTS
const press = (key) => execFileSync("xdotool", ["key", "--clearmodifiers", key])
const size = (page) => page.evaluate(() => [innerWidth, innerHeight].map((n) => Math.round(n * devicePixelRatio)))
const screenSize = (page) => page.evaluate(() => [screen.width, screen.height])
const fullscreen = (page, on) => page.getByRole("button", { name: on ? "Modo janela" : "Tela cheia", exact: true }).waitFor()

test("opens full screen, toggles by keyboard and menu, and remembers the window", async (t) => {
    const data = newProfile()
    let game = await open(data)
    t.after(async () => {
        await game.kill()
        rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    })
    let { page } = game
    const state = () => JSON.parse(readFileSync(join(data, "settings/window.json"), "utf8"))
    const settled = (expected) => page.waitForFunction(([w, h]) => Math.abs(innerWidth * devicePixelRatio - w) <= 3 && Math.abs(innerHeight * devicePixelRatio - h) <= 3, expected)
    const quit = async () => {
        press("ctrl+q")
        assert.equal(await game.exit, 0)
    }

    await fullscreen(page, true)
    const whole = await screenSize(page)
    await settled(whole)
    // Beyond 1080p the page is enlarged, so the game never sees a bigger layout.
    assert.ok(await page.evaluate(() => innerHeight <= 1081 || innerWidth <= 1921))
    // The canvas covers the screen and nothing spills out of it.
    assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight]), [true, true])
    if (shots) await page.screenshot({ path: join(shots, `tela-${whole.join("x")}.jpg`), type: "jpeg", quality: 80 })
    t.diagnostic("Screen " + whole.join("x"))

    press("F11")
    await fullscreen(page, false)
    // A 1280×800 window with its title bar does not fit a 1280×800 screen: the system shrinks it.
    if (whole[0] > 1280) await settled([1280, 800])
    if (shots) await page.screenshot({ path: join(shots, `janela-${whole.join("x")}.jpg`), type: "jpeg", quality: 80 })
    press("alt+Return")
    await fullscreen(page, true)
    await settled(whole)
    await page.getByRole("button", { name: "Modo janela" }).click()
    await fullscreen(page, false)
    if (whole[0] > 1280) await settled([1280, 800])
    const windowed = await size(page)
    // Browser shortcuts would lose the run or break the layout.
    await page.evaluate(() => (window.alive = true))
    for (const key of ["ctrl+r", "F5", "ctrl+shift+i", "ctrl+equal", "Escape"]) press(key)
    await page.waitForTimeout(500)
    assert.equal(await page.evaluate(() => window.alive), true)
    assert.deepEqual(await size(page), windowed)
    await quit()
    const saved = state()
    assert.equal(saved.fullscreen, false)

    game = await open(data)
    page = game.page
    await fullscreen(page, false)
    await settled(windowed)
    await quit()
    assert.deepEqual([state().bounds.width, state().bounds.height], [saved.bounds.width, saved.bounds.height])
})
