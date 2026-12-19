import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const label = process.argv[2],
    gl = label.includes("webgl")
const browser = await chromium.launch({ args: gl ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"] })
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.on("pageerror", console.error)
page.setDefaultTimeout(300000)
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
await page.goto("http://127.0.0.1:7519/")
await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((b) => b.click())
await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam, undefined, { polling: 250 })
const { frames, ...result } = await page.evaluate(
    async ({ gl, preset }) => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
        const s = game.scene.getScene("Game"),
            frames = [],
            hits = [],
            effects = [],
            active = [],
            world = s.physics.world
        game.loop.sleep()
        s.graphicsQuality.setPreset(preset || "low")
        let step = 0,
            time = performance.now(),
            seed = 119,
            peak = 0
        P.Math.RND.sow(["119"])
        for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
        const hero = CharacterRegistry.create("arthas", s, "arthas")
        const units = [hero, ...Array.from({ length: 5 }, () => MonsterRegistry.create("skeleton", s))]
        units.slice(0, 5).forEach((u, i) => {
            ;(i ? s.enemyTeam : s.playerTeam).add(u)
            u.refreshStats()
        })
        s.requestStartRound()
        const [, target, edge, out, late, minion] = units
        s.enemyTeam.minions.add(minion)
        minion.refreshStats()
        const positions = [
            [315, 390],
            [384, 340],
            [547, 310],
            [210, 340],
            [565, 434],
            [592, 364],
        ]
        units.forEach((u, i) => {
            u.health = u.maxHealth = 50000
            u.update = () => {
                u.updateDepth()
                u.updateCharUi()
            }
            u.stopMoving()
            u.body.reset(...positions[i])
            u.idle()
            const take = u.takeDamage
            u.takeDamage = function (value, user, type, crit, ability, name) {
                hits.push([step, i, value, type, crit, ability, name])
                return take.apply(this, arguments)
            }
        })
        const calculate = hero.calculateDamage
        hero.calculateDamage = function (...args) {
            const old = Math.random
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            try {
                return calculate.apply(this, args)
            } finally {
                Math.random = old
            }
        }
        const angles = [0, Math.PI / 2, Math.PI / 4]
        const random = P.Math.FloatBetween
        P.Math.FloatBetween = (a, b) => (b === Math.PI * 2 && angles.length ? angles.shift() : random(a, b))
        world.setFPS(60)
        world._elapsed = 0
        world.setFPS = () => world
        const resources = () => [world.colliders.getActive().length, s.events.listenerCount("update"), s.graphicsQuality.lightBudget.inUse]
        const tick = () => {
            step++
            game.step((time += 1000 / 60), 1000 / 60)
            peak = Math.max(peak, resources()[2])
        }
        tick()
        const start = resources()
        hero.target = target
        const c = document.createElement("canvas")
        c.width = 416
        c.height = 320
        const ctx = c.getContext("2d")
        for (let i = 0; i < 190; i++) {
            if ([0, 70, 110].includes(i)) hero.castAbility()
            if (i === 85) minion.body.reset(544, 390)
            if (i === 108) {
                late.setScale(1.2)
                edge.setScale(0.9)
            }
            if (i === 128) late.body.reset(500, 410)
            if (!preset && i === 35) s.graphicsQuality.setPreset("normal")
            if (!preset && i === 80) s.graphicsQuality.setPreset("high")
            if (!preset && i === 140) s.graphicsQuality.setPreset("low")
            tick()
            for (const fx of s.children.list.filter((o) => /^(ice_slash|ice1|fx-froststrike(-wide)?|fx-icespike)$/.test(o.texture?.key))) {
                if (!active.includes(fx)) {
                    active.push(fx)
                    const a = fx.anims.currentAnim
                    effects.push({
                        step,
                        x: fx.x,
                        y: fx.y,
                        rotation: fx.rotation,
                        w: fx.displayWidth,
                        h: fx.displayHeight,
                        clip: [a.frames.length, a.frameRate],
                        bounds: fx.caster ? [fx.body.left, fx.body.top, fx.body.width, fx.body.height] : null,
                    })
                }
                if (fx.colliders.some((col) => col.active)) effects[active.indexOf(fx)].last = step
            }
            if ((preset && [8, 39, 82, 115].includes(i)) || (!gl && i < 150 && (i % 3 === 0 || (i >= 110 && i < 123)))) {
                ctx.drawImage(game.canvas, -176, -180)
                if (i === 84 || i === 87) {
                    for (const o of [active[2], target, edge, out, minion]) {
                        ctx.strokeStyle = o === active[2] ? "yellow" : o === out ? "red" : "lime"
                        ctx.strokeRect(o.body.left - 176, o.body.top - 180, o.body.width, o.body.height)
                    }
                }
                frames.push(c.toDataURL().split(",")[1])
            }
        }
        const end = resources(),
            rng = P.Math.RND.state()
        s.setManualGameSpeed(2)
        hero.castAbility()
        tick()
        s.changeState("idle")
        s.disposeRoundResources()
        for (let i = 0; i < 20; i++) tick()
        const remaining = s.children.list.filter((o) => o.active && o.caster === hero).length
        return { frames, effects, hits, start, end, peak, seed, rng, remaining, renderer: game.renderer.type }
    },
    { gl, preset: process.argv[3] }
)
await browser.close()
writeFileSync(`${process.env.EVIDENCE || "/out"}/${label}.json`, JSON.stringify(result, null, 2) + "\n")
frames.forEach((data, i) => writeFileSync(`${label}-${i}.png`, Buffer.from(data, "base64")))
console.log(result.effects, result.hits, result.start, result.end)
