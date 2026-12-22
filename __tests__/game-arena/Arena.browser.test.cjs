// Against pnpm dev-nolog with playwright-core on NODE_PATH:
// pnpm exec node --test __tests__/game-arena/Arena.browser.test.cjs
const { test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")

let browser
before(async () => {
    browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
})
after(async () => browser?.close())

async function start(t, controlledPreset = -1, hasTouch = true, setup) {
    const context = await browser.newContext({ hasTouch, viewport: { width: 1280, height: 720 } })
    // Cold Vite module loads and software WebGL can exceed Playwright's default on shared runners.
    context.setDefaultNavigationTimeout(90000)
    const page = await context.newPage()
    page.on("pageerror", (error) => t.diagnostic(error.stack))
    t.after(() => context.close())
    if (setup) await setup(page)
    await page.addInitScript(() => {
        let n = 104
        Date.now = () => 1730000000000
        Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
    })
    await page.goto(process.env.PREVIEW_URL ?? "http://localhost:8080")
    await page.evaluate(async (controlledPreset) => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        const { arenas } = await import("/src/game/systems/Arena/ArenaPresets.ts")
        window.bus = EventBus
        window.presets = arenas
        EventBus.on("game-ready", (scene) => {
            window.scene = scene
            // Stop before the first idle tick: a variable number of idle steps changes
            // the physics accumulator and attack animation phases before combat.
            if (scene.arena.definition === arenas[controlledPreset]) scene.events.once("create", () => scene.sys.pause())
        })
        window.switchArena = (index, demo = false) =>
            new Promise((resolve, reject) => {
                const timeout = setTimeout(() => reject(Error(`Arena ${index} did not restart`)), 15000)
                EventBus.once("game-ready", () => { clearTimeout(timeout); resolve(true) })
                scene.applyArena(arenas[index] ?? null, demo)
            })
    }, controlledPreset)
    await page.getByRole('button', {name:'Jogar'}).click()
    await page.getByRole('button', {name:'Torre Infinita'}).click()
    const startButton = page.getByRole("button", { name: /Masmorra/i })
    await startButton.waitFor()
    if (hasTouch && setup) await startButton.tap()
    else await startButton.click()
    await page.waitForFunction(()=>window.scene?.preparation, null, { timeout: 90000 })
    return page
}

for (const webgl of [false, true]) {
    test(`new game bypasses obsolete dungeon files (webgl=${webgl})`, async t => {
        const errors = [], requests = []
        const page = await start(t, -1, !webgl, async page => {
            page.on('pageerror', error => errors.push(error.message))
            await page.route('**/assets/arenas/dark-dungeon.*', async route => {
                const url = new URL(route.request().url())
                requests.push(url)
                if (url.searchParams.get('v')) return route.continue()
                // Simulate a cached pre-interactives atlas without relying on git history in CI.
                if (url.pathname.endsWith('.json')) {
                    const response = await route.fetch()
                    const json = await response.json()
                    delete json.frames['shop-base']
                    return route.fulfill({ response, json })
                }
                return route.continue()
            })
        })
        assert.deepEqual(errors, [])
        assert.equal(requests.length, 2)
        const version = requests[0].searchParams.get('v')
        assert.ok(version && requests.every(u => u.searchParams.get('v') === version))
        assert.ok(await page.evaluate(async webgl => {
            if (!!scene.game.renderer.gl !== webgl || !scene.canPrepare() || !scene.playerTeam.getLength()) return false
            const preview = document.createElement('canvas')
            preview.width = preview.height = 48
            const ctx = preview.getContext('2d')
            await new Promise(resolve => scene.game.events.once('postrender', () => {
                ctx.drawImage(scene.game.canvas, 0, 0, 48, 48)
                resolve()
            }))
            return ctx.getImageData(0, 0, 48, 48).data.some((v, i) => i % 4 !== 3 && v > 18)
        }, webgl))
        await page.mouse.click(...await page.evaluate(()=>scene.preparation.controlCenter("fight")))
        await page.waitForFunction(() => scene.state === 'fighting')
        assert.deepEqual(errors, [])
    })

    test(`no fixed flames or lights on scene rebuilds (webgl=${webgl})`, async t => {
        const page = await start(t, -1, !webgl)
        assert.equal(await page.evaluate(() => !!scene.game.renderer.gl), webgl)
        // Keep the starter team: no signature lights or combat effects in preparation.
        for (const index of [0, 1, 2, -1]) {
            if (index > 0) {
                await page.getByLabel('Open debug menu').click()
                await page.locator('#arena-size').selectOption(String(index))
                await page.getByRole('button', {name:'Aplicar arena'}).click()
                await page.waitForFunction(i => scene.arena.definition === presets[i] && scene.canPrepare(), index)
            } else if (index < 0) await page.evaluate(() => switchArena(-1))
            const results = await page.evaluate(() => {
                const counts = []
                for (const theme of ['infernal-throne', 'frozen-cathedral', 'forgotten-forest', 'necropolis', 'celestial-temple', 'abyssal-void', 'dragons-lair', 'dark-dungeon']) {
                    for (const [seed, preset] of ['high', 'normal', 'low'].entries()) {
                        scene.graphicsQuality.setPreset(preset)
                        scene.applyArenaTheme({theme, seed})
                        counts.push({
                            flames: scene.children.list.filter(o => o.texture?.key === 'fx-torch').length,
                            lights: scene.lights.getLightCount() - scene.graphicsQuality.lightBudget.inUse,
                            rooms: scene.textures.getTextureKeys().filter(k => k.startsWith('room:')).length,
                        })
                    }
                }
                return counts
            })
            for (const counts of results) assert.deepEqual(counts, { flames: 0, lights: 0, rooms: 1 })
        }
        await page.evaluate(() => scene.requestStartRound())
        await page.waitForFunction(() => scene.state === 'fighting')
        await page.keyboard.press('Escape')
        for (const name of ['Alto', 'Econômico', 'Normal']) {
            await page.getByRole('button', { name, exact: true }).click()
            const counts = await page.evaluate(() => ({
                flames: scene.children.list.filter(o => o.texture?.key === 'fx-torch').length,
                lights: scene.lights.getLightCount() - scene.graphicsQuality.lightBudget.inUse,
            }))
            assert.deepEqual(counts, { flames: 0, lights: 0 })
        }
        await page.getByRole('button', {name:'Fechar Menu'}).click()
    })
}

for (const webgl of [false, true])
for (const selected of ['necropolis','celestial-temple', 'abyssal-void','dragons-lair'])
test(`versioned arena catalog bypasses obsolete ${selected} files (webgl=${webgl})`, async t => {
    const errors = [], requests = []
    const page = await start(t, -1, !webgl, async page => {
        page.on('pageerror', error => errors.push(error.message))
        await page.route('**/assets/arenas/*', async route => {
            const url = new URL(route.request().url())
            requests.push(url)
            if (url.searchParams.get('v') || !url.pathname.endsWith('.json')) return route.continue()
            const response = await route.fetch()
            const json = await response.json()
            if (url.pathname.endsWith('/necropolis.json')) delete json.frames.soulNiche
            else delete json.frames['shop-base']
            return route.fulfill({ response, json })
        })
    })
    const ids = await page.evaluate(async () => (await import('/src/game/systems/Arena/ArenaThemeRegistry.ts')).themes.map(t => t.id))
    assert.deepEqual(requests.map(u => u.pathname).sort(), ids.flatMap(id => ['png','json'].map(ext => `/assets/arenas/${id}.${ext}`)).sort())
    const version = requests[0].searchParams.get('v')
    if(selected==='dragons-lair') t.diagnostic(requests.map(u=>u.pathname+u.search).join(' '))
    assert.ok(version && requests.every(u => u.searchParams.get('v') === version))
    await page.getByLabel('Open debug menu').click()
    await page.locator('#arena-theme').selectOption(selected)
    await page.getByRole('button', { name: 'Aplicar arena' }).click()
    assert.ok(await page.evaluate(({webgl,selected}) => !!scene.game.renderer.gl === webgl && scene.canPrepare() &&
        scene.playerTeam.getLength() && scene.enemyTeam.getLength() && scene.arenaDebug.appearance.theme === selected &&
        [scene.shopkeeper, scene.tavern, scene.inventoryBag.bag].every(o => o.visible && o.texture.key === selected), {webgl,selected}))
    await page.mouse.click(...await page.evaluate(()=>scene.preparation.controlCenter("fight")))
    await page.waitForFunction(() => scene.state === 'fighting')
    assert.deepEqual(errors, [])
})

