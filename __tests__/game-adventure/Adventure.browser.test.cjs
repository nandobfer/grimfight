const { fillSeed } = require("./lobbyBrowser.cjs")
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const timeout = 20000
const dir = process.env.ADVENTURE_SHOTS
const viewport = { width: Number(process.env.WIDTH || 1366), height: Number(process.env.HEIGHT || 768) }
const url = process.env.PREVIEW_URL || "http://localhost:6193"
const fs = require("node:fs")

// Compare actual drawing commands with a detached world-space circle. Observe
// after Arcade and the scene have both finished updating the rendered frame.
function watchRange(scene, hero) {
    const ring = scene.rangeRing
    const reference = new ring.constructor(scene)
    let previous
    window.movingMarkers = 0
    const check = () => {
        if (scene.rangeRing !== ring || !ring.active || ring.input || ring.depth !== -1.2 ||
            scene.children.list.filter(g => g.depth === ring.depth && g.type === 'Graphics').length !== 1)
            throw Error('Range: expected one persistent ground indicator')
        const playing = scene.encounter.phase === 'playing' && hero.active && hero.health > 0
        if (ring.visible !== playing) throw Error('Range: visibility differs from encounter phase')
        if (!playing) return
        if (ring.x !== hero.x || ring.y !== hero.y || ring.scaleX !== 1 || ring.scaleY !== 1 ||
            ring.scrollFactorX !== 1 || ring.scrollFactorY !== 1 || ring.alpha !== 1)
            throw Error(`Range: center ${ring.x},${ring.y} vs ${hero.x},${hero.y} at ${scene.combatClock.nowMs}`)
        const radius = hero.calculateAttackRange()
        reference.clear().lineStyle(1, 0xffda88, 0.25).strokeCircle(0, 0, radius)
        if (reference.commandBuffer.length !== ring.commandBuffer.length ||
            reference.commandBuffer.some((value, i) => value !== ring.commandBuffer[i]))
            throw Error(`Range: expected a single outline of radius ${radius}`)
        const target = hero.target, cmd = scene.encounter.command, cursor = scene.controls.cursor
        if (target?.active && target.health > 0 && cursor && cmd && (cmd.aimX || cmd.aimY)) {
            reference.clear().lineStyle(2, 0xff7642).strokeEllipse(target.x, target.y + 10, 48, 19)
            reference.lineStyle(2, 0xffda88, 0.95).lineBetween(hero.x + cmd.aimX * 23, hero.y + cmd.aimY * 23,
                hero.x + cmd.aimX * 37, hero.y + cmd.aimY * 37)
            reference.lineStyle(1, 0xffffff).strokeCircle(cursor.x, cursor.y, 6)
            const actual = scene.marker.commandBuffer
            if (reference.commandBuffer.length !== actual.length || reference.commandBuffer.some((v,i) => v !== actual[i]))
                throw Error(`Aim or target marker drift at ${scene.combatClock.nowMs}`)
            if (previous?.target === target && hero.x !== previous.x && target.x !== previous.tx) movingMarkers++
            previous = { target, x: hero.x, tx: target.x }
        } else previous = undefined
    }
    check()
    scene.events.on('postupdate', check)
    scene.events.once('shutdown', () => {
        scene.events.off('postupdate', check)
        reference.destroy()
    })
    window.checkRange = check
    window.oldRing = ring
}

