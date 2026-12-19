const { chromium } = require("playwright-core")
const { benchmark } = require("../gri-109/capture.cjs")
const fs = require("node:fs")
const assert = require("node:assert/strict")
const sharp = require("sharp")
const webgl = process.argv.includes("--webgl"),
  bench = process.argv.includes("--bench"),
  video = process.argv.includes("--video")
const renderer = webgl ? "webgl" : "canvas"
const cathedral = "frozen-cathedral",
  themes = ["dark-dungeon", "infernal-throne", cathedral]
const sizes = [
  [360, 800],
  [390, 844],
  [844, 390],
  [1280, 720],
]

async function open(browser, index) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    hasTouch: !webgl && !bench,
    ...(video ? { recordVideo: { dir: ".", size: { width: 1280, height: 720 } } } : {}),
  })
  page.setDefaultTimeout(90000)
  page.on("pageerror", (error) => console.error(error.message))
  await page.addInitScript(() => {
    let n = 104
    Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
    Date.now = () => 1730000000000
  })
  await page.goto(process.env.PREVIEW_URL || "http://localhost:7513", { waitUntil: "domcontentloaded" })
  await page.evaluate(async () => {
    window.bus = (await import("/src/game/tools/EventBus.ts")).EventBus
    bus.on("game-ready", (scene) => (window.s = scene))
  })
  await page.getByRole("button", { name: /Nova Masmorra/i }).click()
  await page.locator("#arena-store").waitFor()
  await page.mouse.move(4, 4)
  await page.evaluate(
    async ({ index, bench, webgl }) => {
      if (!!s.game.renderer.gl !== webgl) throw Error("Renderer")
      if (!bench) Date.now = () => 1730000000000 + performance.now()
      if (index) {
        const { arenas } = await import("/src/game/systems/Arena/ArenaPresets.ts")
        await new Promise((resolve) => {
          bus.once("game-ready", (scene) => {
            if (bench) scene.events.once("create", () => scene.sys.pause())
            resolve()
          })
          s.applyArena(arenas[index], true)
        })
      } else {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { x, y } = s.grid.cellToCenter(0, 2)
        const ymir = CharacterRegistry.create("ymir", s, "demo-ymir", x, y)
        s.playerTeam.add(ymir)
        s.playerTeam.placeAt(ymir, { x, y })
        s.playerTeam.reset()
      }
    },
    { index, bench, webgl },
  )
  return page
}

async function capture(browser, index, theme) {
  const page = await open(browser, index)
  const name = `${index}-${renderer}-${theme}`
  if (video) await page.waitForTimeout(900)
  const ms = await page.evaluate((theme) => {
    const start = performance.now()
    s.applyArenaTheme({ theme, seed: 42 })
    return performance.now() - start
  }, theme)
  if (bench) {
    const result = await benchmark(page, theme, [cathedral, ...themes.slice(0, 2)])
    await page.close()
    return { ms, ...result }
  }
  const shot = async (label) => {
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${name}-${label}.jpg`, quality: 93 })
  }
  if (video) {
    await page.waitForTimeout(3100)
    await page.evaluate(() => s.requestStartRound())
    await page.waitForTimeout(6000)
    const movie = page.video()
    await page.close()
    fs.renameSync(await movie.path(), `${name}.webm`)
    return
  }
  if (theme === cathedral) {
    for (const p of ["low", "high", "normal"]) {
      await page.evaluate((p) => s.graphicsQuality.setPreset(p), p)
      if (p !== "normal") await shot(p)
    }
  }
  for (const state of ["idle", "fight"]) {
    if (state === "fight") {
      await page.evaluate(() => s.requestStartRound())
      if (webgl) {
        await page.waitForFunction(() => s.state === 'fighting' && s.combatClock.nowMs >= 1100)
        await page.evaluate(async () => {
          // TweenManager reads Date.now. Keep SwiftShader's slow frames from skipping the ring.
          const rendered = () => new Promise(resolve => s.game.events.once('postrender', resolve))
          const { iceVisuals } = await import('/src/game/fx/visual/EffectVisualRegistry.ts')
          const ymir = s.playerTeam.getChildren().find(u => u.name === 'ymir' && u.active)
          let now = Date.now()
          Date.now = () => now
          await rendered()
          const existing = new Set(s.perRoundFx.getChildren())
          ymir.castAbility()
          const ring = s.perRoundFx.getChildren().find(o => !existing.has(o) && o.texture?.key === iceVisuals.freezingNova.textureKey)
          if (!ring) throw Error('Nova de Ymir ausente')
          const minWidth = s.arena.width / 2
          for (let i = 0; i < 30 && ring.displayWidth < minWidth; i++) {
            now += 1000 / 60
            await rendered()
          }
          if (!ring.active || !ring.visible || ring.alpha <= 0 || ring.displayWidth < minWidth) throw Error('Nova de Ymir sem expansão visível')
          s.sys.pause()
        })
      } else {
        await page.waitForTimeout(1550)
        await page.evaluate(async () => {
          const ymir = s.playerTeam.getChildren().find((u) => u.name === "ymir")
          ymir.castAbility()
          await new Promise((resolve) => s.time.delayedCall(140, resolve))
        })
      }
      await page.evaluate(() => {
        if (s.state !== "fighting") throw Error("fight")
        s.sys.pause()
      })
    }
    await shot(state)
    if (index === 0 && theme === cathedral && state === 'idle' && !webgl) {
      await sharp(`${name}-idle.jpg`).extract({left:345,top:70,width:590,height:247}).resize(1180).webp({quality:96}).toFile('detail.webp')
    }
    if (theme === cathedral && !webgl) {
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height })
        if (width !== 1280) await shot(`${state}-${width}`)
      }
      await page.waitForTimeout(300)
    }
  }
  await page.close()
}

async function run() {
  const browser = await chromium.launch({ args: [webgl ? "--enable-unsafe-swiftshader" : "--disable-webgl"] })
  try {
    for (const index of bench ? [1] : [0, 1, 2]) {
      const results = {}
      for (const theme of video || (webgl && !bench) ? [cathedral] : themes) {
        console.log(index, renderer, theme)
        results[theme] = await capture(browser, index, theme)
        if (bench) {
          assert.deepEqual(results[theme].combat, results[themes[0]].combat)
          assert.deepEqual(results[theme].units, results[themes[0]].units)
          console.log(results[theme].frame)
        }
      }
      if (bench) fs.writeFileSync(`bench-${renderer}.json`, JSON.stringify(results, null, 2) + "\n")
      else if (!video && !webgl)
        for (const state of ["idle", "fight"]) {
          const layers = await Promise.all(
            themes.map(async (theme, i) => ({
              left: i * 720,
              top: 0,
              input: await sharp(`${index}-canvas-${theme}-${state}.jpg`)
                .extract({ left: 280, top: 0, width: 720, height: 720 })
                .png()
                .toBuffer(),
            })),
          )
          await sharp({ create: { width: 2160, height: 720, channels: 3, background: "black" } })
            .composite(layers)
            .webp({ quality: 95 })
            .toFile(`${index}-${state}.webp`)
        }
    }
  } finally {
    await browser.close()
  }
}
run()