test("scene survives visual edits, twenty swaps, refusal and another tab", async (t) => {
    const page = await start(t)
    await page.getByLabel("Open debug menu").click()
    await page.locator("#arena-theme").selectOption({ label: "Floresta Esquecida" })
    await page.locator("#arena-seed").fill("73")
    await page.getByLabel("Mostrar zonas").check()
    await page.getByRole("button", { name: "Aplicar arena" }).click()
    const original = { theme: "forgotten-forest", seed: 73 }
    assert.deepEqual(await page.evaluate(() => scene.arenaDebug.appearance), original)
    await page.evaluate(() => switchArena(1, true))
    const stats = await page.evaluate(() => {
        scene.graphicsQuality.setPreset("normal")
        const grid = scene.grid,
            units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()],
            storage = JSON.stringify(localStorage)
        const random = Phaser.Math.RND.state(),
            next = Phaser.Math.RND.frac()
        Phaser.Math.RND.state(random)
        const counts = () => ({
            rooms: scene.textures.getTextureKeys().filter((k) => k.startsWith("room:")).length,
            lights: scene.lights.lights.length,
            timers: scene.time._active.length + scene.time._pendingInsertion.length,
            tweens: scene.tweens.getTweens().length,
            display: scene.children.length,
            scene: scene.events.eventNames().reduce((n, k) => n + scene.events.listenerCount(k), 0),
            bus: bus.eventNames().reduce((n, k) => n + bus.listenerCount(k), 0),
        })
        const pixels = () => scene.background.texture.getSourceImage().toDataURL()
        const first = pixels()
        const before = counts(),
            times = []
        for (let i = 0; i < 22; i++) {
            scene.graphicsQuality.setPreset(["normal", "low", "high"][i % 3])
            const start = performance.now()
            const previous = scene.arenaRig.current.fx.sprites.map(o=>o.sprite)
            scene.applyArenaTheme({ theme: ["infernal-throne", "dark-dungeon", "frozen-cathedral", "forgotten-forest", "necropolis", "celestial-temple", "abyssal-void", "dragons-lair"][i % 8], seed: i })
            if (previous.some(sprite=>sprite.scene)) throw Error('abandoned atmosphere')
            times.push(performance.now() - start)
            if (counts().rooms !== 1) throw Error("abandoned texture")
        }
        scene.applyArenaTheme({ theme: "forgotten-forest", seed: 73 })
        if (first !== pixels()) throw Error("composition changed")
        scene.graphicsQuality.setPreset("normal")
        const image = scene.background
        scene.applyArenaTheme(scene.arenaDebug.appearance)
        let refused = false
        try {
            scene.applyArena(presets[0], false, { theme: "dark-dungeon", seed: 1 })
        } catch {
            refused = true
        }
        return {
            before,
            after: counts(),
            times,
            ok:
                refused &&
                scene.arenaDebug.zones &&
                storage === JSON.stringify(localStorage) &&
                scene.background === image &&
                scene.grid === grid &&
                units.length === 21 &&
                units.every((u) => u.active) &&
                random === Phaser.Math.RND.state() &&
                next === Phaser.Math.RND.frac(),
            appearance: scene.arenaDebug.appearance,
        }
    })
    t.diagnostic(JSON.stringify(stats))
    if (process.env.ARENA_SHOTS && process.env.ARENA_THEME === original.theme)
        require('node:fs').writeFileSync(`${process.env.ARENA_SHOTS}/swaps.json`, JSON.stringify(stats, null, 2) + '\n')
    assert.deepEqual(stats.before, stats.after)
    assert.ok(stats.ok)
    assert.deepEqual(stats.appearance, original)
    const other = await page.context().newPage()
    await other.goto(page.url())
    await other.evaluate(() => {
        const progress = JSON.parse(localStorage.progress)
        progress.playerGold = 333
        localStorage.progress = JSON.stringify(progress)
    })
    const saved = await other.evaluate(() => localStorage.progress)
    await page.evaluate(() => switchArena(2))
    assert.deepEqual(await page.evaluate(() => scene.arenaDebug.appearance), original)
    const actions = await page.evaluate(() => {
        const { store, bench } = scene.playerTeam
        const id = store.items[0].character.id
        const bought = store.buy(id, { kind: "bench" })
        if (!bench.getCharacter(id) || scene.playerTeam.getById(id)) return { bought }
        bench.summon(id)
        const unit = scene.playerTeam.getById(id)
        if (!unit) return { bought }
        const item = Array.from(scene.availableItems)[0]
        unit.equipItem(item)
        const equipped = unit.items.has(item),
            benched = unit.onBenchDrop(),
            summoned = bench.summon(unit.id)
        const back = scene.playerTeam.getById(id)
        return { bought, equipped, benched, summoned: !!summoned, sold: !!back && store.sell(back) }
    })
    assert.deepEqual(actions, { bought: true, equipped: true, benched: true, summoned: true, sold: true })
    await page.evaluate(() => {
        scene.applyArenaTheme({ theme: "dark-dungeon", seed: 2 })
        return switchArena(-1)
    })
    assert.deepEqual(await page.evaluate(() => scene.appearance), JSON.parse(saved).configuration.appearance)
    assert.equal(await other.evaluate(() => localStorage.progress), saved)
    await other.close()
})

for (const index of [0, 1])
    test(`the Debug swap keeps the floor's enemies and the next floor follows the new theme (${index ? "size and theme" : "theme only"})`, async (t) => {
        const own = "dark-dungeon", from = "forgotten-forest", to = "infernal-throne"
        const page = await start(t)
        const apply = async (theme, index) => {
            await page.getByLabel("Open debug menu").click()
            await page.locator("#arena-theme").selectOption(theme)
            await page.locator("#arena-size").selectOption(String(index))
            await page.getByRole("button", { name: "Aplicar arena" }).click()
            await page.waitForFunction(
                ([theme, i]) => scene.arena.definition === presets[i] && scene.appearance.theme === theme && !scene.arenaDebug.changing && scene.canPrepare(),
                [theme, index],
            )
        }
        await apply(from, 0)
        // An equipped floor whose next draw differs by theme; boss, augment and artifact floors are left out.
        const { floor, plans } = await page.evaluate(async ([own, from, to, index]) => {
            const { planFloorEncounter } = await import("/src/game/tools/Encounter.ts")
            const { exclusiveTheme } = await import("/src/game/systems/Adventure/Dungeon/DungeonThemeRegistry.ts")
            const plan = (floor, theme, i = 0) => planFloorEncounter(floor, theme, undefined, presets[i].capacity.enemies).monsters.map((m) => m.name)
            const themed = (names, theme) => names.some((name) => exclusiveTheme(name) === theme)
            for (let floor = 11; floor < 200; floor++) {
                const plans = { [own]: plan(floor + 1, own), [from]: plan(floor + 1, from), [to]: plan(floor + 1, to, index) }
                if (floor % 5 && (floor + 1) % 5 && themed(plan(floor, from), from) && themed(plans[from], from) && themed(plans[to], to)) {
                    scene.rebuildFloorForSoak(floor)
                    if (scene.enemyTeam.getChildren().some((m) => m.items.size)) return { floor, plans }
                }
            }
            throw Error("No floor tells the themes apart")
        }, [own, from, to, index])
        const enemies = () => page.evaluate(() => scene.enemyTeam.getChildren().map((m) => ({
            name: m.name, items: [...m.items].map((item) => item.key), scale: m.baseScale, health: m.maxHealth,
        })))
        const win = async () => {
            await page.evaluate(() => {
                scene.requestStartRound()
                scene.forceSoakOutcome("victory")
            })
            await page.waitForFunction((next) => scene.floor === next && scene.canPrepare(), floor + 1)
            return (await enemies()).map((m) => m.name)
        }

        const original = await enemies()
        assert.ok(original.some((m) => m.items.length))
        await apply(to, index)
        assert.deepEqual(await enemies(), original)
        assert.deepEqual(await win(), plans[to])
        if (!index) return

        // Leaving the size test returns to the run: same floor, same enemies, and the theme it was created with.
        await page.getByLabel("Open debug menu").click()
        await page.getByRole("button", { name: "Sair do teste e restaurar partida" }).click()
        await page.waitForFunction((floor) => !scene.hasArenaOverride && scene.floor === floor && scene.canPrepare(), floor)
        assert.deepEqual(await enemies(), original)
        assert.equal(await page.evaluate(() => scene.appearance.theme), own)
        assert.deepEqual(await win(), plans[own])
    })

for (const webgl of [false, true]) for (const index of [0, 1, 2])
    test(`controlled combat is identical across themes: ${index} (webgl=${webgl})`, async (t) => {
        const run = async (theme) => {
            const page = await start(t, index, !webgl)
            assert.equal(await page.evaluate(() => !!scene.game.renderer.gl), webgl)
            if (index) await page.evaluate((i) => switchArena(i, true), index)
            const result = await page.evaluate((theme) => {
                const game = scene.game
                game.loop.sleep()
                if (!scene.sys.isPaused() || scene.combatClock.nowMs !== 0) throw Error("uncontrolled idle frame")
                // Use the same fixed physics cadence as the rendered benchmark.
                scene.physicsRate.dispose()
                scene.physics.world.setFPS(60)
                scene.sys.resume()
                game.headlessStep(game.loop.now, 1000 / 60)
                const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
                const initial = units.map((u) => [
                    u.name,
                    u.x,
                    u.y,
                    u.body.width,
                    u.body.height,
                    u.body.offset.x,
                    u.body.offset.y,
                    [...u.items].map((item) => item.name),
                ])
                let time = Date.now(),
                    n = 109,
                    frame = 0
                Date.now = () => time
                Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
                Phaser.Math.RND.sow(["combat"])
                scene.applyArenaTheme({ theme, seed: 99 })
                const room = scene.background,
                    events = []
                units.forEach((u, i) => {
                    for (const method of ["takeDamage", "heal", "onAttackLand"]) {
                        const original = u[method]
                        u[method] = function (...args) {
                            events.push([frame, i, method, units.indexOf(this.target), typeof args[0] === "number" ? args[0] : null])
                            return original.apply(this, args)
                        }
                    }
                })
                // This seeded encounter has no Banguela. Creature and projectile lights use the budget.
                if (units.some(u => u.name === "banguela")) throw Error("Unexpected orb caster in lighting fixture")
                function checkLighting() {
                    const extra = scene.lights.getLightCount() - scene.graphicsQuality.lightBudget.inUse
                    const flame = scene.children.list.some(o => o.texture?.key === "fx-torch")
                    if (extra !== 0 || flame) throw Error(`${theme} frame ${frame}: ${extra} unbudgeted lights, flame=${flame}`)
                }
                scene.requestStartRound()
                if (scene.state !== "fighting") throw Error("Combat did not start")
                checkLighting()
                let blocked = false
                try {
                    scene.applyArenaTheme({ theme, seed: 4 })
                } catch {
                    blocked = true
                }
                for (; frame < 3600 && !scene.canPrepare(); frame++) {
                    time += 1000 / 60
                    game.headlessStep(game.loop.now + (frame * 1000) / 60, 1000 / 60)
                    if (scene.state === "fighting") checkLighting()
                }
                return {
                    initial,
                    colliders: scene.physics.world.colliders.getActive().length,
                    events,
                    blocked,
                    stable: room === scene.background,
                    frame,
                    floor: scene.floor,
                    gold: scene.playerGold,
                    lives: scene.playerLives,
                    items: [...scene.availableItems].map((i) => i.name),
                    state: Phaser.Math.RND.state(),
                    next: Phaser.Math.RND.frac(),
                }
            }, theme)
            await page.close()
            return result
        }
        const one = await run("dark-dungeon"),
            two = await run("infernal-throne")
        assert.ok(
            one.blocked && one.stable && one.events.length > 0 && one.frame < 3600,
            JSON.stringify([one.frame, one.events.length, one.blocked, one.stable]),
        )
        assert.deepEqual({ ...one, events: one.events.length }, { ...two, events: two.events.length })
        assert.deepEqual(one.events, two.events)
        assert.deepEqual(await run("frozen-cathedral"), one)
        assert.deepEqual(await run("forgotten-forest"), one)
        assert.deepEqual(await run("necropolis"), one)
        assert.deepEqual(await run("celestial-temple"), one)
        assert.deepEqual(await run("abyssal-void"), one)
        assert.deepEqual(await run("dragons-lair"), one)
    })

