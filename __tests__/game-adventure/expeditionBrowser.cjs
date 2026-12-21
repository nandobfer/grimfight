const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")
process.env.EXPEDITION_PREVIEW = "1"
for (const hero of ["Maximus", "Laherce", "Megamin", "Coop"])
    test(hero, async (t) => {
        const coop = hero === "Coop"
        const [p, q] = await party(t, hero, coop, coop ? "Maximus" : hero)
        const tower = () =>
            p.evaluate(() => Object.fromEntries(["progress", "characters", "bench", "store"].map((k) => [k, localStorage.getItem(k)])))
        const initial = await tower()
        await click(p, /Grupo completo/i)
        await click(p, /Equipamentos/i)
        for (let floor = 1; floor <= 2; floor++) {
            await click(p, /Antessala/i)
            console.log(
                await p.evaluate(() => [h.x, h.y, s.expedition.center, s.expedition.gate.bounds, s.geometry.interaction.near?.label]),
            )
            await wait(p, () => s.geometry.interaction.near?.bounds.gate)
            await p.keyboard.press("e")
            if (q && floor === 1) {
                await click(q, /Cancelar/i)
                await wait(p, () => !s.expedition.flow.vote)
                await p.keyboard.press("e")
            }
            await click(p, coop ? /Estou pronto/i : /^Enfrentar$/i)
            if (q) await click(q, /Estou pronto/i)
            await wait(p, () => s.expedition.flow.phase === "battle")
            for (const page of [p,q].filter(Boolean)) await page.evaluate(async () => {
                const { hit, exits } = await import('/src/game/systems/Adventure/Expedition/AdventureStrike.ts')
                let destination, previous
                const keys = new Set()
                const pilot = () => {
                    for (const code of keys) window.dispatchEvent(new KeyboardEvent('keyup',{code}))
                    keys.clear()
                    if (s.expedition.view.phase !== 'battle') return
                    const strike = s.expedition.boss?.strike ?? s.expedition.view.strike
                    const c = s.expedition.center
                    const distance = q => Math.hypot(q.x-h.x, q.y-h.y)
                    if (!strike || previous !== strike.kind) destination = undefined
                    previous = strike?.kind
                    if (strike && hit(strike,h)) {
                        destination ??= exits(strike,h,12).filter(q=>Math.max(Math.abs(q.x-c.x),Math.abs(q.y-c.y))<216)
                            .sort((a,b)=>distance(a)-distance(b))[0]
                    } else if (!strike && h.name==='maximus' && distance(s.expedition.king)>48) destination=s.expedition.king
                    if (!destination || distance(destination)<6) return
                    if (Math.abs(destination.x-h.x)>4) keys.add(destination.x<h.x?'KeyA':'KeyD')
                    if (Math.abs(destination.y-h.y)>4) keys.add(destination.y<h.y?'KeyW':'KeyS')
                    for (const code of keys) window.dispatchEvent(new KeyboardEvent('keydown',{code}))
                }
                s.events.on('preupdate',pilot)
                s.events.once('shutdown',()=>s.events.off('preupdate',pilot))
            })
            if (hero === "Megamin" && process.env.LIGHT_EVIDENCE) {
                await p.evaluate(() => {
                    window.captures = {}
                    const previous = new WeakMap()
                    const capture = (key, object, value) => {
                        const old = previous.get(object)
                        previous.set(object, value)
                        const k = s.expedition.king
                        if (captures[key] || old === undefined || old === value || k.health >= k.maxHealth) return
                        const info = { hp: k.health, maximum: k.maxHealth, old, value, clock: s.combatClock.nowMs }
                        s.game.events.once("postrender", () => {
                            captures[key] = { info, url: s.game.canvas.toDataURL() }
                        })
                    }
                    s.events.on("postupdate", () => {
                        const strike = s.expedition.boss.strike
                        if (strike && s.expedition.markers.visible) capture("strike", strike, strike.remaining)
                        for (const [o] of s.lighting.effects) {
                            if (!o.active || !o.visible || o.cameraFilter || !o.alpha || !o.scaleX || !o.scaleY) continue
                            if (s.game.renderer.gl && !s.lighting.simplified) {
                                const lamp = s.lighting.lamps.get(o)
                                if (!lamp || lamp.x !== o.x || lamp.y !== o.y) continue
                            }
                            if (["fx-fireball", "explosion"].includes(o.texture.key)) capture(o.texture.key, o, o.frame.name)
                        }
                    })
                })
            } else {
                await wait(p, () => !!s.expedition.boss.strike)
                await shot(p, hero + "-" + floor)
            }
            for (let i = 0; i < 240; i++) {
                const d = await p.evaluate(() => {
                    const k = s.expedition.king
                    return [s.expedition.flow.phase, k.health, h.health, k.x - h.x, k.y - h.y, k.visible, s.combatClock.nowMs]
                })
                if (i % 20 === 0) console.log(d)
                if (d[0] !== "battle") break
                await p.mouse.move(680 + d[3] * 0.65, 384 + d[4] * 0.65)
                if (q) {
                    const [x, y] = await q.evaluate(() => [s.expedition.king.x - h.x, s.expedition.king.y - h.y])
                    await q.mouse.move(640 + x * 0.65, 400 + y * 0.65)
                }
                await p.waitForTimeout(250)
            }
            if (hero === "Megamin" && process.env.LIGHT_EVIDENCE) {
                const captures = await p.evaluate(() => captures)
                const fs = require("node:fs"),
                    dir = process.env.LIGHT_EVIDENCE
                fs.mkdirSync(dir, { recursive: true })
                for (const [key, { info, url }] of Object.entries(captures)) {
                    fs.writeFileSync(`${dir}/${floor}-${key}.png`, Buffer.from(url.split(",")[1], "base64"))
                    t.diagnostic(JSON.stringify({ key, info }))
                }
                assert.deepEqual(Object.keys(captures).sort(), ["explosion", "fx-fireball", "strike"])
            }
            assert.equal(await p.evaluate(() => s.expedition.flow.phase), "won")
            await p.evaluate(() => {
                const c = s.expedition.center
                h.teleportTo(c.x, c.y - 180)
            })
            await wait(p, () => s.geometry.interaction.near?.id === -500)
            await p.keyboard.press("e")
            await click(p, coop ? /Estou pronto/i : /^Descer$/i)
            if (q) await click(q, /Estou pronto/i)
            await wait(p, (n) => s.floor === n && !s.loading && s.combatClock.nowMs > 0, floor + 1)
            if (q) await wait(q, (n) => s.floor === n && !s.loading, floor + 1)
            t.diagnostic(
                JSON.stringify(
                    await p.evaluate(() => ({
                        floor: s.floor,
                        level: s.hero.level,
                        npcs: s.formation.npc.size,
                        gold: ec.wallet.gold,
                        fps: s.game.loop.actualFps,
                    })),
                ),
            )
        }
        await p.reload({ waitUntil: "domcontentloaded" })
        const observeRun = async (page) =>
            page.evaluate(async () => {
                const { EventBus } = await import("/src/game/tools/EventBus.ts")
                EventBus.once("game-ready", (scene) => {
                    window.s = scene
                    window.hostUnit = scene.party.find((member) => member.encounter.playerId === "host")?.unit
                })
            })
        await observeRun(p)
        await click(p, "Jogar")
        await click(p, "Aventura")
        if (q) {
            await click(p, /Reunir grupo/i)
            const room = await p.getByTestId("room").innerText()
            await q.goto("about:blank")
            await q.goto(process.env.PREVIEW_URL + "/?preview=expedition#aventura=" + room, { waitUntil: "domcontentloaded" })
            await wait(q, () => document.body.innerText.includes("J2"))
            await observeRun(q)
            await click(q, /Laherce/i)
            await click(q, /Estou pronto/i)
            await click(p, /Iniciar aventura/i)
            await q.waitForFunction(()=>window.s?.adventureHud?.panel.texts[0]?.text==='3'&&s.adventureHud.panel.texts[2]?.text==='60',null,{timeout:60000})
        } else await click(p, /Continuar sozinho/i)
        await p.waitForFunction(()=>window.s?.adventureHud?.panel.texts[0]?.text==='3',null,{timeout:60000})
        await click(p, /Queda/i)
        if (q) {
            const clients = [p, q]
            await Promise.all(clients.map((page) => wait(page, () => !hostUnit.active && hostUnit.health <= 0)))
            for (const page of clients) assert.equal(await page.evaluate(() => s.adventureHud.panel.texts[1].text), "1")
            await wait(q, () => hostUnit.scene.geometry.interaction.near?.label.startsWith("Reanimar"))
            await q.keyboard.press("e")
            for(const visible of [true,false])await wait(q,v=>s.adventureHud.panel.texts.some(t=>t.visible&&t.text.includes('Reanimando'))===v,visible)
            await Promise.all(clients.map((page) => wait(page, () => hostUnit.active && hostUnit.health > 0)))
            for (const page of clients) assert.equal(await page.evaluate(() => s.adventureHud.panel.texts[1].text), "1")
            const before = await Promise.all(clients.map((page) => page.evaluate(() => hostUnit.y)))
            await p.keyboard.down("s")
            try {
                await Promise.all(
                    clients.map((page, i) =>
                        wait(page, (y) => hostUnit.active && hostUnit.health > 0 && hostUnit.y > y + 12, before[i]),
                    ),
                )
            } finally {
                await p.keyboard.up("s")
            }
            await click(p, /Queda/i)
            await click(p, /Queda/i)
        }
        await wait(p,()=>s.adventureHud.panel.texts.some(t=>t.visible&&t.text.includes('Expedição encerrada')))
        assert.equal(
            await p.evaluate(() => JSON.parse(localStorage.getItem("grimfight:adventure:expedition:preview:expedition")).ended),
            true,
        )
        assert.deepEqual(await tower(), initial)
    })
