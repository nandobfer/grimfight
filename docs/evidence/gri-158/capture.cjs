const { chromium } = require("playwright-core")
const fs = require("node:fs")
const assert = require("node:assert/strict")
process.chdir(__dirname)
const mode = process.argv[2] || "canvas"
const desktop = { width: 1280, height: 720 }
const sizes = [desktop, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 360, height: 800 }]
const themes = [
    "dark-dungeon",
    "infernal-throne",
    "frozen-cathedral",
    "forgotten-forest",
    "necropolis",
    "celestial-temple",
    "abyssal-void",
    "dragons-lair",
]
async function capture(browser, index) {
    const video = mode === "video" || mode.startsWith("touch")
    const p = await browser.newPage({
        hasTouch: mode !== "webgl",
        viewport: desktop,
        ...(video ? { recordVideo: { dir: ".", size: desktop } } : {}),
    })
    p.setDefaultTimeout(60000)
    p.on("pageerror", console.error)
    await p.addInitScript(() => {
        let n = 104
        Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
        Date.now = () => 1730000000000
    })
    await p.goto(process.env.PREVIEW_URL || "http://127.0.0.1:7658", { waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        window.bus = (await import("/src/game/tools/EventBus.ts")).EventBus
        bus.on("game-ready", (scene) => (window.s = scene))
    })
    await p.getByRole("button", { name: /Nova Masmorra/i }).click()
    await p.locator("#arena-store").waitFor()
    await p.evaluate(async (i) => {
        Date.now = () => 1730000000000 + performance.now()
        if (i) {
            const { arenas } = await import("/src/game/systems/Arena/ArenaPresets.ts")
            await new Promise((resolve) => {
                bus.once("game-ready", () => resolve())
                s.applyArena(arenas[i], true)
            })
        } else {
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const pos = s.grid.cellToCenter(0, 2)
            const u = CharacterRegistry.create("ymir", s, "demo", pos.x, pos.y)
            s.playerTeam.add(u)
            s.playerTeam.placeAt(u, pos)
            s.playerTeam.reset()
        }
    }, index)
    await p.mouse.move(3, 3)
    const pause = (ms = 400) => p.waitForTimeout(ms)
    const shot = (name) => p.screenshot({ path: `${mode}-${index}-${name}.jpg`, quality: 91 })
    const apply = (theme = "dragons-lair", seed = 42) => p.evaluate((v) => s.applyArenaTheme(v), { theme, seed })
    await pause(700)
    assert.equal(await p.evaluate(() => !!s.game.renderer.gl), mode === "webgl")
    if (process.env.RIBS) {
        await apply()
        await pause()
        if (index === 2 && mode === 'canvas') await shot('dragons-lair')
        await p.evaluate(() => s.arenaRig.current.fx.sprites.forEach(({ sprite }) => sprite.setVisible(false)))
        await pause()
        await shot('static')
        return p.close()
    }
    if (mode === "edge") {
        await p.getByLabel("Open debug menu").click()
        await p.locator("#arena-theme").selectOption({ label: "Covil do Dragão" })
        await p.locator("#arena-seed").fill("42")
        await shot("debug")
        await p.getByRole("button", { name: "Aplicar arena" }).click()
        await p.waitForFunction(() => s.shopkeeper.texture.key === "dragons-lair")
        await pause(800)
        const { from, to } = await p.evaluate(() => {
            const unit = (window.edgeUnit = s.playerTeam.getChildren()[0])
            const dest = s.grid.cellToCenter(s.arena.grid.cols - 1, s.arena.grid.rows - 1)
            return { from: s.grid.worldToReact(unit.boardX, unit.boardY - 8), to: s.grid.worldToReact(dest.x, dest.y - 8) }
        })
        await p.mouse.move(from.x, from.y)
        await p.mouse.down()
        await p.mouse.move(to.x, to.y, { steps: 15 })
        await pause()
        await shot("drag")
        await p.mouse.up()
        await p.waitForFunction(
            () => {
                const { col, row } = s.grid.worldToCell(edgeUnit.boardX, edgeUnit.boardY)
                return col === s.arena.grid.cols - 1 && row === s.arena.grid.rows - 1
            },
            null,
            { timeout: 5000 },
        )
        await pause()
        await shot("drop")
        return p.close()
    }
    for (const theme of themes) {
        await apply(theme)
        await pause()
        if (mode === "canvas" && index === 2) await shot(theme)
    }
    await apply("dragons-lair", 73)
    await pause()
    await apply()
    await pause(850)
    if (index === 2 && !video) {
        // Let transient lights settle and use the same profile at both endpoints.
        await p.evaluate(() => {
            s.graphicsQuality.setPreset("low")
            s.graphicsQuality.setPreset("normal")
        })
        await pause(1000)
        const stats = await p.evaluate(async (themes) => {
            const count = () => ({
                rooms: s.textures.getTextureKeys().filter((k) => k.startsWith("room:")).length,
                textures: s.textures.getTextureKeys().length,
                animations: s.anims.anims.size,
                objects: s.children.length,
                sprites: s.children.list.filter((o) => o instanceof Phaser.GameObjects.Sprite).length,
                lights: s.lights.lights.length,
                timers: s.time._active.length + s.time._pendingInsertion.length,
                tweens: s.tweens.getTweens().length,
                listeners: s.events.eventNames().reduce((sum, key) => sum + s.events.listenerCount(key), 0),
                bus: bus.eventNames().reduce((sum, key) => sum + bus.listenerCount(key), 0),
            })
            const before = count(),
                times = []
            for (let i = 0; i < 24; i++) {
                s.graphicsQuality.setPreset(["low", "normal", "high"][i % 3])
                const theme = themes[i % themes.length]
                const start = performance.now()
                s.applyArenaTheme({ theme, seed: i })
                times.push({ theme, ms: performance.now() - start })
                if (count().rooms !== 1) throw Error("room leak")
            }
            s.applyArenaTheme({ theme: "dragons-lair", seed: 42 })
            s.graphicsQuality.setPreset("normal")
            const after = count(),
                samples = []
            const start = performance.now()
            s.applyArenaTheme({ theme: "dragons-lair", seed: 42 })
            const reapply = performance.now() - start
            for (const profile of ["low", "normal", "high"]) {
                s.graphicsQuality.setPreset(profile)
                const frame = () => new Promise((r) => requestAnimationFrame(r))
                let prev = await frame()
                const d = []
                for (let j = 0; j < 130; j++) {
                    const now = await frame()
                    if (j >= 10) d.push(now - prev)
                    prev = now
                }
                d.sort((a, b) => a - b)
                const mean = d.reduce((a, b) => a + b) / d.length
                samples.push({ profile, mean, fps: 1000 / mean, p95: d[113], p99: d[118] })
            }
            const gl = s.game.renderer.gl
            const ext = gl?.getExtension("WEBGL_debug_renderer_info")
            return {
                before,
                after,
                times,
                reapply,
                samples,
                dpr: devicePixelRatio,
                webgl: !!gl,
                renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl ? "WebGL" : "Canvas",
            }
        }, themes)
        fs.writeFileSync(`${mode}-metrics.json`, JSON.stringify(stats, null, 2))
        assert.deepEqual(stats.after, stats.before)
        for (const q of ["high", "low", "normal"]) {
            await p.evaluate((q) => s.graphicsQuality.setPreset(q), q)
            await pause()
            await shot(q)
        }
        await p.evaluate(() => s.arenaRig.current.fx.sprites.forEach(({ sprite }) => sprite.setVisible(false)))
        await pause()
        await shot("static")
        await apply("dragons-lair", 73)
        await apply()
    }
    if (video) {
        if (!index)
            await p.evaluate(async () => {
                const { ItemRegistry } = await import("/src/game/systems/Items/ItemRegistry.ts")
                s.playerTeam
                    .getChildren()
                    .slice(0, 2)
                    .forEach((u, i) => u.equipItem(ItemRegistry.create(i ? "vest" : "tear", s)))
            })
        await interactions(p, shot, pause, apply, index)
    }
    for (const state of ["idle", "fight"]) {
        if (state === "fight") {
            await p.evaluate(() => s.requestStartRound())
            await p.waitForFunction(() => s.state === "fighting" && s.combatClock.nowMs > 450)
            if (index === 2 && !video) {
                await p.evaluate(async () => {
                    const { Summon } = await import("/src/game/systems/Summon.ts")
                    const master = s.enemyTeam.getChildren()[0]
                    const archer = Summon.summon("skeleton_archer", master, { scale: 0.65 })
                    if (!archer) throw Error("missing summon")
                    archer.landAttack(s.playerTeam.getChildren()[0])
                })
                await pause(120)
                await shot("summon")
            }
        }
        if (video) {
            await pause(3200)
            continue
        }
        for (const size of mode === "canvas" ? sizes : [desktop]) {
            await p.setViewportSize(size)
            await pause()
            await shot(`${state}-${size.width}`)
        }
        await p.setViewportSize(desktop)
        await pause()
    }
    await p.close()
    if (video) await p.video().saveAs(`${mode}-${index}.webm`)
    if (video) await p.video().delete()
}