for (const floor of [5, 10]) {
    test(`floor ${floor}: React remount preserves the real offer, rerolls and next random draw`, async (t) => {
        const page = await start(t)
        await page.evaluate((floor) => {
            scene.floor = floor
            scene.handleAugmentsFloor()
            scene.handleArtifactsFloor()
            window.snapshot = () => {
                const { pendingAugments, pendingItemChoiceKeys } = scene.runProgression
                const random = Phaser.Math.RND.state()
                const next = Phaser.Math.RND.frac()
                Phaser.Math.RND.state(random)
                return {
                    random,
                    next,
                    items: pendingItemChoiceKeys,
                    augments: pendingAugments?.offers.map((a) => a.name),
                    used: pendingAugments?.rerolled,
                }
            }
        }, floor)
        const dialog = page.getByRole("dialog")
        const rerolls = dialog.getByRole("button", { name: /^Trocar melhoria:/ })
        await dialog.waitFor()
        if (floor === 5) await rerolls.first().click()
        const displayed = await dialog.innerText()
        // The reroll button disables itself and can leave focus on the body.
        await dialog.press("Escape")
        await dialog.waitFor({ state: "hidden" })
        const original = await page.evaluate(() => snapshot())
        await page.evaluate(() => switchArena(1))
        await dialog.waitFor()
        if (floor === 5) await rerolls.nth(1).click()
        await dialog.press("Escape")
        await dialog.waitFor({ state: "hidden" })
        await page.evaluate(() => switchArena(-1))
        await dialog.waitFor()
        assert.deepEqual(await page.evaluate(() => snapshot()), original)
        assert.equal(await dialog.innerText(), displayed)
        if (floor === 5) {
            assert.deepEqual(original.used, [0])
            assert.ok(await rerolls.first().isDisabled())
            assert.ok(await rerolls.nth(1).isEnabled())
        } else assert.ok(original.items.length > 0)
    })
}

// Wait for the camera to incorporate the store and viewport before projecting input.
async function settle(page) {
    await page.waitForFunction(() => scene.sys.isActive())
    await page.evaluate(async () => {
        const render = () => new Promise((resolve) => scene.game.events.once("postrender", resolve))
        await render()
        await render()
    })
}

async function readyForInput(page) {
    await page.evaluate(() => {
        Date.now = () => 1730000000000 + performance.now()
    })
    await settle(page)
    await page.waitForFunction(
        () => {
            const bounds = scene.game.canvas.getBoundingClientRect()
            const scale = scene.scale.canvasBounds
            return (
                scene.input.enabled &&
                Math.abs(bounds.height - innerHeight) < 2 &&
                Math.abs(bounds.left - scale.x) < 2 &&
                Math.abs(bounds.top - scale.y) < 2 &&
                Math.abs(bounds.width - scale.width) < 2
            )
        },
        undefined,
        { timeout: 5000 },
    )
    await page.mouse.move(4, 4)
}

test('courtyard resize during drag refusal recoil removes the second tween and preserves the next purchase',async t=>{
    const page=await start(t)
    await readyForInput(page)
    await require('../../docs/evidence/gri-196/capture.cjs').setup(page,0)
    const [x,y]=await page.evaluate(()=>{
        scene.changePlayerGold(0)
        const r=scene.preparation.layout.offers[0]
        return [r.x+r.w/2,r.foot-9]
    })
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+12,y)
    await page.evaluate(()=>{
        const hud=scene.preparation
        const dragged=hud.drag.press.figure
        // Only the recoil changes alpha. Freeze on its first rendered step so
        // the viewport resize cannot race its natural completion on slower CI.
        const sample=()=>{
            if(!hud.purchase.active || dragged.alpha>=1) return
            scene.game.events.off('postrender',sample)
            window.recoil=scene.tweens.getTweensOf(dragged)[0]
            scene.tweens.pauseAll()
        }
        scene.game.events.on('postrender',sample)
    })
    await page.mouse.up()
    await page.waitForFunction(()=>window.recoil?.isPlaying())
    await page.setViewportSize({width:1200,height:720})
    await page.waitForFunction(()=>scene.preparation.layout.w===1200)
    const result=await page.evaluate(()=>{
        const hud=scene.preparation
        const restored=hud.zones.find(z=>z.offerIndex===0 && z.figure)?.figure
        const cancelled=!hud.purchase.active && restored?.visible && restored.alpha===1
        const removed=!scene.tweens.getTweens().includes(recoil)
        scene.changePlayerGold(100)
        hud.update()
        hud.zones.find(z=>z.offerIndex===4 && z.figure).tap()
        const delivery=hud.root.list.find(s=>s instanceof restored.constructor)
        const [walk]=scene.tweens.getTweensOf(delivery)
        window.arrived=false
        walk.once('complete',()=>{window.arrived=true})
        scene.tweens.resumeAll()
        return {cancelled,removed,started:hud.purchase.active}
    })
    await page.waitForFunction(()=>!scene.preparation.purchase.active)
    assert.deepEqual({...result,arrived:await page.evaluate(()=>window.arrived)},
        {cancelled:true,removed:true,started:true,arrived:true})
})

for (const webgl of [false,true]) test(`courtyard refusal pixels on click and drag (webgl=${webgl})`,async t=>{
    const page=await start(t,-1,!webgl)
    await readyForInput(page)
    await require('../../docs/evidence/gri-196/capture.cjs').setup(page,6)
    const {from,to}=await page.evaluate(webgl=>{
        if(!!scene.game.renderer.gl!==webgl) throw Error('Unexpected renderer')
        scene.changePlayerGold(0)
        const hud=scene.preparation, r=hud.layout.offers[0]
        const canvas=document.createElement('canvas')
        canvas.width=canvas.height=r.size
        const ctx=canvas.getContext('2d')
        window.red=()=>{
            ctx.drawImage(scene.game.canvas,-Math.round(r.x+(r.w-r.size)/2),-Math.round(r.foot-r.size*0.85))
            const pixels=ctx.getImageData(0,0,r.size,r.size).data
            let count=0
            for(let i=0;i<pixels.length;i+=4) if(pixels[i]>100 && pixels[i]>pixels[i+1]+55 && pixels[i]>pixels[i+2]+55) count++
            return count
        }
        const cell=scene.grid.cellToCenter(0,3)
        if(scene.playerTeam.getCreatureInCell(0,3)) throw Error('Expected empty cell')
        return {from:[r.x+r.w/2,r.foot-9],to:scene.grid.worldToReact(cell.x,cell.y)}
    },webgl)
    for(const drag of [false,true,'near']) {
        const before=await page.evaluate(()=>new Promise(resolve=>scene.game.events.once('postrender',()=>resolve(red()))))
        await page.mouse.move(...from)
        await page.mouse.down()
        if(drag==='near') await page.mouse.move(from[0]+8,from[1])
        else if(drag) await page.mouse.move(to.x,to.y,{steps:5})
        await page.evaluate(near=>{
            window.peak=0
            const hud=scene.preparation
            const original=hud.recruits.guests.get('offer-6-0').sprite
            const dragged=hud.drag.press.figure
            if(near && (!dragged || hud.hit(dragged.x,hud.layout.offers[0].foot-9)?.offerIndex!==0)) throw Error('Expected drag inside offer')
            window.frames=[]
            window.sample=()=>{
                peak=Math.max(peak,red())
                if(near && hud.purchase.active) {
                    const visible=hud.root.list.filter(s=>s instanceof original.constructor && s.visible && s.alpha>0 && s.texture===original.texture)
                    frames.push(visible.length===1 && visible[0]===dragged && !original.visible)
                }
            }
            scene.game.events.on('postrender',sample)
        },drag==='near')
        await page.mouse.up()
        await settle(page)
        await page.waitForFunction(()=>!scene.preparation.motion)
        const result=await page.evaluate(()=>{
            scene.game.events.off('postrender',sample)
            return [peak,scene.playerGold,scene.playerTeam.store.items[0].sold,scene.preparation.recruits.guests.get('offer-6-0').sprite.visible]
        })
        assert.ok(result[0]>before+20,JSON.stringify({drag,before,result}))
        assert.deepEqual(result.slice(1),[0,false,true])
        if(drag==='near') assert.ok(await page.evaluate(()=>frames.length>0 && frames.every(Boolean)), 'Only the dragged recruit should be visible throughout refusal')
    }
})

