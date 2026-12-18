import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const label = process.argv[2]
const webgl = process.argv[3] === "webgl"
const browser = await chromium.launch({ args: webgl ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"] })
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.setDefaultTimeout(300000)
page.on("pageerror", console.error)
const loads = []
page.on("request", (r) => {
    if (r.url().includes("/particles/")) loads.push(new URL(r.url()).pathname)
})
await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(5000)
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
            if (this.scene && this.textures && this.anims) window.game = this
        },
    })
})
await page.goto(`http://127.0.0.1:${label === "before" ? 7513 : 7512}/`)
await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((button) => button.click())
await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam, undefined, { polling: 250 })
const data = await page.evaluate(async ({webgl, contact}) => {
    const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
    const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
    const { IceShard } = await import("/src/game/objects/Projectile/IceShard.ts")
    const { IceSpike } = await import("/src/game/fx/IceSpike.ts")
    const { FireHit } = await import("/src/game/fx/FireHit.ts")
    const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
    const s = game.scene.getScene("Game"),
        frames = {},
        hits = [],
        bounds = {},
        status = [],
        path = []
    game.loop.sleep()
    s.graphicsQuality.setPreset("low")
    let seed = 112,
        time = performance.now(),
        step = 0
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    P.Math.RND.sow(["112"])
    for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
    const units = ["jadis", "skeleton", "skeleton", "skeleton", "skeleton"].map((name, i) => {
        const u = i ? MonsterRegistry.create(name, s) : CharacterRegistry.create(name, s, "mage")
        ;(i ? s.enemyTeam : s.playerTeam).add(u)
        u.refreshStats()
        return u
    })
    const [mage, target, edge, late, out] = units
    // Ambient scene timers start before the replay. Give damage rolls a reproducible
    // stream and record every draw; Phaser.Math.RND remains the actual shared generator.
    let combatSeed = 112,
        peak = 0,
        lights = 0
    const rolls = [],
        resources = []
    const calculate = mage.calculateDamage
    mage.calculateDamage = function (...args) {
        const ambient = Math.random
        Math.random = () => {
            const value = (combatSeed = (Math.imul(combatSeed, 1664525) + 1013904223) >>> 0) / 4294967296
            rolls.push(value)
            return value
        }
        try {
            return calculate.apply(this, args)
        } finally {
            Math.random = ambient
        }
    }
    s.requestStartRound()
    const summon = MonsterRegistry.create("skeleton", s)
    s.enemyTeam.minions.add(summon)
    summon.refreshStats()
    units.push(summon)
    const places = [
        [384, 500],
        [384, 320],
        [565, 275],
        [632, 390],
        [135, 360],
        [610, 210],
    ]
    units.forEach((u, i) => {
        u.health = u.maxHealth = 50000
        u.update = (_, delta) => {
            u.updateDepth()
            u.status.tick(delta)
            u.updateCharUi()
        }
        u.stopMoving()
        u.body.reset(...places[i])
        u.idle()
        const take = u.takeDamage
        u.takeDamage = function (...args) {
            hits.push([step, i, args[0], args[2]])
            return take.apply(this, args)
        }
    })
    s.physics.world.setFPS(60)
    s.physics.world._elapsed = 0
    s.physics.world.setFPS = () => s.physics.world
    const counts = () => [
        s.physics.world.colliders.getActive().length,
        s.events.listenerCount("update"),
        s.events.listenerCount("postupdate"),
        s.graphicsQuality.lightBudget.inUse,
    ]
    const tick = () => {
        step++
        game.step((time += 1000 / 60), 1000 / 60)
        peak = Math.max(peak, s.children.list.filter((o) => o.active && /^(ice[12]|blizzard|frozen|fx-)/.test(o.texture?.key)).length)
        lights = Math.max(lights, s.graphicsQuality.lightBudget.inUse)
    }
    const snap = (name) => {
        if (webgl) return
        const c = document.createElement("canvas")
        c.width = 544
        c.height = 560
        const ctx = c.getContext("2d")
        ctx.drawImage(game.canvas, -112, -80)
        if (name === "bounds") {
            ctx.strokeStyle = "lime"
            for (const o of s.children.list.filter((o) => o.damagedEnemies instanceof Set && o.body))
                ctx.strokeRect(o.body.left - 112, o.body.top - 80, o.body.width, o.body.height)
        }
        ;(frames[name] ??= []).push(c.toDataURL().split(",")[1])
    }
    const measure = (o) => [o.body.width, o.body.height, o.body.center.x - o.x, o.body.center.y - o.y].map((x) => +x.toFixed(5))
    if (contact) {
        const reno = CharacterRegistry.create("reno", s, "fifth")
        s.playerTeam.add(reno)
        reno.refreshStats()
        reno.update = () => {}
        reno.body.reset(200, 320)
        target.body.reset(470, 320)
        reno.idle()
        tick()
        reno.target = target
        for (let i = 0; i < 4; i++) {
            reno.landAttack()
            s.projectiles.getChildren().find(o => o.owner === reno).destroy()
        }
        reno.landAttack()
        const shot = s.projectiles.getChildren().find(o => o.owner === reno)
        for (let i = 0; i < 23; i++) {
            tick()
            path.push([step, shot.x, shot.body.right, target.body.left, shot.x + (shot.width * .68 + 60 - shot.displayOriginX) * shot.scaleX])
            if (i >= 10) snap('contact')
        }
        return {bounds:measure(shot),hits,path,frames,status:[],speed:shot.speed}
    }
    tick()
    resources.push(counts())
    mage.target = target
    mage.landAttack()
    const shard = s.projectiles.getChildren().find((o) => o.owner === mage)
    for (let i = 0; i < 60; i++) {
        tick()
        if (shard.active) {
            bounds.common = measure(shard)
            path.push([step, shard.x, shard.y, shard.rotation])
        }
        if (i % 6 === 0) snap("combat")
    }
    mage.castAbility()
    tick()
    const storm = s.children.list.find((o) => o.damagedEnemies instanceof Set && o.caster === mage)
    bounds.storm = measure(storm)
    snap("bounds")
    for (let i = 0; i < 430; i++) {
        if (i === 120) late.body.reset(565, 390)
        if (i === 70) summon.body.reset(564, 210)
        if (i === 30) target.body.reset(344, 350)
        tick()
        const current = units.slice(1).map((u) => !!u.frozen)
        if (JSON.stringify(status.at(-1)?.[1]) !== JSON.stringify(current)) status.push([step, current])
        if (i < 24 && i % 4 === 0) snap("loop")
        if ([0, 4, 9, 16, 27, 34, 50, 85, 94, 105].includes(i)) snap("freeze")
        if (i % 15 === 0 && i < 240) snap("combat")
        if (i === 40) s.graphicsQuality.setPreset("normal")
        if (i === 110) s.graphicsQuality.setPreset("high")
        if (i === 145) {
            mage.castAbility()
            new IceSpike(s, edge)
            new FireHit(s, 420, 300)
        }
        if (i === 192) s.graphicsQuality.setPreset("low")
        if (i >= 145 && i < 180 && i % 4 === 1) snap("simultaneous")
    }
    resources.push(counts())
    const reno = CharacterRegistry.create("reno", s, "archer")
    const shots = Array.from({ length: 8 }, (_, i) => new IceShard(s, 384, 240, mage).fireAtAngle((i * Math.PI) / 4, 384, 240))
    const big = new IceShard(s, 180, 480, reno, 500)
    reno.makeBigShot(big)
    big.fireAtAngle(0, 180, 480)
    for (let i = 0; i < 24; i++) {
        tick()
        if (big.active) bounds.big = measure(big)
        if (i % 2 === 0) snap("flight")
    }
    return {
        bounds,
        hits,
        path,
        status,
        frames,
        renderer: game.renderer.type,
        angles: shots.map((x) => +x.rotation.toFixed(10)),
        rng: P.Math.RND.state(),
        rolls,
        resources,
        peak,
        lights,
    }
}, {webgl, contact: label.startsWith('reno-')})
await browser.close()
const { frames, ...report } = data
console.log(report.bounds, report.status, report.hits.length)
for (const [name, rows] of Object.entries(frames))
    rows.forEach((row, i) => writeFileSync(`${label}-${name}-${i}.png`, Buffer.from(row, "base64")))
writeFileSync(`/out/${label}${webgl ? "-webgl" : ""}.json`, JSON.stringify({ ...report, loads: loads.sort() }, null, 2) + "\n")
