import assert from "node:assert/strict"
import { writeFileSync } from "node:fs"
import { chromium } from "playwright"
import { PNG } from "pngjs"

const url = process.env.GF_URL ?? "http://localhost:7198/"
const threshold = 30
const tolerance = 2
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const report = []

// Compare the actual raster on black against the approved sector in world pixels.
function measure(png, degrees, [vx, vy]) {
    const { width, data } = PNG.sync.read(png)
    const angle = degrees * Math.PI / 180
    const dx = Math.cos(angle), dy = Math.sin(angle)
    const origin = [vx - 16 * dx, vy - 16 * dy]
    let painted = 0, expected = 0, missing = 0, spill = 0, extent = 0
    const edges = [0, 0, 0, 0]
    for (let x = 275; x < 494; x++) for (let y = 275; y < 494; y++) {
        const a = x + 0.5 - origin[0], b = y + 0.5 - origin[1]
        const along = dx * a + dy * b, across = dx * b - dy * a
        const r = Math.hypot(a, b)
        const margin = Math.min(80 - r, (along - Math.abs(across)) / Math.SQRT2)
        const i = (y * width + x) * 4
        if (margin >= -1e-8) expected++
        if (data[i] < threshold) {
            if (margin > tolerance) missing++
            continue
        }
        painted++
        extent = Math.max(extent, r)
        if (margin < -tolerance) spill++
        if (data[i] > 140 && Math.abs(along - Math.abs(across)) < 2 && r < 70) edges[Number(across > 0)]++
        if (data[i + 1] > 135 && r > 77) edges[2 + Number(across > 0)]++
    }
    const stats = { expected, painted, extent, missing, spill, edges }
    assert(missing === 0 && spill === 0 && edges.every(n => n > 10), JSON.stringify(stats))
    return stats
}