test('courtyard 640×200 keeps five reserve groups and one moving copy per purchase',async t=>{
    const page=await start(t)
    await readyForInput(page)
    await require('../../docs/evidence/gri-196/capture.cjs').setup(page,6)
    await page.evaluate(async()=>{
        const {CharacterRegistry:reg}=await import('/src/game/creature/CharacterRegistry.ts')
        window.team=scene.playerTeam
        window.hud=scene.preparation
        const names=team.store.items.map(i=>i.character.name)
        for(const i of [0,1,4]) team.bench.characters.push(reg.definition(names[i]).offerDto('extra-'+i,1))
        team.bench.save()
    })
    await page.waitForFunction(()=>!hud.motion&&!hud.dirty)
    if(process.env.RESERVE_SHOT) await page.screenshot({path:process.env.RESERVE_SHOT})
    const positions=await page.evaluate(()=>{
        const zones=hud.zones.filter(z=>z.source==='bench' && z.figure)
        if(zones.length!==5 || !zones.every(z=>hud.hit(z.rect.x+z.rect.w/2,z.rect.foot-10)===z)) throw Error('Missing reserve target')
        const keeper=team.getById('field')
        const id=team.store.items[1].character.id
        const {origin,zoom,offers}=hud.layout
        const r=offers[1]
        hud.zones.find(z=>z.offerIndex===1 && z.figure).tap()
        const donor=team.getById(id)
        if(!donor.merging || !donor.visible || hud.purchase.active) throw Error('Duplicate or missing donor')
        const distance=()=>Math.hypot(keeper.x-donor.x,keeper.y-donor.y)
        const initial=distance()
        if(Math.abs((donor.x-origin.x)*zoom-r.x-r.w/2)>1 || Math.abs((donor.y-origin.y)*zoom-r.foot)>1) throw Error('Wrong donor origin')
        return new Promise(resolve=>{
            const sample=()=>{
                if(donor.scene && distance()===initial) return
                scene.game.events.off('postrender',sample)
                resolve([initial,distance(),donor.visible && donor.merging && donor.alpha>0])
            }
            scene.game.events.on('postrender',sample)
        })
    })
    assert.ok(positions[2] && positions[1]<positions[0] && positions[1]>0,JSON.stringify(positions))
    await page.waitForFunction(()=>team.getById('field').level===2 && !hud.motion && !hud.dirty)
    await page.evaluate(async()=>{
        const {CharacterRegistry:reg}=await import('/src/game/creature/CharacterRegistry.ts')
        for(const name of reg.getAllRegistered()) {
            if(team.isBoardFull()) break
            if(!team.store.items.some(o=>o.character.name===name) && !team.getChildren().some(u=>u.name===name)) team.add(reg.create(name,scene,'fill-'+name))
        }
        hud.update()
        window.nameOfGroup=team.store.items[3].character.name
        window.group=hud.guests.guests.get(nameOfGroup)
        const old=group.sub.text
        hud.zones.find(z=>z.offerIndex===3 && z.figure).tap()
        if(!hud.purchase.active || hud.guests.guests.get(nameOfGroup)!==group || group.motion || group.sub.text!==old) throw Error('Reserve group left or changed before arrival')
    })
    await page.waitForFunction(()=>!hud.motion&&!hud.dirty)
    assert.deepEqual(await page.evaluate(()=>[hud.guests.guests.get(nameOfGroup)===group,group.sub.text]),[true,'×1 · ▲2'])
})

for (const touch of [true,false]) test(`courtyard one-click purchase and details (touch=${touch})`,async t=>{
    const page=await start(t)
    await readyForInput(page)
    await require('../../docs/evidence/gri-196/capture.cjs').setup(page,touch?5:0)
    await require('./offerFlow.cjs')(page,touch)
})

test('courtyard highlights follow purchases, summons, sales and merges without reopening', async t => {
    const page = await start(t)
    await readyForInput(page)
    const ready = () => page.waitForFunction(() => !scene.preparation.motion && !scene.preparation.dirty)
    await ready()
    await page.evaluate(async () => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        window.team = scene.playerTeam
        window.hud = scene.preparation
        const name = ['frank','vania'].find(n => !team.getChildren().some(u => u.name === n))
        const def = CharacterRegistry.definition(name)
        team.store.items = ['watch','first','second','third','fourth'].map(id => ({
            character: def.offerDto(id,1), cost: team.store.getCost(1), sold:false,
        }))
        window.buy = id => team.store.buy(id,{kind:'bench'})
        window.watch = () => hud.recruits.guests.get('watch')
        scene.changePlayerGold(100)
        bus.emit('character-store',team.store.items)
    })
    async function check(state, action) {
        if (action) assert.ok(await page.evaluate(action))
        await ready()
        const result = await page.evaluate(() => {
            const g = watch(), mark = g.highlight
            return [mark.base.visible, mark.light.visible, scene.tweens.getTweensOf(mark.light).length,
                g.sub.text.includes('↑'), [...hud.guests.guests.values(), ...hud.recruits.guests.values()].some(u => (!u.sprite || u.group === hud.guests.group) && u.highlight)]
        })
        assert.deepEqual(result,[state !== 'none',state === 'merge',state === 'merge' ? 1 : 0,state === 'merge',false])
    }
    await check('none')
    await check('owned',()=>buy('first'))
    await page.evaluate(require('./offerPixels.cjs'), 0)
    await check('owned',()=>team.bench.summon('first'))
    await check('merge',()=>buy('second'))
    await page.evaluate(()=>{
        window.figure = watch().sprite
        window.pulse = watch().highlight.pulse
        scene.changePlayerGold(0)
    })
    await check('merge')
    assert.ok(await page.evaluate(()=>watch().sprite === figure && watch().highlight.pulse === pulse && watch().coin.alpha < 1))
    const counts = () => page.evaluate(()=>{
        const children = [...hud.recruits.guests.values()].flatMap(g=>g.root.list)
        return [children.length, scene.textures.getTextureKeys().length, scene.tweens.getTweens().length,
            bus.eventNames().reduce((sum,k)=>sum+bus.listenerCount(k),0)]
    })
    const initial = await counts()
    for (let i=0;i<3;i++) {
        assert.ok(await page.evaluate(()=>{
            const g = watch()
            hud.store.closeStore()
            return g.motion && !g.highlight.base.visible && !g.highlight.light.visible && !g.highlight.pulse
        }))
        await ready()
        assert.ok(await page.evaluate(()=>{
            hud.store.openStore()
            return watch().motion && !watch().highlight.base.visible && !watch().highlight.light.visible
        }))
        await check('merge')
    }
    assert.deepEqual(await counts(),initial)
    await page.evaluate(()=>{
        window.figure = watch().sprite
        scene.applyArenaTheme({theme:'celestial-temple',seed:42})
    })
    await check('merge')
    assert.ok(await page.evaluate(()=>watch().sprite === figure && !watch().motion))
    await check('owned',()=>team.bench.sell('second'))
    await check('none',()=>team.store.sell(team.getById('first')))
    await page.evaluate(()=>scene.changePlayerGold(100))
    await check('owned',()=>buy('third'))
    await check('merge',()=>buy('fourth'))
    await check('merge',()=>team.bench.summon('third'))
    await check('merge',()=>team.benchCharacter(team.getById('third')))
    await check('owned',()=>{
        team.bench.add({...team.store.items[0].character,id:'donor'})
        return team.bench.characters.some(u=>u.level===2)
    })
    assert.ok(await page.evaluate(()=>buy('watch')))
    await ready()
    assert.ok(await page.evaluate(()=>!watch() && !hud.recruits.guests.get('watch:sold').highlight))
    for (let i=0;i<2;i++) {
        await page.evaluate(()=>{
            window.previous = [...hud.recruits.guests.values()]
            hud.zones.find(z=>z.plate===hud.bell).tap()
        })
        await ready()
        assert.ok(await page.evaluate(()=>previous.every(g=>!g.root.active && !g.highlight?.pulse) &&
            team.store.items.every(({character})=>hud.recruits.guests.has(character.id))))
    }
    await page.evaluate(()=>scene.changeState('fighting'))
    assert.ok(await page.evaluate(()=>!hud.recruits))
    await page.evaluate(()=>scene.changeState('idle'))
    await ready()
    assert.ok(await page.evaluate(()=>hud.recruits.guests.size === team.store.items.length))
})

test("courtyard preserves an arriving offer and a live press on equivalent scale events", async (t) => {
    const page = await start(t)
    await readyForInput(page)
    await page.evaluate(() => scene.preparation.store.closeStore())
    await page.waitForFunction(() => !scene.preparation.motion && !scene.preparation.dirty)
    await page.evaluate(() => {
        const hud = scene.preparation
        hud.store.openStore()
        window.guest = [...hud.recruits.guests.values()][0]
        if (!guest.motion) throw Error("expected an arrival")
        const walk = guest.motion
        for (let i = 0; i < 10; i++) scene.scale.refresh()
        if (guest.motion !== walk || !guest.sprite.active) throw Error("restarted arrival")
    })
    await readyForInput(page)
    await page.waitForFunction(() => !scene.preparation.motion && !scene.preparation.dirty)
    const pos = await page.evaluate(() => {
        const hud = scene.preparation
        window.floor = hud.floor
        window.zones = hud.zones
        const r = zones.find((z) => z.figure === guest.sprite).rect
        return [r.x + r.w / 2, r.y + r.h / 2]
    })
    await page.mouse.move(...pos)
    await page.mouse.down()
    assert.ok(
        await page.evaluate(() => {
            const hud = scene.preparation
            scene.scale.refresh()
            return hud.zones === zones && hud.floor === floor && hud.drag.press?.zone.figure === guest.sprite
        }),
    )
    await page.setViewportSize({ width: 360, height: 800 })
    await page.waitForFunction(() => scene.preparation.layout.w === 360)
    await page.mouse.up()
    assert.ok(
        await page.evaluate(() => {
            const hud = scene.preparation
            return !hud.drag.press && hud.floor !== floor && hud.zones.some((z) => z.figure === guest.sprite) && !guest.motion
        }),
    )
})