// Observe the running game; timestamps are simulation milliseconds, including
// the Arcade step that delivered a projectile, before onHit can destroy it.
function observe() {
    window.log = []
    const at = (event, data = {}) => log.push({ event, time: s.combatClock.nowMs, step: s.physicsProgress.nowMs, ...data })
    const pose = (u) => ({
        x: u.x,
        y: u.y,
        bx: u.body.center.x,
        by: u.body.center.y,
        active: u.active,
        visible: u.visible,
        alpha: u.alpha,
        scale: u.scaleX,
    })
    const wrap = (obj, key, fn) => {
        const original = obj[key].bind(obj)
        obj[key] = (...args) => fn(original, ...args)
    }
    wrap(h, "onAnimationFrame", (play, key, frame, hit, end) => {
        const target = h.target?.id
        at("start", { key, frame, target })
        play(
            key,
            frame,
            () => {
                at("impact", { target, selected: h.target?.id, pose: pose(h) })
                hit()
            },
            () => {
                at("end", { target })
                end()
            },
        )
    })
    wrap(h, "startCastingAbility", (cast) => {
        const mana = h.mana
        cast()
        if (h.mana < mana) at("cast", { mana, after: h.mana, shield: h.shield, ability: h.abilityName })
    })
    wrap(s.projectiles, "add", (add, shot, ...args) => {
        wrap(shot, "fireAtAngle", (fire, ...params) => {
            if (shot.owner === h) {
                at("launch", { kind: shot.sprite })
                s.physics.world.once('worldstep',()=>at('first-step',{kind:shot.sprite,position:shot.body&&[shot.body.center.x,shot.body.center.y]}))
                wrap(shot, "onHit", (hit, target) => {
                    const before = target.health,
                        projectile = pose(shot),
                        victim = pose(target)
                    hit(target)
                    if (target.health < before) at("contact", { target: target.id, before, after: target.health, projectile, victim })
                })
            }
            return fire(...params)
        })
        return add(shot, ...args)
    })
    for (const enemy of foes)
        wrap(enemy, "takeDamage", (damage, ...args) => {
            const before = enemy.health
            const visible = new Set(s.children.list.filter(c => c.front && c.visible))
            const { x, y } = enemy
            const result = damage(...args)
            const fresh = s.children.list.filter(c => c.front && c.visible && !visible.has(c))
            const text = fresh.length === 1 && fresh[0]
            const drawn = c => c.visible && c.alpha > 0 && c.scaleX > 0 && c.scaleY > 0
            const feedback = !!text && drawn(text) && Math.abs(text.x - x) <= 2 && text.y === y - 54 &&
                [text.front, text.back].every(layer => drawn(layer) && layer.text === String(Math.round(before - enemy.health)))
            at("damage", {
                feedback, value: text && text.front.text, x, y,
                target: enemy.id,
                before,
                after: enemy.health,
                source: args[5],
                text: text && [text.x, text.y, text.alpha, text.front.scaleX],
            })
            return result
        })
    s.events.on("postupdate", () => {
        for (const fx of s.children.list)
            if (["magic_shield", "explosion"].includes(fx.sprite) && fx.active && fx.visible) {
                const frame = fx.anims.currentFrame?.index
                if (frame && frame !== fx.lastObserved) {
                    fx.lastObserved = frame
                    at("fx", { kind: fx.sprite, frame, pose: pose(fx) })
                }
            }
    })
}

