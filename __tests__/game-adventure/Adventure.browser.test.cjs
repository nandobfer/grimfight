const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const timeout = 60000
const dir = process.env.ADVENTURE_SHOTS
const viewport = { width: Number(process.env.WIDTH || 1366), height: Number(process.env.HEIGHT || 768) }
const url = process.env.PREVIEW_URL || "http://localhost:6193"
const fs = require("node:fs")

// Observe the running game; timestamps are simulation milliseconds, including
// the Arcade step that delivered a projectile, before onHit can destroy it.
function observe() {
    window.log = []
    window.foes = s.enemyTeam.getChildren()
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
            const result = damage(...args)
            const text = s.children.list.findLast((c) => c.front && c.visible)
            at("damage", {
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
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            window.starts = 0
            EventBus.on("game-ready", (s) => {
                window.s = s
                window.h = s.playerTeam.getChildren()[0]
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
        await click(new RegExp(name, "i"))
        await p.locator("button[aria-pressed=true] img").evaluate((img) => img.decode())
        await click(/Iniciar aventura/i)
        await wait(() => window.h?.active && s.combatClock.nowMs > 0)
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
        await p.evaluate(() => h.teleportTo(480, 800))
        await p.mouse.move(viewport.width * 0.83, viewport.height / 2)
        await p.keyboard.down("d")
        await wait(() => h.x > 670)
        await p.keyboard.up("d")
        await wait(() => log.some((e) => e.event === "damage"))
        t.diagnostic(
            JSON.stringify(
                await p.evaluate(() => ({ time: s.combatClock.nowMs, x: h.x, y: h.y, life: h.health, mana: h.mana, target: h.target?.id })),
            ),
        )
        await shot("combat")
        await p.keyboard.down("a")
        await wait(() => h.x < 645)
        await p.keyboard.up("a")
        await wait(() => log.some((e) => e.event === "end"))
        if (name !== "Maximus") {
            await wait(() => log.some((e) => e.event === "contact"))
            await p.mouse.move(viewport.width * 0.5, 80)
            await p.evaluate(() => h.teleportTo(1110, 800))
            await wait(() => Math.abs(s.view.x + s.view.width / 2 - h.x) < 5)
            await p.mouse.move(viewport.width * 0.8, viewport.height * 0.3)
            await wait(() => h.target === foes[1] || !foes[1].active)
            await p.mouse.move(viewport.width * 0.8, viewport.height * 0.54)
            await wait(() => h.target === foes[2] || !foes[2].active)
            if (name === "Laherce") {
                await p.keyboard.down("a")
                await wait(() => h.x < 1035)
                await p.keyboard.up("a")
            }
        }
        await wait(() => log.some((e) => e.event === "cast"))
        if (name !== "Laherce") await wait(() => log.some((e) => e.event === "fx" && e.frame >= 3))
        await shot("skill")
        if (name !== "Maximus") await wait(() => log.some((e) => e.event === "contact"))
        const events = await p.evaluate(() => log)
        if (dir) fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(events, null, 2))
        for (const { projectile: q, victim: v } of events.filter((e) => e.event === "contact")) {
            assert.ok(q.visible && q.active && q.alpha > 0 && q.scale > 0)
            assert.ok(Math.hypot(q.x - v.x, q.y - v.y) < 64)
        }
        await p.mouse.move(10, 10)
        await p.evaluate(() => h.teleportTo(1400, 700))
        await wait(() => !h.target && !foes.at(-1).target)
        await p.keyboard.down("d")
        await wait(() => h.body.right >= 1499)
        await p.keyboard.up("d")
        await shot("cover")
        await p.keyboard.down("s")
        await wait(() => h.y >= 800)
        await p.keyboard.up("s")
        await p.setViewportSize({ width: 1180, height: 700 })
        await wait(() => s.camera.width === 1180)
        await p.setViewportSize(viewport)
        await p.evaluate(() => window.dispatchEvent(new Event("blur")))
        await wait(() => s.scene.isPaused())
        await click(/Continuar/i)
        await wait(() => !s.scene.isPaused())
        // Arrange a final incoming shot without replacing the damage or death path.
        await p.evaluate(() => {
            h.health = 1
            h.shield = 0
            h.teleportTo(1700, 800)
        })
        await p.mouse.move(10, 10)
        await wait(() => !h.active)
        await p.getByText("Derrota", { exact: true }).waitFor()
        await p.screenshot()
        await p.keyboard.press("r")
        await wait(() => starts === 2 && s.combatClock.nowMs > 0)
        await p.evaluate(() => {
            // Start each opponent in finishing range; only combat can end the encounter.
            for (const [i, u] of s.enemyTeam.getChildren().entries()) {
                u.health = 1
                u.teleportTo(h.x + 44 + i * 3, h.y)
            }
        })
        await p.mouse.move(viewport.width * 0.9, viewport.height / 2)
        await wait(() => s.enemyTeam.isWiped())
        await p.getByText("Vitória", { exact: true }).waitFor()
        await p.screenshot()
        await click(/Trocar de herói/i)
        await click(/Voltar/i)
        await click(/Voltar/i)
        assert.ok(await p.getByRole("button", { name: "Continuar" }).isDisabled())
        assert.deepEqual(await p.evaluate(() => writes), [])
    })