for (const touch of [false, true])
    test(`courtyard sales preserve offers and return equipped items (touch=${touch})`, async (t) => {
        const output = process.env.COURT_REPORT
        const context = await browser.newContext({
            hasTouch: true,
            viewport: { width: 390, height: 844 },
            ...(output ? { recordVideo: { dir: output, size: { width: 390, height: 844 } } } : {}),
        })
        t.after(() => context.close())
        const page = await context.newPage()
        page.on("pageerror", (e) => t.diagnostic(e.stack))
        await page.goto(process.env.PREVIEW_URL ?? "http://localhost:8080", { timeout: 90000 })
        await page.evaluate(async () => {
            window.bus = (await import("/src/game/tools/EventBus.ts")).EventBus
            window.registry = (await import("/src/game/systems/Items/ItemRegistry.ts")).ItemRegistry
            bus.on("game-ready", (s) => {
                window.scene = s
                window.team = s.playerTeam
                window.hud = s.preparation
            })
            window.snapshot = () => ({
                gold: scene.playerGold,
                board: team.getChildren().map((c) => c.id),
                inventory: [...scene.inventory].map((i) => i.key),
                offers: team.store.items.map((i) => [i.character.id, i.sold]),
                bench: team.bench.characters.map((c) => c.id),
            })
        })
        await page.getByRole('button', {name:'Jogar'}).click()
        await page.getByRole('button', {name:'Torre Infinita'}).click()
        await page.getByRole('button', {name:/Masmorra/i}).click()
        const ready = () =>
            page.waitForFunction(() => window.hud && !hud.disposed && !hud.motion && !hud.dirty && hud.zones.length > 1, null, { timeout: 90000 })
        await ready()
        const cdp = await context.newCDPSession(page)
        const dispatch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints })
        const records = []
        for (const dest of ["bell", "flag", "cancel", "refused", "closed", "opening", "inventory", "details", "offer", "sold", "gap", "door"]) {
            if (dest === "closed") {
                await page.evaluate(() => hud.store.closeStore())
                await ready()
            }
            const { from, to, before, cost, id } = await page.evaluate((dest) => {
                const l = hud.layout
                if (dest === "bell") scene.changePlayerGold(100)
                if (["offer", "sold", "gap", "door"].includes(dest)) {
                    const item = team.store.items.find((o) => !o.sold)
                    if (!team.store.buy(item.character.id, { kind: "board", cell: { col: 0, row: 4 } })) throw Error("purchase failed")
                }
                const u = team.getChildren()[0]
                if (!u.items.size) u.equipItem(registry.create("vest", scene))
                if (!u.items.size) throw Error("missing equipment")
                if (dest === "refused") team.canRemove = () => false
                const r = dest === "flag" ? l.fight : dest === "bell" ? l.reroll : dest === 'details' ? l.details[0] : dest === 'offer' ? l.offers[1] : l.offers[0]
                const to = dest === "door" ? l.shop : { x: r.x + (dest === "gap" ? r.w + 0.5 : r.w / 2), y: r.y + r.h / 2 }
                if (dest === "inventory") scene.inventoryBag.blocksPoint = () => true
                return { from: scene.grid.worldToReact(u.boardX, u.boardY - 8), to, before: snapshot(), id: u.id, cost: team.store.getCost(u.level) }
            }, dest)
            await ready()
            if (touch) await dispatch("touchStart", from)
            else {
                await page.mouse.move(from.x, from.y)
                await page.mouse.down()
            }
            for (let i = 1; i <= 10; i++) {
                const point = { x: from.x + ((to.x - from.x) * i) / 10, y: from.y + ((to.y - from.y) * i) / 10 }
                if (touch) await dispatch("touchMove", point)
                else await page.mouse.move(point.x, point.y)
            }
            await settle(page)
            assert.ok(await page.evaluate(() => team.getChildren()[0].dragSession.isActive), dest)
            if (dest === "opening")
                await page.evaluate(() => {
                    hud.store.openStore()
                    // Hold this transition until the release is processed, even on slow renderers.
                    for (const guest of hud.recruits.guests.values()) guest.motion?.pause()
                })
            if (touch) await dispatch(dest === "cancel" ? "touchCancel" : "touchEnd")
            else {
                if (dest === "cancel") await page.evaluate(() => window.dispatchEvent(new Event("blur")))
                await page.mouse.up()
            }
            await settle(page)
            const after = await page.evaluate((dest) => {
                delete team.canRemove
                if (dest === "inventory") delete scene.inventoryBag.blocksPoint
                if (dest === "opening") for (const guest of hud.recruits.guests.values()) guest.motion?.resume()
                return snapshot()
            }, dest)
            await ready()
            records.push({ dest, before, after, id })
            if (["details", "offer", "sold", "gap", "door"].includes(dest)) {
                assert.deepEqual(after, { ...before, gold: before.gold + cost, board: [], inventory: [...before.inventory, "vest"] }, dest)
            } else assert.deepEqual(after, before, dest)
        }
        await page.keyboard.press("Escape")
        await page.getByRole("button", { name: "Sair", exact: true }).click()
        await page.getByRole("button", { name: "Continuar", exact: true }).click()
        await ready()
        // Game.loadPlayerCharacters grants a new starter when continuing an empty board.
        const resumed = await page.evaluate(() => snapshot())
        assert.equal(resumed.board.length, 1)
        assert.ok(!records.some((r) => resumed.board.includes(r.id)))
        assert.deepEqual({ ...resumed, board: [] }, records.at(-1).after)
        if (output) {
            const name = `${output}/venda-${touch ? "toque" : "mouse"}`
            require("node:fs").writeFileSync(name + ".json", JSON.stringify({ records, resumed }, null, 2))
            await context.close()
            await page.video().saveAs(name + ".webm")
            await page.video().delete()
        }
    })