async function interactions(p, shot, pause, apply, index) {
    const mobile = mode.startsWith("touch")
    if (mobile) await p.setViewportSize(sizes[mode === "touch-wide" ? 2 : 1])
    await pause(750)
    const tap = async (point) => (mobile ? p.touchscreen.tap(point.x, point.y) : p.mouse.click(point.x, point.y))
    const point = (role) =>
        p.evaluate((role) => {
            const o = role === "chest" ? s.inventoryBag.bag : s[role]
            return s.grid.worldToReact(o.x, o.y)
        }, role)
    const measure = () =>
        p.evaluate(() => ({
            gold: s.playerGold,
            items: s.inventory.size,
            bench: s.playerTeam.bench.characters.length,
            open: s.inventoryBag.opened,
        }))
    const before = await measure()
    const cost = await p.evaluate(() => s.playerTeam.store.items[0].cost)
    const buy = p.locator("#arena-store button").first()
    if (mobile) await buy.tap()
    else await buy.click()
    await pause(700)
    const bought = await measure()
    assert.equal(bought.gold, before.gold - cost)
    await shot("buy")
    // A purchase can select the new character. Dismiss its sheet before tapping the chest behind it.
    const close = p.locator('button:visible:has([data-testid="CloseIcon"])').first()
    if (mobile && (await close.isVisible())) {
        await close.tap()
        await pause()
    }
    const session = await p.context().newCDPSession(p)
    const touch = (type, ...touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints })
    const deliveries = []
    for (const role of ["tavern", "shopkeeper"]) {
        const start = await p.evaluate(() => {
            const u = s.playerTeam.getChildren().find((u) => u.items.size)
            window.equipment = [...u.items][0]
            return s.grid.worldToReact(u.boardX, u.boardY - 8)
        })
        const end = await point(role)
        if (mobile) {
            await touch("touchStart", start)
            for (let i = 1; i <= 15; i++)
                await touch("touchMove", { x: start.x + ((end.x - start.x) * i) / 15, y: start.y + ((end.y - start.y) * i) / 15 })
        } else {
            await p.mouse.move(start.x, start.y)
            await p.mouse.down()
            await p.mouse.move(end.x, end.y, { steps: 15 })
        }
        await pause(650)
        await shot(role)
        assert.ok(await p.evaluate(() => s.shopkeeper.costText.text.startsWith("SELL") && s.shopkeeper.coinSprite.visible))
        const open = role === "shopkeeper"
        const initial = await measure()
        assert.equal(initial.open, open)
        await p.evaluate(() => {
            const b = s.inventoryBag
            if (s.inventory.has(equipment)) throw Error("Equipment already in bag")
            const audit = (window.audit = { id: equipment.id, price: s.shopkeeper.costText.text, deposits: 0, counts: [], states: [] })
            const observe = () => {
                const count = Number(b.badge.text)
                if (audit.counts.at(-1) !== count) audit.counts.push(count)
                if (audit.states.at(-1) !== b.opened) audit.states.push(b.opened)
            }
            const deposit = ({ item }) => {
                if (item === equipment) audit.deposits++
            }
            observe()
            bus.on("inventory-deposit", deposit)
            s.events.on("postupdate", observe)
            window.finishAudit = () => {
                observe()
                bus.off("inventory-deposit", deposit)
                s.events.off("postupdate", observe)
                const { x, y, visible } = equipment.sprite
                const slot = b.slotAt(x, y)
                return {
                    ...audit,
                    copies: [...s.inventory].filter((i) => i === equipment).length,
                    visible,
                    slot: slot?.item === equipment ? { category: slot.category, index: slot.index } : null,
                }
            }
            s.setManualGameSpeed(0.25)
        })
        if (mobile) await touch("touchEnd")
        else await p.mouse.up()
        await p.waitForFunction(
            () => {
                const f = s.inventoryBag.flying.get(equipment)
                return f?.image.visible && Math.hypot(f.x - f.image.x, f.y - f.image.y) > 25 && !equipment.sprite.visible
            },
            null,
            { timeout: 6000 },
        )
        await shot(role + "-deposit")
        await p.waitForFunction(() => !s.inventoryBag.flying.size)
        await p.evaluate(() => s.setManualGameSpeed(1))
        await pause(500)
        const audit = await p.evaluate(() => finishAudit())
        assert.deepEqual(audit.counts, [initial.items, initial.items + 1])
        assert.deepEqual(audit.states, [open])
        assert.equal(audit.deposits, 1)
        assert.equal(audit.copies, 1)
        assert.equal(audit.visible, open)
        assert.equal(!!audit.slot, open)
        deliveries.push({ role, ...audit })
        await shot(role + "-after")
        await tap(await point("chest"))
        await pause(500)
        assert.equal((await measure()).open, role === "tavern")
    }
    const after = await measure()
    assert.equal(after.items, bought.items + 2)
    assert.equal(after.bench, bought.bench + 1)
    assert.ok(after.gold > bought.gold)
    fs.writeFileSync(`${mode}-${index}-actions.json`, JSON.stringify({ before, cost, bought, after, deliveries }, null, 2))
    await apply("infernal-throne")
    await pause()
    await p.evaluate(() => {
        const b = s.inventoryBag
        for (const item of [...s.inventory].slice(0, 2)) b.flyToBag(item, b.deliveryPoint())
        s.applyArenaTheme({ theme: "dragons-lair", seed: 42 })
        if (b.flying.size !== 2) throw Error("deliveries")
    })
    await shot("flight")
    await pause(700)
    await tap(await point("chest"))
    await pause(500)
    await shot("open")
    await tap(await point("chest"))
    await pause(500)
    await p.waitForFunction(() => !s.inventoryBag.opened && s.inventoryBag.bag.frame.name === "chest-active0")
    await p.evaluate(() => {
        s.setManualGameSpeed(0.25)
        function inspect() {
            if (!["chest-active2", "chest-active3"].includes(s.inventoryBag.bag.frame.name)) return
            s.events.off("postupdate", inspect)
            s.sys.pause()
        }
        s.events.on("postupdate", inspect)
    })
    await tap(await point("chest"))
    await p.waitForFunction(() => s.sys.isPaused())
    await shot("partial")
    await p.evaluate(() => s.sys.resume())
    await pause(800)
    await tap(await point("chest"))
    await p.evaluate(() => s.setManualGameSpeed(1))
    if (mobile) {
        await p.setViewportSize(sizes[2])
        await pause(1000)
    }
    await session.detach()
}
chromium.launch({ args: ["--enable-unsafe-swiftshader"] }).then(async (b) => {
    try {
        for (const i of process.argv.slice(3).length ? process.argv.slice(3).map(Number) : [2, 0, 1]) await capture(b, i)
    } finally {
        await b.close()
    }
})