async function check(canvas) {
    const mode = canvas ? "canvas" : "webgl"
    const page = await browser.newPage({ hasTouch: canvas, viewport: { width: 1280, height: 900 } })
    const errors = []
    page.on("pageerror", error => { errors.push(error.message); console.error(error.message) })
    await page.addInitScript(() => {
        const games = []
        Object.defineProperty(Object.prototype, "removeCanvas", { configurable: true, set(value) {
            Object.defineProperty(this, "removeCanvas", { value, configurable: true, writable: true })
            if (this.scene && this.textures && this.anims) games.push(this)
        } })
        Object.defineProperty(window, "game100", { get: () => games.filter(g => g.canvas?.isConnected).at(-1) })
    })
    await page.goto(url)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game100?.scene.getScene("Game")?.playerTeam?.getLength())
    const actual = await page.evaluate(() => {
        const game = window.game100, s = game.scene.getScene("Game")
        s.loadPlayerCharacters(["arthas", "laherce", "lizwan"].map((name, i) => ({ name, level: 1, id: `hero-${i}`, items: i < 2 ? ["titanichydra"] : [] })))
        const [melee, archer, ally] = s.playerTeam.getChildren()
        for (const owner of [melee, archer]) {
            const item = [...owner.items][0]
            owner.unequipItem(item)
            owner.requestEquip(item)
            owner.refreshStats()
            owner.refreshStats()
        }
        const Enemy = s.enemyTeam.getChildren()[0].constructor
        s.enemyTeam.clear(true, true)
        const enemies = Array.from({ length: 11 }, () => {
            const unit = new Enemy(s)
            s.enemyTeam.add(unit)
            unit.refreshStats()
            return unit
        })
        for (const unit of [melee, archer, ally, ...enemies]) {
            unit.attackLocked = unit.moveLocked = unit.manaLocked = true
            unit.armor = unit.shield = unit.lifesteal = 0
            unit.critChance = -1
            unit.minDamageMultiplier = unit.maxDamageMultiplier = 1
            unit.maxHealth = unit.health = 1000
        }
        s.changeState("fighting")
        let steps = 0
        s.physics.world.on("worldstep", () => steps++)
        const graphics = () => s.children.list.filter(g => g.name === "titanic-hydra")
        const capture = () => new Promise(resolve => game.events.once("postrender", () => resolve(game.canvas.toDataURL().split(",")[1])))
        const visible = object => object?.active && object.visible && object.alpha > 0 && object.scaleX > 0 && object.scaleY > 0
        const require = (test, message) => { if (!test) throw Error(message) }
        const operations = new WeakMap()
        const create = s.add.graphics.bind(s.add)
        s.add.graphics = (...params) => {
            const g = create(...params)
            const counts = {}
            operations.set(g, counts)
            for (const key of ["lineTo", "arc", "fillPath", "strokePath", "fillTriangle"]) {
                const draw = g[key].bind(g)
                g[key] = (...args) => {
                    counts[key] = (counts[key] ?? 0) + 1
                    return draw(...args)
                }
            }
            return g
        }
        window.burst = async () => {
            melee.target = enemies[0]
            const shots = []
            for (let i = 0; i < 3; i++) {
                const prior = new Set(graphics()), hp = enemies[0].health
                melee.landAttack()
                const added = graphics().filter(g => !prior.has(g))
                require(added.length === 1 && visible(added[0]) && enemies[0].health < hp, "burst")
                shots.push(new Promise(resolve => added[0].once("destroy", resolve)))
            }
            require(graphics().length === 3, "overlapping hits")
            await Promise.all(shots)
            require(!graphics().length, "leaked burst")
        }
        window.finishWithHydra = async () => {
            const [victim, ...others] = enemies
            for (const unit of others) unit.active = false
            s.changeState("fighting")
            melee.teleportTo(336, 500)
            victim.teleportTo(384, 500)
            melee.target = victim
            victim.health = melee.attackDamage + 1
            const hits = []
            const original = victim.takeDamage
            victim.takeDamage = function (...args) {
                const hp = victim.health
                const result = original.apply(this, args)
                hits.push({ source: args[5] ?? "attack", hp, left: victim.health, state: s.state, at: s.combatClock.nowMs, steps })
                return result
            }
            melee.landAttack()
            victim.takeDamage = original
            require(hits.length === 2 && hits[0].source === "attack" && hits[0].left > 0 && hits[0].state === "fighting" &&
                hits[1].source === "Titanic Hydra" && hits[1].left <= 0 && hits[1].state === "idle", JSON.stringify(hits))
            const [g] = graphics()
            require(graphics().length === 1 && visible(g), "finishing cone removed before render")
            const ended = new Promise(resolve => g.once("destroy", () => resolve(s.combatClock.nowMs)))
            const full = await capture()
            require(s.cameras.main.renderList.includes(g) && visible(g), "cone missing from first rendered frame")
            const end = await ended
            require(!graphics().length, "leaked final hit")
            return { hits, end, full }
        }
        window.strike = async (degrees, ranged) => {
            const angle = degrees * Math.PI / 180, dx = Math.cos(angle), dy = Math.sin(angle)
            const holder = ranged ? archer : melee
            const place = (unit, x, y) => unit.teleportTo(384 + x * dx - y * dy, 384 + x * dy + y * dx)
            place(holder, ranged ? -180 : -48, 0)
            place(ranged ? melee : archer, -140, 115)
            const positions = [[0, 0], [40, 0], [16, 32], [16, -32], [16, 34], [16, -34], [ranged ? 63 : 64, 0], [66, 0], [-25, 0], [0, 32], [-12, 3], [26, -10]]
            const units = [...enemies, ally], victim = enemies[0]
            const hits = [], start = s.combatClock.nowMs
            const numbers = () => s.children.list.filter(o => o.front && o.back && visible(o))
            const before = units.map((u, i) => {
                place(u, ...positions[i])
                u.body.enable = i === 0
                u.setVisible([0, 1, 5, 9, 11].includes(i))
                const original = u.takeDamage
                u.takeDamage = function(...args) {
                    const prev = new Set(numbers()), hp = u.health
                    const damage = original.apply(u, args)
                    const number = numbers().find(n => !prev.has(n) && n.front.text === String(Math.round(damage)))
                    require(number && visible(number.back) && visible(number.front) && number.back.text === number.front.text &&
                        Math.abs(number.x - u.x) <= 2 && number.y === u.y - 18, `damage text ${i}`)
                    const hit = { i, at: s.combatClock.nowMs, step: steps, hp, left: u.health, source: args[5] ?? "attack", text: number.front.text }
                    if (ranged && !i && !args[5]) {
                        const arrow = s.children.list.find(o => o.owner === holder && o.texture?.key === "arrow")
                        require(visible(arrow), "invisible arrow")
                        const box = arrow.getBounds(), target = u.getBounds()
                        require(box.right >= target.left && box.left <= target.right && box.bottom >= target.top && box.top <= target.bottom, "arrow off target")
                        hit.arrow = [arrow.x, arrow.y, arrow.visible, arrow.alpha, arrow.scaleX, arrow.scaleY, arrow.body.x, arrow.body.y, arrow.body.width, arrow.body.height]
                    }
                    hits.push(hit)
                    return damage
                }
                return { hp: u.health, original }
            })
            holder.target = victim
            holder.updateFacingDirection()
            const done = new Promise(resolve => holder.once("afterAttack", resolve))
            holder.landAttack()
            if (ranged) place(victim, -1, 0)
            await done
            const [g] = graphics()
            require(graphics().length === 1 && visible(g), `cone count ${graphics().length}`)
            const targets = units.map((u, i) => {
                u.takeDamage = before[i].original
                const loss = before[i].hp - u.health
                const expected = [0, 1, 2, 3, 6, 10].includes(i)
                const bonus = hits.filter(h => h.i === i && h.source === "Titanic Hydra")
                require(bonus.length === Number(expected), `target ${i}: ${bonus.length} bonuses`)
                const damage = bonus[0]?.hp - bonus[0]?.left
                require(expected ? damage === holder.maxHealth * 0.03 : loss === 0, `target ${i}: bonus ${damage}, total ${loss}`)
                return [u.x, u.y, loss]
            })
            const data = { start, holder: [holder.x, holder.y], targets, hits, operations: operations.get(g), graphic: [g.x, g.y, g.rotation, g.alpha, g.scaleX, g.scaleY] }
            s.sys.pause()
            const full = await capture()
            const camera = s.cameras.main, old = camera.backgroundColor
            const hidden = s.children.list.filter(o => o !== g && o.visible)
            for (const o of hidden) o.visible = false
            camera.setBackgroundColor("#000000")
            const mask = await capture()
            camera.setBackgroundColor(old)
            for (const o of hidden) o.visible = true
            const ended = new Promise(resolve => g.once("destroy", () => resolve(s.combatClock.nowMs)))
            s.sys.resume()
            if (ranged) s.changeState("idle")
            data.end = await ended
            require(!graphics().length, "leaked sector")
            return { data, full, mask }
        }
        return game.renderer.gl ? "webgl" : "canvas"
    })
    assert.equal(actual, mode)
    for (const degrees of [0, 45, 90, 135, 180, 225, 270, 315, 0]) {
        const ranged = report.filter(r => r.mode === mode).length === 8
        const { data, full, mask } = await page.evaluate(([d, r]) => window.strike(d, r), [degrees, ranged])
        assert.deepEqual(data.operations, { lineTo: 3, arc: 3, fillPath: 1, strokePath: 3, fillTriangle: 3 })
        if (degrees <= 45) {
            const crop = new PNG({ width: 380, height: 240 })
            PNG.bitblt(PNG.sync.read(Buffer.from(full, "base64")), crop, 150, 250, 380, 240, 0, 0)
            writeFileSync(`${mode}-${ranged ? 'arrow' : degrees}.png`, PNG.sync.write(crop))
        }
        const stats = measure(Buffer.from(mask, "base64"), degrees, data.targets[0])
        console.log(mode, degrees, ranged, stats?.painted, data.end)
        report.push({ mode, degrees, ranged, stats, ...data })
        if (degrees === 315) await page.evaluate(() => window.burst())
    }
    const { full, ...finish } = await page.evaluate(() => window.finishWithHydra())
    const frame = PNG.sync.read(Buffer.from(full, "base64"))
    const crop = new PNG({ width: 380, height: 240 })
    PNG.bitblt(frame, crop, 150, 370, 380, 240, 0, 0)
    writeFileSync(`${mode}-finish.png`, PNG.sync.write(crop))
    // Look for both halves of the actual golden rim in the first composite after the kill.
    finish.rim = [-1, 1].map(side => {
        let count = 0
        for (let y = 1; y <= 55; y++) for (let x = 55; x <= 80; x++) {
            if (Math.abs(Math.hypot(x, y) - 79) > tolerance) continue
            const i = ((500 + side * y) * frame.width + 368 + x) * 4
            if (frame.data[i] > 200 && frame.data[i + 1] > 135 && frame.data[i + 2] < 150) count++
        }
        return count
    })
    assert(finish.rim.every(count => count > 50), JSON.stringify(finish))
    report.push({ mode, finish })
    assert.deepEqual(errors, [])
    await page.close()
}
try {
    await check(true)
    await check(false)
    writeFileSync("results.json", JSON.stringify(report, null, 2))
} finally {
    await browser.close()
}