for (const [width, height, touch] of [[1920,1080,false],[1280,720,false],[390,844,true],[844,390,true]]) {
    test(`free drag and full board ${width}`, async t => {
        const page = await start(t)
        await page.setViewportSize({width,height})
        await page.evaluate(() => scene.applyArenaTheme({theme:'frozen-cathedral',seed:42}))
        await readyForInput(page)
        const cdp = await page.context().newCDPSession(page)
        const send = (type,...touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
        async function drag(from,to) {
            if (touch) await send('touchStart',from)
            else {
                await page.mouse.move(from.x,from.y)
                await page.mouse.down()
            }
            for(let i=1;i<=10;i++) {
                const x=from.x+(to.x-from.x)*i/10, y=from.y+(to.y-from.y)*i/10
                if(touch) await send('touchMove',{x,y})
                else await page.mouse.move(x,y)
            }
            await settle(page)
        }
        const release = () => touch ? send('touchEnd') : page.mouse.up()
        const shot = async name => {
            if(process.env.ARENA_SHOTS) await page.screenshot({path:`${process.env.ARENA_SHOTS}/${name}-${width}.png`})
        }
        const from = await page.evaluate(()=>{
            window.unit=scene.playerTeam.getChildren()[0]
            window.writes=0
            const save=scene.playerTeam.saveCurrentCharacters.bind(scene.playerTeam)
            scene.playerTeam.saveCurrentCharacters=()=>{window.writes++;save()}
            return scene.grid.worldToReact(unit.x,unit.y-8)
        })
        const outside = width>height ? {x:width*.82,y:height*.57} : {x:width*.45,y:height*.11}
        await drag(from,outside)
        await shot('free')
        const check=()=>page.evaluate(()=>{
            const aligned=[unit.levelBadge,unit.hud.healthBar,unit.hud.resourceBar].every(bar=>bar.elements.every(e=>
                Math.abs(e.x-unit.x-bar.offsetX)<.01 && Math.abs(e.y-unit.y-bar.offsetY)<.01 && e.depth>unit.depth))
            const p=scene.grid.worldToReact(unit.x,unit.y-8)
            return {p,aligned,enabled:unit.body.enable,active:unit.dragSession.isActive,visible:unit.visible}
        })
        const during=await check()
        for (const point of [{x:12,y:height/2},{x:width/2,y:24},{x:width/2,y:height-12},outside]) {
            if (touch) await send('touchMove',point)
            else await page.mouse.move(point.x,point.y)
            await settle(page)
            const {p,aligned}=await check()
            assert.ok(aligned && Math.hypot(p.x-point.x,p.y-point.y)<3, JSON.stringify({p,point}))
        }
        await release()
        await settle(page)
        assert.deepEqual(await page.evaluate(()=>[writes,unit.x===unit.boardX,unit.y===unit.boardY,unit.body.enable]),[0,true,true,true])
        await drag(from,outside)
        if(touch) await send('touchMove',from)
        else await page.mouse.move(from.x,from.y)
        await release()
        await settle(page)
        assert.deepEqual(await page.evaluate(()=>[writes,unit.x===unit.boardX,unit.y===unit.boardY,unit.body.enable]),[0,true,true,true])
        await page.evaluate(async()=>{
            const {CharacterRegistry}=await import('/src/game/creature/CharacterRegistry.ts')
            const team=scene.playerTeam
            for(const name of ['jadis','grok','arthas','frank','nala']) {
                if(team.isBoardFull()) break
                team.add(CharacterRegistry.create(name,scene,`fill-${name}`))
            }
            scene.changePlayerGold(100)
            if(innerWidth===844 || innerWidth===1280) bus.emit('toggle-bench')
        })
        await page.waitForFunction(()=>!scene.preparation.motion&&!scene.preparation.dirty)
        const offer=await page.evaluate(()=>{
            const h=scene.preparation,team=scene.playerTeam
            const zone=h.zones.find(z=>z.source==='store'&&z.figure&&!team.bench.wouldLevelUp(z.dto.name,z.dto.level,z.dto.id).wouldLevelUp)
            const {x,y,w,h:height}=zone.rect
            const g=scene.grid, geo=g.geometry()
            for(let row=geo.allowedRowStart;row<geo.rows;row++) for(let col=0;col<geo.cols;col++) {
                if(team.getCreatureInCell(col,row)) continue
                const center=g.cellToCenter(col,row)
                return {from:{x:x+w/2,y:y+height/2},to:g.worldToReact(center.x,center.y),id:zone.dto.id,
                    cost:team.store.items.find(o=>o.character===zone.dto).cost,full:team.isBoardFull()}
            }
        })
        assert.ok(offer.full)
        await drag(offer.from,offer.to)
        await shot('redirect')
        const hint=await page.evaluate(()=>scene.preparation.reserveHint?.visible)
        await release()
        await settle(page)
        const result=await page.evaluate(id=>[scene.playerGold,!!scene.playerTeam.bench.getCharacter(id),scene.playerTeam.store.items.find(o=>o.character.id===id).sold],offer.id)
        t.diagnostic(JSON.stringify({outside,during,hint,result}))
        assert.deepEqual(result,[100-offer.cost,true,true])
        assert.ok(hint)
        assert.ok(Math.hypot(during.p.x-outside.x,during.p.y-outside.y)<3)
        assert.ok(during.aligned && during.active && during.visible && !during.enabled)
        assert.ok(await page.evaluate(()=>!scene.preparation.reserveHint))
        if(width===390 || width===1920) {
            const {start,goal,id}=await page.evaluate(()=>{
                const u=scene.playerTeam.getChildren()[1],h=scene.preparation
                const r=h.layout.guests[0]
                return {start:scene.grid.worldToReact(u.x,u.y-8),goal:{x:r.x+r.w/2,y:r.y+r.h/2},id:u.id}
            })
            await drag(start,goal)
            await release()
            await settle(page)
            assert.ok(await page.evaluate(id=>!!scene.playerTeam.bench.getCharacter(id),id))
        }
        const origin = await page.evaluate(()=>scene.grid.worldToReact(unit.boardX,unit.boardY-8))
        await drag(origin,outside)
        assert.ok((await check()).active)
        await page.keyboard.press('Space')
        await release()
        assert.deepEqual(await page.evaluate(()=>[scene.state,unit.dragSession.isActive,unit.body.enable,unit.body.collideWorldBounds]),['fighting',false,true,true])
    })
}

test("board drag follows the mouse across the open damage chart and rejects release there", async (t) => {
    const page = await start(t, -1, false)
    await readyForInput(page)
    await page.getByRole("button", { name: "Expand damage chart" }).click()
    const startPoint = await page.evaluate(() => {
        const team = scene.playerTeam
        const unit = team.getChildren()[0]
        const save = team.saveCurrentCharacters.bind(team)
        window.writes = 0
        team.saveCurrentCharacters = () => { window.writes++; save() }
        return { ...scene.grid.worldToReact(unit.x, unit.y - 8), id: unit.id, boardX: unit.boardX, boardY: unit.boardY }
    })
    await page.mouse.move(startPoint.x, startPoint.y)
    await page.mouse.down()
    await page.mouse.move(startPoint.x + 80, startPoint.y, { steps: 5 })
    for (const tab of ["damage", "heal"]) {
        const box = await page.locator(`button[value="${tab}"]`).boundingBox()
        const x = box.x + box.width / 2, y = box.y + box.height / 2
        await page.mouse.move(x, y, { steps: 6 })
        await settle(page)
        const state = await page.evaluate(({ id, x, y }) => {
            const unit = scene.playerTeam.getById(id)
            const aligned = [unit.levelBadge, unit.hud.healthBar, unit.hud.resourceBar].every(bar =>
                bar.elements.every(e => Math.abs(e.x - unit.x - bar.offsetX) < 0.01 && Math.abs(e.y - unit.y - bar.offsetY) < 0.01))
            return { ...scene.grid.worldToReact(unit.x, unit.y - 8), aligned, active: unit.dragSession.isActive,
                target: scene.preparation.targetAt(x, y), tab: document.elementFromPoint(x, y)?.closest("button")?.value }
        }, { id: startPoint.id, x, y })
        assert.equal(state.tab, tab)
        assert.equal(state.target, "block")
        assert.ok(state.active && state.aligned)
        assert.ok(Math.hypot(state.x - x, state.y - y) < 3, JSON.stringify({ x, y, state }))
    }
    await page.mouse.up()
    await settle(page)
    assert.deepEqual(await page.evaluate(id => {
        const unit = scene.playerTeam.getById(id)
        return [unit.x, unit.y, unit.boardX, unit.boardY, unit.dragSession.isActive, unit.body.enable, window.writes]
    }, startPoint.id), [startPoint.boardX, startPoint.boardY, startPoint.boardX, startPoint.boardY, false, true, 0])
})

test("640×140: inspect the fifth recruit via Detalhes and drag by the head below the damage chart", async (t) => {
    const page = await start(t)
    await page.setViewportSize({ width: 640, height: 140 })
    await readyForInput(page)
    await page.waitForFunction(() => scene.preparation.layout.h === 140 && !scene.preparation.motion)
    const { head, button, top, id, gold, cost, destination } = await page.evaluate(() => {
        const { offers, reserve, details } = scene.preparation.layout
        const r = offers[4]
        const { character, cost } = scene.playerTeam.store.items[4]
        scene.changePlayerGold(100)
        bus.once("select-char", (selection) => { window.inspected = selection?.offerId })
        return {
            head: { x: r.x + r.w / 2, y: r.foot - r.size * 0.65 },
            top: details[4].y,
            button: [details[4].x+details[4].w/2,details[4].y+details[4].h/2],
            id: character.id,
            gold: scene.playerGold,
            cost,
            destination: { x: reserve.x + reserve.w / 2, y: reserve.y + reserve.h / 2 },
        }
    })
    const chart = page.getByRole("button", { name: "Expand damage chart" })
    const box = await chart.boundingBox()
    assert.ok(box && box.y + box.height <= top, `Chart button overlaps the fifth offer: ${JSON.stringify({ box, top })}`)
    if (process.env.ARENA_SHOTS) await page.screenshot({ path: `${process.env.ARENA_SHOTS}/paisagem-140-grafico.png` })
    await page.touchscreen.tap(...button)
    await settle(page)
    assert.equal(await page.evaluate(() => window.inspected), id)
    assert.equal(await page.evaluate(() => scene.playerGold), gold)
    assert.ok(await chart.isVisible())
    await page.locator('.MuiDrawer-paper [data-testid="CloseIcon"]').last().tap()
    await page.locator(".MuiDrawer-paper").last().waitFor({ state: "hidden" })
    const session = await page.context().newCDPSession(page)
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [head] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [destination] })
    assert.equal(await page.evaluate(() => scene.preparation.drag.press?.state), "drag")
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await settle(page)
    assert.deepEqual(await page.evaluate(() => [scene.playerTeam.bench.characters.map((c) => c.id), scene.playerGold]), [[id], gold - cost])
    await chart.tap()
    await page.getByRole("button", { name: "Collapse damage chart" }).waitFor()
})

for (const open of [true, false]) {
    test(`640×140: battle starts with the store open=${open}`, async (t) => {
        const page = await start(t)
        await page.setViewportSize({ width: 640, height: 140 })
        await readyForInput(page)
        await page.waitForFunction(() => scene.preparation.layout.h === 140 && !scene.preparation.motion)
        assert.equal(await page.evaluate(() => scene.grid.cols), 5)
        if (!open) {
            const { x, y } = await page.evaluate(() => scene.preparation.layout.shop)
            await page.touchscreen.tap(x, y)
            await page.waitForFunction(() => !scene.preparation.store.isOpen && !scene.preparation.motion)
        }
        const point = await page.evaluate(() => scene.preparation.controlCenter("fight"))
        if (open) await page.touchscreen.tap(...point)
        else await page.mouse.click(...point)
        await page.waitForFunction(() => scene.state === "fighting")
    })
}

test("640×200: the rectangular arena keeps the bell price and coin fully visible", async (t) => {
    const page = await start(t)
    await page.evaluate(() => switchArena(2, true))
    await page.setViewportSize({ width: 640, height: 200 })
    await readyForInput(page)
    await page.waitForFunction(() => scene.grid.cols === 9 && scene.preparation.layout.h === 200 && !scene.preparation.motion)
    const bounds = await page.evaluate(async () => {
        const { PAID_REROLL_COST } = await import("/src/game/creature/character/StoreReroll.ts")
        const { fixtures } = scene.preparation
        const price = fixtures.list.find(o => o.text === String(PAID_REROLL_COST))
        const coin = fixtures.list.find(o => o.texture?.key === "goldcoin")
        return [price, coin].map(o => {
            const { centerX, bottom } = o.getBounds()
            return scene.grid.worldToReact(centerX, bottom).y
        })
    })
    t.diagnostic(`Price and coin bottom edges: ${bounds.join(", ")}`)
    for (const bottom of bounds) assert.ok(bottom > 0 && bottom <= 200)
})

test("640×360: touching the shop toggles recruits for free and dropping a guest there sells it", async (t) => {
    const page = await start(t)
    await page.setViewportSize({ width: 640, height: 360 })
    await readyForInput(page)
    const before = await page.evaluate(() => {
        const { store } = scene.playerTeam
        const { character, cost } = store.items[0]
        scene.changePlayerGold(100 + cost)
        if (!store.buy(character.id, { kind: "bench" })) throw Error("Could not reserve recruit")
        const { x, y } = scene.shopkeeper.getCenter()
        return { door: scene.grid.worldToReact(x, y), id: character.id, cost: store.getCost(character.level), gold: scene.playerGold, offers: store.items }
    })
    const ready = () => page.waitForFunction(() => !scene.preparation.motion && !scene.preparation.dirty && scene.preparation.zones.some(z => z.source === "bench"))
    await ready()
    const { x, y } = before.door
    for (const open of [false, true]) {
        await page.touchscreen.tap(x, y)
        await settle(page)
        assert.deepEqual(await page.evaluate(() => ({ open: scene.preparation.store.isOpen, gold: scene.playerGold, offers: scene.playerTeam.store.items })),
            { open, gold: before.gold, offers: before.offers })
        await ready()
    }
    const from = await page.evaluate((id) => {
        const r = scene.preparation.zones.find(z => z.source === "bench" && z.dto.id === id).rect
        return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
    }, before.id)
    const session = await page.context().newCDPSession(page)
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] })
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await settle(page)
    assert.deepEqual(await page.evaluate(id => [scene.playerGold, !!scene.playerTeam.bench.getCharacter(id)], before.id), [before.gold + before.cost, false])
})

