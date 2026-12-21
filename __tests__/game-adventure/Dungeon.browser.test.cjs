const { fillSeed } = require("./lobbyBrowser.cjs")
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const dir = process.env.ADVENTURE_SHOTS
const viewport = { width: 1366, height: 768 }
for (const size of ["Pequena", "Média", "Grande"])
    test(size, async (t) => {
        const browser = await chromium.launch({ args: [process.env.WEBGL ? "--enable-unsafe-swiftshader" : "--disable-webgl"] })
        const p = await browser.newPage({ viewport, recordVideo: dir ? { dir, size: viewport } : undefined })
        const errors = []
        p.on("pageerror", (e) => {
            errors.push(e.message)
            console.error(e.stack)
        })
        t.after(async () => {
            await p.close()
            if (dir) await p.video().saveAs(`${dir}/${size}.webm`)
            await browser.close()
            assert.deepEqual(errors, [])
        })
        await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
        await p.goto(process.env.PREVIEW_URL || "http://localhost:6193", { waitUntil: "domcontentloaded" })
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (scene) => {
                window.s = scene
                window.h = s.hero
                for (const u of s.enemyTeam.getChildren()) u.frozen = true
            })
        })
        const click = (name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
        await click("Jogar")
        await click("Aventura")
        await click(size)
        await fillSeed(p, "42")
        await click(/Iniciar aventura/i)
        await p.waitForFunction(() => window.s?.view)
        const initial = () => p.evaluate(() => ({
            spawns: s.enemyTeam.getChildren().map(u=>[u.control.spawn.id,u.name,u.x,u.y]),
            explored:s.sight.explored.join(''),
            textures:s.textures.getTextureKeys().filter(k=>k.startsWith('adventure-')).sort(),
            listeners:s.events.listeners('postupdate').filter(fn=>fn===s.syncIndicators).length,
            lights:s.lights.lights.length,
            objects:s.children.list.length,
        }))
        const originalState=await initial()
        const shot = async (name) => {
            if (dir) await p.screenshot({ path: `${dir}/${size}-${name}.jpg` })
        }
        const route = await p.evaluate(() => {
            const m = s.layout,
                start = m.room("entrada").id,
                end = m.room("chefe").id
            const paths = new Map([[start, []]])
            for (const [id, path] of paths)
                for (const l of m.links) {
                    const to = id === l.a ? l.b : id === l.b ? l.a : null
                    if (to === null || paths.has(to)) continue
                    const line = id === l.a ? l.path : [...l.path].reverse()
                    const world = (p) => ({ x: 64 * p.x + 32, y: 64 * p.y + 32 })
                    const [a, b] = line.slice(1, 3).map(world)
                    const d = l.door
                    if (d) {
                        if (a.x === b.x) a.x = b.x = d.x + d.width / 2
                        else a.y = b.y = d.y + d.height / 2
                    }
                    paths.set(to, [...path, { a, b, d, end: world(line[3]) }])
                }
            window.frames = 0
            window.peak = 0
            s.events.on("postupdate", () => {
                frames++
                peak = Math.max(peak, s.rig.chunks.size)
            })
            return paths.get(end)
        })
        await p.keyboard.press("Escape")
        await click(/Inspecionar/)
        await shot("planta")
        const collisions = p.getByRole("checkbox", { name: /Mostrar colisões/ })
        await collisions.check()
        assert.ok(await collisions.evaluate((el) => el === document.activeElement))
        await p.keyboard.press("Escape")
        await p.waitForFunction(() => s.encounter.phase === "playing" && !s.scene.isPaused(), null, { timeout: 3000 })
        const move = async (target) => {
            for (const axis of ["x", "y"]) {
                const diff = target[axis] - (await p.evaluate((k) => h[k], axis))
                if (Math.abs(diff) < 10) continue
                const key = axis === "x" ? (diff > 0 ? "d" : "a") : diff > 0 ? "s" : "w"
                await p.keyboard.down(key)
                try {
                    await p.waitForFunction(([k, v, sign]) => (v - h[k]) * sign < 6, [axis, target[axis], Math.sign(diff)], {
                        timeout: 12000,
                    })
                } catch (e) {
                    console.error(target, await p.evaluate(() => [h.x, h.y, s.geometry.interaction.near?.id]))
                    throw e
                } finally {
                    await p.keyboard.up(key)
                }
            }
        }
        if (size === "Pequena") {
            // Seed 42: northeast corner of the entrance, north exit at columns 40–42.
            const start = await p.evaluate(() => ({ x: h.x, y: h.y, time: s.physicsProgress.nowMs }))
            await p.keyboard.down("w")
            await p.keyboard.down("d")
            await p.waitForFunction((t) => s.physicsProgress.nowMs > t + 2000, start.time)
            const corner = await p.evaluate(() => [h.body.right, h.body.top])
            assert.ok(Math.abs(corner[0] - 45 * 64) < 1 && Math.abs(corner[1] - 28 * 64) < 1, JSON.stringify(corner))
            await p.keyboard.up("d")
            await p.keyboard.down("a")
            await p.waitForFunction(() => h.body.right < 43 * 64, null, { timeout: 4000 })
            await p.keyboard.up("a")
            await p.waitForFunction(() => h.body.bottom < 28 * 64, null, { timeout: 4000 })
            await p.keyboard.up("w")
            await move({ x: 41 * 64 + 32, y: start.y })
            await move(start)
        }
        const point = async (d) =>
            p.evaluate((d) => [(d.x + d.width / 2 - s.view.x) * s.camera.zoom, (d.y + d.height / 2 - s.view.y) * s.camera.zoom], d)
        let count = 0
        await p.evaluate(() => {
            window.begin = s.physicsProgress.nowMs
            window.startTime = performance.now()
            frames = 0
        })
        for (const { a, b, d, end } of route) {
            await move(a)
            if (d) {
                const x = d.x + d.width / 2,
                    y = d.y + d.height / 2,
                    dx = Math.sign(b.x - a.x),
                    dy = Math.sign(b.y - a.y)
                if (!count) {
                    await move({ x: x - dx * 198, y: y - dy * 198 })
                    await p.mouse.move(...(await point(d)))
                    await p.waitForFunction(() => s.geometry.interaction.hovered)
                    await shot("longe")
                    await p.mouse.click(...(await point(d)))
                    await p.waitForFunction(() => !s.controls.action)
                    assert.ok(await p.evaluate((id) => s.geometry.doors[id].available(), d.id))
                }
                await move({ x: x - dx * 96, y: y - dy * 96 })
                await p.waitForFunction((id) => s.geometry.interaction.near?.id === id, d.id, { timeout: 2000 })
                if (!count || d.gate) await shot(d.gate ? "portao" : "porta")
                if (count++ % 2 === 0) await p.mouse.click(...(await point(d)))
                else await p.keyboard.press("e")
                await p.waitForFunction((id) => s.geometry.doors[id].open, d.id, { timeout: 2000 })
                if (d.gate)
                    t.diagnostic(
                        JSON.stringify(
                            await p.evaluate(() => ({
                                distance: s.layout.distance,
                                simulation: s.physicsProgress.nowMs - begin,
                                wall: performance.now() - startTime,
                                frames,
                                peak,
                            })),
                        ),
                    )
            }
            await move(b)
            await move(end)
        }
        assert.ok(count >= 2)
        assert.ok(await p.evaluate(()=>peak<=16&&s.textures.getTextureKeys().filter(k=>k.startsWith('dungeon:')).length===s.rig.chunks.size*2))
        await shot("chefe")
        assert.ok(await p.evaluate(()=>{
            const m=s.layout,r=m.room('entrada'),key=r.y*m.width+r.x
            return s.sight.explored[key] && !s.sight.visible[key] && !s.rig.chunks.has(`dungeon:${Math.floor(r.x/8)}:${Math.floor(r.y/8)}`)
        }))
        const cells = () => p.evaluate(() => s.layout.cells.join(""))
        const original = await cells()
        for (const n of [2, 3]) {
            await p.keyboard.press("Escape")
            await click(/Inspecionar/)
            if (n === 3) await p.getByLabel("Seed", { exact: true }).fill("43")
            await click("Aplicar seed")
            await p.waitForFunction((n) => s.attempt === n && s.view, n)
            assert.equal(original === (await cells()), n === 2)
            if(n===2){
                const reset=await initial()
                assert.deepEqual(reset,originalState)
                t.diagnostic(JSON.stringify({...reset,explored:undefined,spawns:reset.spawns.length}))
            }
            assert.ok(await p.evaluate(() => s.geometry.doors.every((d) => d.available())))
            assert.ok(await p.evaluate(()=>s.textures.getTextureKeys().filter(k=>k.startsWith('dungeon:')).length===s.rig.chunks.size*2))
        }
        await p.keyboard.press("Escape")
        await click(/Inspecionar/)
        await shot("outra")
        if (size === "Grande") {
            await p.setViewportSize({ width: 5120, height: 1440 })
            await p.keyboard.press("Escape")
            await p.waitForFunction(() => Math.abs(s.view.width - 1920) < 1)
            await p.evaluate(() => {
                // Expanded window spans six columns and three rows at these offsets.
                for (const x of [1088, 3136, 1088]) {
                    const view = { ...s.view, x, y: 1024 }
                    s.rig.update(view, h)
                    if (s.rig.chunks.size > 16) throw Error(`Cache: ${s.rig.chunks.size}`)
                    for (let i = Math.floor(x / 512); i * 512 < x + view.width; i++)
                        for (let j = 2; j * 512 < view.y + view.height; j++)
                            if (!s.rig.chunks.get(`dungeon:${i}:${j}`)?.images.every(o => o.visible))
                                throw Error(`Região ausente: ${i}:${j}`)
                }
            })
        }
    })
