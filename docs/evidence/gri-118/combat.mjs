import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode = "canvas", scenario = "controlled"] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.setDefaultTimeout(360000)
page.on("pageerror", console.error)
const requests = []
page.on("request", (r) => {
    if (/particles\/(rig\/)?(dark[-_]slash|magic[-_]circle2?)\./.test(r.url())) requests.push(new URL(r.url()).pathname)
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
await page.goto("http://127.0.0.1:7618/")
await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((b) => b.click())
await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
const { frames, ...data } = await page.evaluate(
    async ({ mode, scenario }) => {
        game.loop.sleep()
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const { ItemRegistry } = await import("/src/game/systems/Items/ItemRegistry.ts")
        const { ASCENSION_DELAY_MS } = await import("/src/game/systems/Items/TalismanOfAscensionRules.ts")
        const { themes } = await import("/src/game/systems/Arena/ArenaThemeRegistry.ts")
        const Phaser = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
        const s = game.scene.getScene("Game"),
            auto = scenario === "auto"
        if (!!game.renderer.gl !== (mode === "webgl")) throw Error("renderer")
        if (auto) s.applyArenaTheme({ theme: themes[1].id, seed: 42 })
        for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
        const units = ["zairon", "megumin", "skeleton_necromancer", "armored_skeleton", "skeleton"].map((name, i) => {
            const u = i < 2 ? CharacterRegistry.create(name, s, name) : MonsterRegistry.create(name, s)
            ;(i < 2 ? s.playerTeam : s.enemyTeam).add(u)
            u.refreshStats()
            u.body.reset(s.arena.x + i * 35, s.arena.y + (i < 2 ? 70 : -70))
            return u
        })
        const [z, m, n, a, b] = units
        if (!auto) {
            z.equipItem(ItemRegistry.create("unendingdespair", s), true)
            m.equipItem(ItemRegistry.create("talismanofascension", s), true)
        }
        s.requestStartRound()
        const events = [],
            frames = [],
            samples = [],
            clips = {},
            seen = new Set()
        let time = performance.now(),
            seed = 118,
            step = 0
        Phaser.Math.RND.sow(["118"])
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        const x = s.arena.x,
            y = s.arena.y
        s.cameras.main.setZoom(1).centerOn(x, y)
        const freeze = (u) => {
            u.stopMoving()
            u.update = u.selfUpdate = () => {}
            u.manaLocked = true
        }
        for (const [i, u] of units.entries()) {
            const [dx, dy] = [
                [-64, 54],
                [91, 79],
                [84, -75],
                [-74, 3],
                [-26, 12],
            ][i]
            u.teleportTo(x + dx, y + dy)
            u.health = u.maxHealth = 2000
            if (!auto) freeze(u)
            const take = u.takeDamage.bind(u)
            u.takeDamage = (...args) => {
                const result = take(...args)
                events.push([step, "hit", i, args[1].name, args[2], args[0], result, u.health])
                return result
            }
        }
        z.target = a
        n.target = z
        m.target = n
        const summon = (master, dx, dy) => {
            master.randomPointAround = () => ({ x: x + dx, y: y + dy })
            master.castAbility()
            const child = master.team.minions.getChildren().at(-1)
            freeze(child)
            events.push([step, "spawn", master.name, child.name, child.x, child.y, child.scale, child.depth, Phaser.Math.RND.state()])
        }
        const live = () => s.children.list.filter((o) => ["dark_slash", "magic_circle2"].includes(o.texture?.key))
        const crop = document.createElement("canvas")
        crop.width = 384
        crop.height = 320
        s.tweens.getDelta = () => 1000 / 60
        const tick = () => game.step((time += 1000 / 60), 1000 / 60)
        for (let i = 0; i < 5; i++) tick()
        for (const [preset, speed, count] of auto
            ? [["normal", 2, 300]]
            : [
                  ["normal", 1, 150],
                  ["low", 2, 36],
                  ["high", 1, 42],
              ]) {
            s.graphicsQuality.setPreset(preset)
            s.setManualGameSpeed(speed)
            if (preset === "high") s.graphicsQuality.lightBudget.setLimit(0)
            let peak = 0,
                lights = 0
            for (let i = 0; i < count; i++, step++) {
                if (!auto) {
                    if ([0, 36, 74, 117, 150, 186].includes(step)) z.landAttack()
                    if (step === 30) summon(z, -126, 6)
                    if (step === 59) summon(z, 4, 69)
                    if (step === 79) summon(n, 20, -47)
                    if (step === 100) summon(z, -118, 87)
                    if (step === 112) m.castAbility()
                    if (step === 130) {
                        z.gainShield(10)
                        z.takeDamage(100, a, "normal")
                    }
                    if (step === 144) s.combatClock.advance(ASCENSION_DELAY_MS)
                    if (step === 151 || step === 190) summon(n, 135, -12)
                }
                tick()
                for (const fx of live())
                    if (!seen.has(fx)) {
                        seen.add(fx)
                        const anim = fx.anims.currentAnim
                        clips[fx.sprite] = { fps: anim.frameRate, frames: anim.frames.map((f) => f.textureFrame), ms: anim.duration }
                        events.push([
                            step,
                            "fx",
                            fx.sprite,
                            fx.x,
                            fx.y,
                            fx.scaleX,
                            fx.depth,
                            fx.displayWidth,
                            fx.displayHeight,
                            fx.originX,
                            fx.originY,
                        ])
                    }
                peak = Math.max(peak, live().length)
                lights = Math.max(lights, live().filter((o) => o.light).length)
                if (step % 3 === 0) {
                    crop.getContext("2d").drawImage(game.canvas, 192 - game.canvas.width / 2, 160 - game.canvas.height / 2)
                    frames.push(crop.toDataURL().split(",")[1])
                }
            }
            samples.push({ preset, speed, peak, lights })
        }
        if (!auto) z.landAttack()
        s.resetFloor()
        if (live().length) throw Error("leak")
        return { frames, clips, events, samples, remaining: live().length }
    },
    { mode, scenario },
)
const prefix = `${label}-${mode}-${scenario}`
writeFileSync(`/out/${prefix}.json`, JSON.stringify({ requests, ...data }, null, 2) + "\n")
frames.forEach((png, i) => writeFileSync(`${prefix}-${i}.png`, Buffer.from(png, "base64")))
console.log(data.clips, data.samples, data.events.length)
await browser.close()