test("touch deposits: equipped units reach tavern and shop once at normal and accelerated speed", async (t) => {
    const page = await start(t)
    await page.evaluate(() => scene.applyArenaTheme({theme:'necropolis', seed:42}))
    await page.evaluate(() => switchArena(2, true))
    await page.setViewportSize({ width: 390, height: 844 })
    await readyForInput(page)
    const session = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints })
    await page.evaluate(() => {
        window.actions = []
        window.deposits = []
        window.toggles = []
        const listeners = []
        const listen = (emitter, key, handler) => {
            emitter.on(key, handler)
            listeners.push(() => emitter.off(key, handler))
        }
        window.stopRecording = () => listeners.forEach((off) => off())
        for (const key of ["toggle-store", "toggle-bench"]) listen(bus, key, () => toggles.push(key))
        for (const key of ["bench-character-tavern", "sell-character-shopkeeper"])
            listen(bus, key, (unit) => actions.push([key, unit.id]))
        listen(bus, "inventory-deposit", ({ item }) => deposits.push(item.id))
        const bag = scene.inventoryBag
        window.closedFrame = bag.theme.interactives.chest.active[0]
        listen(scene.game.events, "postrender", () => {
            if (bag.flying.size && bag.bag.frame.name === bag.theme.interactives.chest.active.at(-1)) window.openBeforeArrival = true
        })
    })
    for (const [key, speed] of [
        ["tavern", 1],
        ["shopkeeper", 4],
    ]) {
        const before = await page.evaluate(
            ({ key, speed }) => {
                scene.setManualGameSpeed(speed)
                if (scene.tweens.timeScale !== speed || scene.inventoryBag.opened) throw Error("Unexpected delivery state")
                const unit = scene.playerTeam.getChildren().find((u) => u.items.size)
                window.openBeforeArrival = false
                actions.length = deposits.length = 0
                return {
                    from: scene.grid.worldToReact(unit.boardX, unit.boardY - 8),
                    to: scene.grid.worldToReact(scene[key].x, scene[key].y),
                    unit: unit.id,
                    items: Array.from(unit.items, (item) => item.id),
                    gold: scene.playerGold,
                    cost: scene.playerTeam.store.getCost(unit.level),
                    bench: scene.playerTeam.bench.characters.length,
                    units: scene.playerTeam.getLength(),
                    count: scene.inventory.size,
                }
            },
            { key, speed },
        )
        const { from, to } = before
        await touch("touchStart", from)
        for (let i = 1; i <= 12; i++)
            await touch("touchMove", { x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12 })
        await settle(page)
        await touch("touchEnd")
        await page.waitForFunction(
            () => deposits.length && !scene.inventoryBag.flying.size && scene.inventoryBag.bag.frame.name === window.closedFrame,
            undefined,
            { timeout: 5000 },
        )
        const sold = key === "shopkeeper"
        assert.deepEqual(
            await page.evaluate(() => ({
                actions,
                deposits,
                toggles,
                openBeforeArrival,
                open: scene.inventoryBag.opened,
                gold: scene.playerGold,
                bench: scene.playerTeam.bench.characters.length,
                units: scene.playerTeam.getLength(),
                count: scene.inventory.size,
            })),
            {
                actions: [[sold ? "sell-character-shopkeeper" : "bench-character-tavern", before.unit]],
                deposits: before.items,
                toggles: [],
                openBeforeArrival: true,
                open: false,
                gold: before.gold + (sold ? before.cost : 0),
                bench: before.bench + (sold ? 0 : 1),
                units: before.units - 1,
                count: before.count + before.items.length,
            },
        )
    }
    await page.evaluate(() => stopRecording())
    await session.detach()
})

for (const webgl of [false, true])
for (const selected of ['frozen-cathedral', 'abyssal-void','dragons-lair'])
    test(`interactive lighting and theme anchors: ${selected} (webgl=${webgl})`, async (t) => {
        const page = await start(t, -1, !webgl)
        await readyForInput(page)
        const result = await page.evaluate((selected) => {
            scene.applyArenaTheme({ theme: selected, seed: 42 })
            const { shopkeeper: shop, tavern, inventoryBag: bag, background } = scene
            const theme = structuredClone(bag.theme)
            theme.interactives.shop.labelY += 4
            theme.interactives.tavern.labelY -= 5
            const positions = [shop.costText.y, shop.coinSprite.y, tavern.text.y]
            shop.applyTheme(theme)
            tavern.applyTheme(theme)
            const shift = [shop.costText.y, shop.coinSprite.y, tavern.text.y].map((y, i) => y - positions[i])
            shop.applyTheme(bag.theme)
            tavern.applyTheme(bag.theme)
            return {
                webgl: !!scene.game.renderer.gl,
                shift,
                same: [shop, tavern, bag.bag].every((o) => o.pipeline === background.pipeline),
                selected: [shop, tavern, bag.bag].every(o => o.texture.key === selected) && scene.arenaDebug.appearance.theme === selected,
                lit: background.pipeline?.name === "Light2D",
            }
        }, selected)
        assert.deepEqual(result, { webgl, shift: [4, 4, -5], same: true, selected: true, lit: webgl })
        await settle(page)
        if (process.env.ARENA_SHOTS && (!process.env.ARENA_THEME || process.env.ARENA_THEME === selected)) {
            // GRI-173 links directly to the original Cathedral filenames.
            const prefix = selected === "frozen-cathedral" ? "lighting" : `lighting-${selected}`
            await page.screenshot({ path: `${process.env.ARENA_SHOTS}/${prefix}-${webgl ? "webgl" : "canvas"}.jpg`, quality: 94 })
        }
    })

for (const theme of ['dark-dungeon','infernal-throne','frozen-cathedral', 'forgotten-forest', 'necropolis', 'celestial-temple', 'abyssal-void','dragons-lair']) {
test(`${theme}: bag, shopkeeper and tavern receive taps`, async (t) => {
    const page = await start(t)
    const record = async name => {
        if (process.env.INVENTORY_SHOTS) await page.screenshot({path:`${process.env.INVENTORY_SHOTS}/${theme}-${name}.png`})
    }
    await page.evaluate((theme) => {
        scene.applyArenaTheme({ theme, seed: 42 })
        window.received = []
        for (const event of ["toggle-store", "toggle-bench"]) bus.once(event, () => received.push(event))
    }, theme)
    const click = async (key) => {
        await readyForInput(page)
        const { x, y } = await page.evaluate((key) => {
            const object = key === "bag" ? scene.inventoryBag.bag : scene[key]
            const { x, y } = object.getCenter()
            return scene.grid.worldToReact(x, y)
        }, key)
        await page.waitForFunction(({ x, y }) => document.elementFromPoint(x, y) === scene.game.canvas, { x, y }, { timeout: 4000 })
        await page.touchscreen.tap(x, y)
    }
    for (const opened of [true, false]) {
        await click("bag")
        await page.waitForFunction((expected) => scene.inventoryBag.opened === expected, opened, { timeout: 2000 })
        if(opened) await record('bag')
    }
    await click("shopkeeper")
    await page.waitForFunction(() => received.includes("toggle-store") && !scene.preparation.motion && !scene.preparation.dirty)
    await record('store')
    await click("tavern")
    await page.waitForFunction(() => received.includes("toggle-bench"))
    await page.waitForFunction(()=>!scene.preparation.motion && !scene.preparation.dirty)
    await record('tavern')
})

test(`${theme}: drag to the last cell at each size`, async (t) => {
    const page = await start(t)
    const session = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints })
    await page.evaluate(theme => scene.applyArenaTheme({ theme, seed: 42 }), theme)
    for (const index of [0, 1, 2]) {
        if (index) await page.evaluate((i) => switchArena(i, true), index)
        const origin = await page.evaluate(() => {
            const unit = scene.playerTeam.getChildren()[0]
            return { x: unit.boardX, y: unit.boardY }
        })
        for (const viewport of [
            { width: 1920, height: 1080 },
            { width: 1280, height: 720 },
            { width: 390, height: 844 },
            { width: 844, height: 390 },
        ]) {
            await page.setViewportSize(viewport)
            await page.evaluate((point) => scene.playerTeam.placeAt(scene.playerTeam.getChildren()[0], point), origin)
            await readyForInput(page)
            const { from, to, target } = await page.evaluate(() => {
                const { grid, arena, playerTeam } = scene
                const unit = playerTeam.getChildren()[0]
                const target = { col: arena.grid.cols - 1, row: arena.grid.rows - 1 }
                const start = grid.worldToCell(unit.boardX, unit.boardY)
                if (start.col === target.col && start.row === target.row) throw Error("Drag must start outside the target")
                const dest = grid.cellToCenter(target.col, target.row)
                return { from: grid.worldToReact(unit.boardX, unit.boardY - 8), to: grid.worldToReact(dest.x, dest.y - 8), target }
            })
            await page.waitForFunction(({ x, y }) => document.elementFromPoint(x, y) === scene.game.canvas, from, { timeout: 4000 })
            const mobile = viewport.width < 1280
            if (mobile) {
                await touch("touchStart", from)
                for (let step = 1; step <= 10; step++) {
                    await touch("touchMove", { x: from.x + ((to.x - from.x) * step) / 10, y: from.y + ((to.y - from.y) * step) / 10 })
                }
            } else {
                await page.mouse.move(from.x, from.y)
                await page.mouse.down()
                await page.mouse.move(to.x, to.y, { steps: 10 })
            }
            await settle(page)
            if (process.env.ARENA_SHOTS && theme === (process.env.ARENA_THEME ?? 'frozen-cathedral'))
                await page.screenshot({ path: `${process.env.ARENA_SHOTS}/${index}-drag-${viewport.width}.jpg` })
            if (mobile) await touch("touchEnd")
            else await page.mouse.up()
            await page.waitForFunction(
                (target) => {
                    const unit = scene.playerTeam.getChildren()[0]
                    const cell = scene.grid.worldToCell(unit.boardX, unit.boardY)
                    return !scene.input.activePointer.isDown && cell.col === target.col && cell.row === target.row
                },
                target,
                { timeout: 5000 },
            )
        }
    }
})

}

