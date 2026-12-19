import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode = "canvas"] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.setDefaultTimeout(360000)
page.on("pageerror", console.error)
const requests = []
page.on("request", (r) => {
    if (/particles\/(rig\/)?holy(bolt|_beam|-heal)/.test(r.url())) requests.push(new URL(r.url()).pathname)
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
await page.goto("http://127.0.0.1:7717/")
await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((button) => button.click())
await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
const { frames, ...data } = await page.evaluate(
    async ({ mode, focus }) => {
        game.loop.sleep()
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const Phaser = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name))
            .default
        const s = game.scene.getScene("Game")
        if (!!game.renderer.gl !== (mode === "webgl")) throw Error("renderer")
        for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
        const { themes } = await import("/src/game/systems/Arena/ArenaThemeRegistry.ts")
        const { Holybolt } = await import("/src/game/objects/Projectile/Holybolt.ts")
        const { HolyTrait } = await import("/src/game/systems/Traits/HolyTrait.ts")
        const { MagicShieldFx } = await import("/src/game/fx/MagicShieldFx.ts")
        const theme = themes[focus ? focus - 1 : Number(mode === "webgl")].id
        s.applyArenaTheme({ theme, seed: 42 })
        s.playerTeam.maxBoardWith = () => 5 // fixture: five level-one units on floor one
        const units = ["melo", "lalatina", "dranho", "iago", "megumin", "armored_skeleton", "skeleton"].map((name, i) => {
            const u = i < 5 ? CharacterRegistry.create(name, s, name) : MonsterRegistry.create(name, s)
            ;(i < 5 ? s.playerTeam : s.enemyTeam).add(u)
            u.refreshStats()
            u.body.reset(300 + (i % 2) * 84, i < 4 ? 420 : 330)
            return u
        })
        if (!s.roundFlow.start() || s.state !== "fighting") throw Error("round")
        const [melo, lala, dranho, iago, meg, a, b] = units
        s.physics.world.setFPS(60)
        s.physics.world._elapsed = 0
        const events = [],
            frames = [],
            samples = []
        let step = 0,
            time = performance.now(),
            seed = 114,
            rollSeed = 114
        Phaser.Math.RND.sow(["114"])
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        for (const [index, u] of units.entries()) {
            u.body.reset(
                ...[
                    [384, 420],
                    [324, 497],
                    [369, 497],
                    [414, 497],
                    [465, 497],
                    [384, 277],
                    [527, 420],
                ][index],
            )
            u.maxHealth = 5000
            u.health = [4800, 1200, 600, 900, 4200, 5000, 5000][index]
            u.hud.showHealth()
            const heal = u.heal.bind(u)
            u.heal = (amount, plot) => {
                const hp = u.health
                heal(amount, plot)
                events.push([step, u.name, "heal", plot?.healer.name, plot?.source, amount, u.health - hp, u.x, u.y])
            }
            u.stopMoving()
            u.update = u.selfUpdate = () => {}
            u.manaLocked = true
            // Keep random inputs to the real combat formula independent of ambient FX.
            const roll = u.calculateDamage.bind(u)
            u.calculateDamage = (...args) => {
                const ambient = Math.random
                Math.random = () => (rollSeed = (Math.imul(rollSeed, 1664525) + 1013904223) >>> 0) / 4294967296
                try {
                    return roll(...args)
                } finally {
                    Math.random = ambient
                }
            }
            const take = u.takeDamage.bind(u)
            u.takeDamage = (...args) => {
                const damage = take(...args)
                events.push([step, index, "hit", args[1].name, args[2], args[0], damage, u.health, u.shield, u.manaLocked])
                return damage
            }
        }
        melo.target = lala.target = meg.target = a
        Object.defineProperty(lala, "aura", { value: { placement: "back" }, configurable: true })
        const holy = new HolyTrait(["melo", "lalatina"])
        holy.startApplying([melo, lala])
        holy.removeFrom(melo)
        holy.removeFrom(lala)
        s.tweens.getDelta = () => 1000 / 60
        const crop = document.createElement("canvas")
        crop.width = 384
        crop.height = 352
        const live = () => s.children.list.filter((o) => o.active && ["holybolt", "holy_beam"].includes(o.texture?.key))
        const path = []
        const seen = new Set()
        const tick = () => game.step((time += 1000 / 60), 1000 / 60)
        for (let i = 0; i < 8; i++) tick()
        if (s.state !== "fighting") throw Error("ended early")
        const budget = s.graphicsQuality.lightBudget
        const illumination = []
        if (focus) {
            const speed = focus
            s.graphicsQuality.setPreset("high")
            s.setManualGameSpeed(speed)
            const bolt = new Holybolt(s, 242, 355, melo).fireAtAngle(0, 242, 355)
            for (let i = 0; i < 42 / speed; i++) {
                const { x, y } = bolt
                tick()
                if (!bolt.active) throw Error("short flight")
                illumination.push([speed, x, y, bolt.light?.x, bolt.light?.y, bolt.light?.radius, bolt.light?.intensity])
                crop.getContext("2d").drawImage(game.canvas, -192, -222)
                frames.push(crop.toDataURL().split(",")[1])
            }
            s.graphicsQuality.setPreset("low")
            if (bolt.light || !bolt.active || budget.inUse) throw Error("revoke")
            bolt.destroy()
            return { frames, illumination, theme }
        }
        for (const [preset, speed, count] of [
            ["normal", 1, 108],
            ["low", 2, 28],
            ["high", 1, 48],
        ]) {
            s.graphicsQuality.setPreset(preset)
            s.setManualGameSpeed(speed)
            if (preset === "high") s.graphicsQuality.lightBudget.setLimit(0)
            let peak = 0,
                lights = 0,
                used = 0,
                ms = 0
            for (let i = 0; i < count; i++, step++) {
                if (!i) {
                    for (let n = 0; n < 8; n++) new Holybolt(s, melo.x, melo.y, melo).fireAtAngle((n * Math.PI) / 4)
                    melo.manaLocked = false
                    melo.gainMana(melo.maxMana)
                    melo.manaLocked = true
                }
                if (step === 52) {
                    holy.tryApply(melo)
                    melo.startCastingAbility()
                    lala.castAbility()
                    meg.landAttack()
                    new MagicShieldFx(s, iago.x, iago.y, 0.4)
                }
                if (step === 60) {
                    melo.target = b
                    melo.landAttack()
                }
                for (const fx of live())
                    if (!seen.has(fx)) {
                        seen.add(fx)
                        events.push([
                            step,
                            "fx",
                            fx.sprite,
                            fx.x,
                            fx.y,
                            fx.depth,
                            fx.sprite === "holy_beam" ? fx.displayWidth : fx.rotation,
                        ])
                    }
                const bolts = live()
                    .filter((fx) => fx.sprite === "holybolt" && fx.light)
                    .map((fx) => [fx, fx.x, fx.y])
                used = Math.max(used, budget.inUse)
                const t = performance.now()
                tick()
                for (const [bolt, x, y] of bolts) {
                    if (!bolt.active) continue
                    if (bolt.light?.x !== x || bolt.light?.y !== y) throw Error("tracking")
                    if (step % 6 === 0) illumination.push([step, x, y, bolt.light.x, bolt.light.y])
                }
                if (step % 6 === 0)
                    for (const fx of live())
                        if (fx.sprite === "holybolt") {
                            const body = fx.body
                            path.push(
                                [step, fx.x, fx.y, body.center.x, body.center.y, body.width, body.halfWidth].map((x) => +x.toFixed(5)),
                            )
                        }
                ms += performance.now() - t
                peak = Math.max(peak, live().length)
                lights = Math.max(lights, live().filter((o) => o.light).length)
                if (step % 2 === 0) {
                    crop.getContext("2d").drawImage(game.canvas, -192, -222)
                    frames.push(crop.toDataURL().split(",")[1])
                }
            }
            samples.push({ preset, speed, peak, lights, used, capacity: budget.capacity, stepMs: ms / count })
        }
        melo.castAbility()
        melo.landAttack()
        s.resetFloor()
        if (live().length) throw Error("leak")
        return { frames, events, samples, path, theme, remaining: live().length, illumination, remainingLights: budget.inUse }
    },
    { mode, focus: /^(focus|unlit)[12]$/.test(label) ? Number(label.at(-1)) : 0 },
)
writeFileSync(`/out/${label}-${mode}.json`, JSON.stringify({ requests, ...data }, null, 2) + "\n")
frames.forEach((png, i) => writeFileSync(`${label}-${mode}-${i}.png`, Buffer.from(png, "base64")))
console.log(data.samples, data.events?.length, data.illumination.length)
await browser.close()