for (const name of ["Maximus", "Laherce", "Megumin"])
    test(name, async (t) => {
        const browser = await chromium.launch({ args: [process.env.WEBGL ? "--enable-unsafe-swiftshader" : "--disable-webgl"] })
        const p = await browser.newPage({ viewport, recordVideo: dir ? { dir, size: viewport } : undefined })
        const errors = []
        p.on("pageerror", (e) => {
            if (!errors.length) console.error(e.stack)
            errors.push(e.message)
        })
        t.after(async () => {
            await p.close()
            if (dir) await p.video().saveAs(`${dir}/${name}.webm`)
            await browser.close()
            assert.deepEqual(errors.slice(0, 1), [])
        })
        await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
        await p.goto(url, { waitUntil: "domcontentloaded" })
        const click = (name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
        const wait = (fn) =>
            p.waitForFunction(fn, null, { timeout }).catch(async (e) => {
                console.error(String(fn), await p.evaluate(() => [window.h?.x, window.h?.y, window.h?.mana, window.log?.slice(-4)]))
                throw e
            })
        await p.evaluate(`window.watchRange = ${watchRange}`)
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            window.starts = 0
            EventBus.on("game-ready", (s) => {
                if (window.oldRing?.scene) throw Error('Range: previous ring survived restart')
                window.s = s
                window.h = s.playerTeam.getChildren()[0]
                watchRange(s, h)
                window.starts++
            })
            window.writes = []
            for (const action of ["setItem", "removeItem", "clear"]) {
                const orig = Storage.prototype[action]
                Storage.prototype[action] = function (key, ...args) {
                    if (!key || ["progress", "characters", "bench", "store", "gamerecords", "runjournal"].includes(key)) writes.push(key)
                    return orig.call(this, key, ...args)
                }
            }
        })
        await click("Jogar")
        await click("Aventura")
        await fillSeed(p, '42')
        await click(new RegExp(name, "i"))
        await p.locator("[data-testid=hero-grid] button[aria-pressed=true] img").evaluate((img) => img.decode())
        await click(/Iniciar aventura/i)
        await wait(() => window.h?.active && s.combatClock.nowMs > 0)
        await p.evaluate(async () => {
            if (h.target) throw Error('Expected no target on entry')
            s.graphicsQuality.setPreset('low')
            const frame = () => new Promise(resolve => s.events.once('postupdate', resolve))
            const range = h.attackRange, scale = h.scale
            const ring = s.rangeRing, draw = ring.strokeCircle
            let draws = 0
            ring.strokeCircle = function (...args) { draws++; return draw.apply(this, args) }
            h.attackRange = range + 1
            h.setScale(2)
            await frame()
            await frame()
            h.attackRange = range
            h.setScale(scale)
            const r=s.layout.room('chefe')
            window.center=[r.x*64+32,r.y*64+32]
            h.teleportTo(center[0]-100,center[1])
            await frame()
            h.teleportTo(...center)
            await frame()
            ring.strokeCircle = draw
            if (draws !== 2 || s.graphicsQuality.preset !== 'low') throw Error(`Range: unexpected redraw count ${draws}`)
        })
        await wait(() => Math.abs(s.view.y + s.view.height / 2 - h.y) < 2)
        await p.evaluate(require('./positionFoes.cjs'))
        await p.evaluate(observe)
        const shot = async (id) => {
            if (dir) await p.screenshot({ path: `${dir}/${name}-${id}.jpg` })
        }
        await shot("start")
        for (const keys of ["w", "wa", "a", "as", "s", "sd", "d", "dw"]) {
            const before = await p.evaluate(() => [h.x, h.y])
            for (const key of keys) await p.keyboard.down(key)
            await p.waitForFunction(
                ([keys, [x, y]]) =>
                    (!keys.includes("a") || h.x < x) &&
                    (!keys.includes("d") || h.x > x) &&
                    (!keys.includes("w") || h.y < y) &&
                    (!keys.includes("s") || h.y > y),
                [keys, before],
                { timeout },
            )
            for (const key of keys) await p.keyboard.up(key)
        }
        await p.evaluate(()=>{
            h.teleportTo(center[0]-150,center[1]);s.view=undefined
            // Isolate a basic hit before Explosion can eliminate its target.
            if(h.name==='megumin')h.mana=0
            foes[0].teleportTo(center[0]+100,center[1])
        })
        await p.mouse.move(viewport.width * 0.83, viewport.height / 2)
        await p.keyboard.down("d")
        await wait(() => h.x > center[0]-60)
        await p.keyboard.up("d")
        await wait(() => log.some(e => e.event === "damage" && e.target === foes[0].id && e.before > e.after))
        const first = await p.evaluate(() => log.find(e => e.event === "damage" && e.target === foes[0].id && e.before > e.after))
        assert.ok(first.feedback, JSON.stringify(first))
        t.diagnostic(
            JSON.stringify(
                await p.evaluate(() => ({ time: s.combatClock.nowMs, x: h.x, y: h.y, life: h.health, mana: h.mana, target: h.target?.id })),
            ),
        )
        await shot("combat")
        if (name !== 'Maximus') assert.ok(await p.evaluate(() => movingMarkers > 0))
        await p.keyboard.down("a")
        await wait(() => h.x < center[0]-85)
        await p.keyboard.up("a")
        await wait(() => log.some((e) => e.event === "end"))
        if (name !== "Maximus") {
            await wait(() => log.some((e) => e.event === "contact"))
            await p.mouse.move(viewport.width * 0.5, 80)
            await p.evaluate(()=>{
                foes[1].teleportTo(h.x+160,h.y-85);foes[2].teleportTo(h.x+175,h.y+60)
                foes[1].frozen=foes[2].frozen=true
            })
            for(const i of [1,2]){
                await p.mouse.move(...await p.evaluate(i=>[(foes[i].x-s.view.x)*s.camera.zoom,(foes[i].y-s.view.y)*s.camera.zoom],i))
                await p.waitForFunction(i=>h.target===foes[i]||!foes[i].active,i)
            }
        }
        if (name === "Laherce") await p.evaluate(require("./observeVolley.cjs"))
        else await p.evaluate(()=>{h.mana=h.maxMana})
        await wait(() => log.some((e) => e.event === "cast"))
        if (name !== "Laherce") await wait(() => log.some((e) => e.event === "fx" && e.frame >= 3))
        await shot("skill")
        if (name === "Laherce") await wait(() => window.volleyHit)
        else if (name === "Megumin") await wait(() => log.some((e) => e.event === "contact"))
        const events = await p.evaluate(() => log)
        if (dir) fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(events, null, 2))
        for (const { projectile: q, victim: v } of events.filter((e) => e.event === "contact")) {
            assert.ok(q.visible && q.active && q.alpha > 0 && q.scale > 0)
            assert.ok(Math.hypot(q.x - v.x, q.y - v.y) < 64)
        }
        await p.mouse.move(10, 10)
        await p.evaluate(()=>{
            window.door=s.layout.doors.find(d=>d.width===64&&!d.gate)
            h.teleportTo(door.x-90,door.y+32);s.view=undefined
        })
        await wait(() => !h.target && !foes.at(-1).target)
        await p.keyboard.down("d")
        await wait(() => h.body.right >= door.x-1)
        await p.keyboard.up("d")
        await shot("cover")
        await p.keyboard.down("s")
        await p.setViewportSize({ width: 1180, height: 700 })
        await wait(() => h.y >= door.y+85)
        await p.keyboard.up("s")
        await wait(() => s.camera.width === 1180)
        await p.setViewportSize(viewport)
        // Use open ground so a wall cannot mask a stuck key.
        await p.evaluate(() => h.teleportTo(door.x-120,door.y+64))
        await p.keyboard.down('d')
        await wait(() => h.body.velocity.x > 0 && h.x > door.x-110)
        await p.evaluate(() => window.dispatchEvent(new Event("blur")))
        await wait(() => s.scene.isPaused())
        const stopped = await p.evaluate(() => { checkRange(); return [h.x, h.y, s.physicsProgress.nowMs] })
        const { zone } = require('./inventoryCanvas.cjs')
        await zone(p, 'Continuar').click()
        await wait(() => !s.scene.isPaused())
        // Simulate releasing D in a different window: no keyup reaches the game.
        await p.waitForFunction(([x, y, step]) => {
            if (h.x !== x || h.y !== y || h.body.velocity.x || h.body.velocity.y) throw Error('Movement stuck after blur')
            return s.physicsProgress.nowMs > step + 100
        }, stopped, { timeout })
        await p.keyboard.up('d')
        await p.keyboard.down('a')
        await p.waitForFunction(x => h.x < x && h.body.velocity.x < 0, stopped[0], { timeout })
        await p.keyboard.up('a')
        await p.evaluate(() => checkRange())
        // Arrange a final incoming shot without replacing the damage or death path.
        await p.evaluate(async () => {
            const { Arrow } = await import('/src/game/objects/Projectile/Arrow.ts')
            window.armCleanup = () => {
                const finish = s.finishRound.bind(s)
                s.finishRound = () => {
                    s.finishRound = finish
                    window.pendingShot = new Arrow(s, h.x, h.y, h).fireAtAngle(0)
                    window.wasFlying = pendingShot.active && pendingShot.colliders.length > 0
                    finish()
                }
            }
            armCleanup()
            h.health = 1
            h.shield = 0
            foes.at(-1).teleportTo(h.x-72,h.y)
        })
        await p.mouse.move(10, 10)
        await wait(() => !h.active)
        await zone(p, 'Nova partida').waitFor()
        const released = () => wasFlying && s.scene.isPaused() && pendingShot.lifecycle.disposed && !pendingShot.active &&
            !pendingShot.colliders.length && !pendingShot.lifecycle.pendingTimers && !s.projectiles.getLength() && !s.perRoundFx.getLength() &&
            !s.children.list.some(c => c.lifecycle && 'isReleased' in c.lifecycle && !c.lifecycle.isReleased)
        await wait(released)
        await p.evaluate(() => {
            checkRange()
            const restart = s.scene.restart
            s.scene.restart = function (...args) {
                this.restart = restart
                if (oldRing.scene || s.events.listeners('postupdate').includes(s.syncIndicators)) throw Error('Range: missing cleanup')
                return restart.apply(this, args)
            }
        })
        await p.screenshot()
        await p.keyboard.press("r")
        await wait(() => starts === 2 && s.combatClock.nowMs > 0)
        await p.evaluate(require('./positionFoes.cjs'))
        await p.evaluate(() => {
            // Resolve the surplus groups through real damage. Leave the final melee
            // and ranged opponents for the pilot's automatic attacks at short range.
            armCleanup()
            for (const u of foes.slice(1,-1)) u.takeDamage(u.maxHealth*10,h,'true')
            for (const [i, u] of [foes[0],foes.at(-1)].entries()) {
                u.health = 1
                u.teleportTo(h.x + 44 + i * 8, h.y)
                u.frozen = true
            }
        })
        await p.mouse.move(viewport.width * 0.9, viewport.height / 2)
        await wait(() => s.enemyTeam.isWiped())
        assert.ok(await p.evaluate(()=>wasFlying&&s.encounter.phase==='playing'&&!s.scene.isPaused()))
        const initialX=await p.evaluate(()=>h.x)
        await p.keyboard.down('a');await p.waitForFunction(x=>h.x<x-50,initialX);await p.keyboard.up('a')
        await p.evaluate(() => checkRange())
        await p.screenshot()
        await p.keyboard.press('Escape')
        await zone(p, 'Reiniciar encontro').click()
        await wait(() => starts === 3 && s.combatClock.nowMs > 0)
        await p.evaluate(require('./positionFoes.cjs'))
        if (name === 'Maximus') {
            await p.evaluate(() => {
                window.skeleton = foes.find(u=>u.name==='skeleton')
                skeleton.teleportTo(h.x + 48, h.y)
                skeleton.target = h
                h.attackLocked = h.manaLocked = skeleton.attackLocked = true
                window.restPose = [skeleton.scale, skeleton.originY, skeleton.body.offset.y]
                skeleton.castAbility()
            })
            await wait(() => skeleton.scale > restPose[0])
            const lethal = await p.evaluate(() => {
                h.health = 1
                h.shield = 0
                skeleton.target = h
                skeleton.castAbility()
                window.slams = [...skeleton.slamTweens]
                return !h.active && slams.length > 0 && skeleton.abilityName === 'Slam'
            })
            assert.ok(lethal)
            await zone(p, 'Nova partida').waitFor()
            await wait(() => s.scene.isPaused())
            assert.ok(await p.evaluate(() => skeleton.active && !skeleton.slamTweens.size &&
                slams.every(tween => !s.tweens.getTweensOf(skeleton).includes(tween)) &&
                [skeleton.scale, skeleton.originY, skeleton.body.offset.y].every((v,i) => v === restPose[i])))
        } else {
            await p.evaluate(observe)
            await p.evaluate(()=>{h.teleportTo(...center);s.view=undefined})
            if (name === 'Megumin') {
                await p.evaluate(() => {
                    h.attackLocked = true
                    foes[0].teleportTo(h.x + 150, h.y)
                    foes[1].teleportTo(h.x + 105, h.y - 35)
                    for (const enemy of foes) enemy.frozen = true
                    h.mana = h.maxMana
                })
                await p.mouse.move(viewport.width * 0.8, viewport.height / 2)
                await wait(() => log.some(e => e.event === 'cast') && !s.children.list.some(c => c.sprite === 'explosion' && c.active))
                const hits = await p.evaluate(() => ({
                    expected: foes.slice(0,2).map(u => u.id),
                    actual: log.filter(e => e.event === 'damage' && e.source === h.abilityName),
                }))
                assert.deepEqual(hits.actual.map(e => e.target), hits.expected)
                for (const e of hits.actual) assert.ok(e.before > e.after && e.feedback, JSON.stringify(e))
                t.diagnostic(JSON.stringify(hits))
            } else {
                await p.evaluate(async () => {
                    const { Arrow } = await import('/src/game/objects/Projectile/Arrow.ts')
                    h.attackLocked = true
                    h.teleportTo(center[0]-100,center[1])
                    foes[0].teleportTo(center[0]+160,center[1]+10)
                    for (const enemy of foes) enemy.frozen = true
                    window.shot = new Arrow(s, h.x, h.y, h).fireAtAngle(0)
                })
                await wait(() => !shot.active)
                const interception = await p.evaluate(() => log.filter(e => e.event === 'contact' && e.target === foes[0].id && e.before > e.after))
                assert.equal(interception.length, 1)
                t.diagnostic(JSON.stringify(interception))
                await p.evaluate(async () => {
                    const { Arrow } = await import('/src/game/objects/Projectile/Arrow.ts')
                    h.teleportTo(door.x-100,door.y+64)
                    foes[0].frozen=false
                    foes[0].teleportTo(door.x+120,door.y+64)
                    foes[0].frozen=true
                    if(h.control.clearLine(h,foes[0]))throw Error('Porta não bloqueou a mira')
                    window.shot = new Arrow(s, h.x, h.y, h).fireAtAngle(0,h.x,h.y)
                })
                await wait(() => !shot.active)
                assert.ok(await p.evaluate(() => shot.lifecycle.hasHitWall))
                assert.equal(await p.evaluate(() => log.filter(e => e.event === 'contact').length), 1)
                await p.evaluate(async () => {
                    const { Arrow } = await import('/src/game/objects/Projectile/Arrow.ts')
                    window.shot = new Arrow(s, door.x-.1,door.y+115,h).fireAtAngle(-Math.PI / 2,door.x-.1,door.y+115)
                })
                await wait(() => !shot.active || shot.body.center.y < door.y+25)
                const edge = await p.evaluate(() => ({ active: shot.active, wall: shot.lifecycle.hasHitWall,
                    circle: shot.body?.isCircle, radius: shot.body?.halfWidth, center: shot.body?.center, right: shot.body?.right }))
                t.diagnostic(JSON.stringify(edge))
                const left=await p.evaluate(()=>door.x)
                assert.ok(edge.active && !edge.wall && edge.circle && edge.radius === 0 && edge.center.x < left && edge.right > left)
            }
            await p.evaluate(() => {h.teleportTo(door.x-100,door.y+64);s.view=undefined})
            await wait(() => s.camera.worldView.contains(door.x,door.y+64))
            await p.evaluate(async (fire) => {
                const { Fireball } = await import('/src/game/objects/Projectile/Fireball.ts')
                const { Arrow } = await import('/src/game/objects/Projectile/Arrow.ts')
                const projectile = new (fire ? Fireball : Arrow)(s, door.x-37,h.y,h).fireAtAngle(0,door.x-37,h.y)
                const original = s.onHitFx
                window.wallImpact = undefined
                s.onHitFx = function (...args) {
                    const fx = original.apply(this, args)
                    if (projectile.lifecycle.hasHitWall) {
                        s.onHitFx = original
                        const step = s.physicsProgress.nowMs
                        s.events.once('postupdate', () => {
                            const visual = fire ? fx : projectile
                            window.wallImpact = { step, x: visual.x, y: visual.y, visible: visual.visible && visual.alpha > 0,
                                lodged: !fire && !projectile.body.enable }
                        })
                    }
                    return fx
                }
            }, name === 'Megumin')
            await wait(() => window.wallImpact)
            const impact = await p.evaluate(() => wallImpact)
            t.diagnostic(JSON.stringify(impact))
            const bounds=await p.evaluate(()=>door)
            assert.ok(impact.visible && Math.abs(impact.x - bounds.x) < 1e-6 && Math.abs(impact.y - bounds.y-64) < 1e-6)
            if (name === 'Laherce') assert.ok(impact.lodged)
            await p.keyboard.press('Escape')
        }
        const confirm = await p.evaluate(() => s.adventureHud.view.phase !== 'defeat')
        await zone(p, 'Trocar de herói').click()
        if (confirm) await zone(p, 'Confirmar').click()
        await wait(() => !oldRing.scene)
        await click(/Voltar/i)
        await click(/Voltar/i)
        assert.ok(await p.getByRole("button", { name: "Continuar" }).isDisabled())
        assert.deepEqual(await p.evaluate(() => writes), [])
    })