for (const preset of [0, 1, 2]) for (const destination of ['necropolis', 'dark-dungeon', 'celestial-temple', 'abyssal-void','dragons-lair'])
test(`projected controls, drops and concurrent flights after swaps (${preset}) to ${destination}`, async t => {
    const page = await start(t)
    if (preset) await page.evaluate(i => switchArena(i, true), preset)
    else await page.evaluate(async () => {
        // The classic board cannot load the twelve-unit demo.
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { ItemRegistry } = await import('/src/game/systems/Items/ItemRegistry.ts')
        const pos = scene.grid.cellToCenter(0,2)
        const u = CharacterRegistry.create('ymir',scene,'demo',pos.x,pos.y)
        scene.playerTeam.add(u)
        scene.playerTeam.placeAt(u,pos)
        scene.playerTeam.reset()
        for (const key of ['vest','tear']) scene.inventory.add(ItemRegistry.create(key,scene),{animate:false})
    })
    await readyForInput(page)
    const points = await page.evaluate(async destination => {
        const { compose } = await import('/src/game/systems/Arena/ArenaComposition.ts')
        const candidate = destination === 'dark-dungeon' ? 'necropolis' : destination
        const atlas = scene.textures.get(candidate), has = atlas.has, get = atlas.get
        const room = scene.background, bag = scene.inventoryBag
        const controls = [scene.shopkeeper,scene.tavern,bag.bag]
        for (const missing of [true,false]) {
            atlas.has = key => !(missing && key === 'chest-active2') && has.call(atlas,key)
            atlas.get = key => key === 'chest-active2' ? {cutWidth: 147, cutHeight:148} : get.call(atlas,key)
            try {
                scene.applyArenaTheme({theme:candidate,seed:42})
                throw Error('accepted a broken lid')
            } catch (error) {
                if (!error.message.includes('chest-active2')) throw error
            } finally {
                atlas.has = has
                atlas.get = get
            }
            if (scene.background !== room || controls.some(o=>!o.active || o.texture.key !== 'dark-dungeon')) throw Error('partial swap')
        }
        if (destination === 'dark-dungeon') {
            scene.applyArenaTheme({theme:'necropolis',seed:42})
            if (controls.some(o => o.texture.key !== 'necropolis')) throw Error('missing intermediate theme')
        }
        const origin = bag.deliveryPoint(), size = scene.inventory.size
        for (const item of [...scene.inventory].slice(0,2)) bag.flyToBag(item,origin)
        scene.applyArenaTheme({theme:destination,seed:42})
        if (bag.flying.size !== 2 || controls.some(o=>o.texture.key !== destination)) throw Error('lost flights or controls')
        // Reference the painted bases and the authored sockets, independently of the live controls.
        const plan = compose(scene.arena,{theme:destination,seed:42})
        const targets = {}
        for (const [i,role] of ['shop','tavern','chest'].entries()) {
            const piece = plan.theme.interactives[role]
            const base = plan.pieces.find(p=>p.frame===piece.base)
            const object = controls[i], hit = object.input.hitArea
            const x = base.x + base.w/2, y = base.y + base.h/2
            if (Math.abs(object.x-x)+Math.abs(object.y-y)>1e-5 || hit.x || hit.y ||
                hit.width*object.scaleX!==base.w || hit.height*object.scaleY!==base.h) throw Error(`misaligned ${role} hit area`)
            targets[role] = {x,y}
            if (role==='chest') {
                if (!bag.badge.visible || bag.badge.x!==base.x+piece.badge.x || bag.badge.y!==base.y+piece.badge.y) throw Error('stale badge')
                window.landings=[]
                for (const {image} of bag.flying.values()) image.once('destroy',()=>landings.push({x:image.x,y:image.y}))
                targets.mouth={x:base.x+piece.mouth.x,y:base.y+piece.mouth.y}
            } else {
                const label = role==='shop'?scene.shopkeeper.costText:scene.tavern.text
                if (!object.input.dropZone || !label.visible || label.x!==x || label.y!==base.y+piece.labelY) throw Error(`stale ${role} label`)
                targets[role+'Label']={x,y:base.y+piece.labelY}
            }
        }
        window.delivered=()=>!bag.flying.size && scene.inventory.size===size && bag.bag.frame.name==='chest-active0'
        window.panels=[]
        const recordStore=()=>panels.push('store'), recordBench=()=>panels.push('bench')
        bus.on('toggle-store',recordStore)
        bus.on('toggle-bench',recordBench)
        window.stopPanels=()=>{bus.off('toggle-store',recordStore);bus.off('toggle-bench',recordBench)}
        return targets
    }, destination)
    await page.waitForFunction(()=>delivered())
    const landings=await page.evaluate(()=>window.landings)
    // Opening or closing the store reframes the camera, even at a fixed viewport.
    const project=role=>page.evaluate(({x,y})=>scene.grid.worldToReact(x,y),points[role])
    assert.equal(landings.length,2)
    for (const pos of landings) assert.ok(Math.hypot(pos.x-points.mouth.x,pos.y-points.mouth.y)<1e-5)
    for (const open of [true,false]) {
        const {x,y}=await project('chest')
        await page.mouse.click(x,y)
        await page.waitForFunction(open=>scene.inventoryBag.opened===open,open)
    }
    for (const role of ['tavern','shop']) {
        const from=await page.evaluate(()=>{
            const u=scene.playerTeam.getChildren()[0]
            return {...scene.grid.worldToReact(u.boardX,u.boardY-8),gold:scene.playerGold,cost:scene.playerTeam.store.getCost(u.level),bench:scene.playerTeam.bench.characters.length}
        })
        await page.mouse.move(from.x,from.y)
        await page.mouse.down()
        const {x,y}=await project(role)
        await page.mouse.move(x,y,{steps:15})
        await settle(page)
        await page.evaluate(({shopLabel,tavernLabel})=>{
            const {costText:price,coinSprite:coin}=scene.shopkeeper
            const label=scene.tavern.text
            if (!coin.visible || price.y!==shopLabel.y || price.x!==shopLabel.x-10 || coin.y!==price.y ||
                coin.x!==price.x+price.displayWidth/2+11 || label.x!==tavernLabel.x || label.y!==tavernLabel.y) throw Error('misaligned price or label')
        },points)
        await page.mouse.up()
        await page.waitForFunction(({role,from})=>role==='shop'?scene.playerGold===from.gold+from.cost:scene.playerTeam.bench.characters.length===from.bench+1,{role,from},{timeout:5000})
    }
    for (const role of ['shop','tavern']) {
        await readyForInput(page)
        const {x,y}=await project(role)
        await page.mouse.click(x,y)
        await settle(page)
    }
    assert.deepEqual(await page.evaluate(()=>{stopPanels();return panels}),['store','bench'])
})

for (const theme of ['frozen-cathedral','necropolis','celestial-temple', 'abyssal-void','dragons-lair'])
test(`${theme} 9×8: select and swap occupied edge cells with the store open after resize`, async (t) => {
    const page = await start(t)
    await page.evaluate(theme => scene.applyArenaTheme({ theme, seed: 42 }),theme)
    await page.evaluate(() => switchArena(2, true))
    await page.waitForFunction(() => scene.grid.cols === 9 && scene.preparation.store.isOpen)
    await page.evaluate(() => {
        const team = scene.playerTeam
        window.units = team.getChildren().slice(0, 2)
        window.cells = [
            { col: 0, row: 4 },
            { col: 8, row: 7 },
        ]
        units.forEach((unit, i) => team.placeAt(unit, scene.grid.cellToCenter(cells[i].col, cells[i].row)))
        window.positions = () => units.map((u) => scene.grid.worldToCell(u.boardX, u.boardY))
    })
    for (const viewport of [
        { width: 1280, height: 720 },
        { width: 844, height: 390 },
    ]) {
        await page.setViewportSize(viewport)
        await readyForInput(page)
        await page.waitForFunction(() => {
            const canvas = scene.game.canvas.getBoundingClientRect()
            const court=scene.preparation.layout
            const camera = scene.camera
            const bottom = scene.grid.worldToReact(scene.arena.x, scene.arena.y + scene.arena.height / 2)
            return (
                Math.abs(canvas.height - innerHeight) < 2 &&
                camera.zoom < 1 &&
                Math.abs(bottom.y-court.bottom)<2 && !scene.preparation.motion
            )
        })
        await page.evaluate(() => new Promise((resolve) => scene.events.once("postupdate", () => resolve(true))))
        const [from, to] = await page.evaluate(() => units.map((u, i) => scene.grid.worldToReact(u.boardX, u.boardY - (i ? 0 : 8))))
        const before = await page.evaluate(() => positions())
        const expected =
            viewport.width === 1280
                ? [
                      { col: 0, row: 4 },
                      { col: 8, row: 7 },
                  ]
                : [
                      { col: 8, row: 7 },
                      { col: 0, row: 4 },
                  ]
        assert.deepEqual(before, expected)
        await page.waitForFunction(({ x, y }) => document.elementFromPoint(x, y) === scene.game.canvas, from, { timeout: 4000 })
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        await page.evaluate(() => new Promise((resolve) => scene.events.once("postupdate", () => resolve(true))))
        await page.mouse.move(to.x, to.y, { steps: 10 })
        await settle(page)
        await page.mouse.up()
        await page.evaluate(() => new Promise((resolve) => scene.events.once("postupdate", () => resolve(true))))
        assert.deepEqual(await page.evaluate(() => positions()), expected.reverse(), JSON.stringify({ viewport, from, to }))
    }
})
