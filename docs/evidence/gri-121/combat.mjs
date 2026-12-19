import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.setDefaultTimeout(180000)
page.on("pageerror", console.error)
const requests = []
page.on("request", (r) => {
    if (/particles\/rig\/(snowball|protective-frost)/.test(r.url())) requests.push(new URL(r.url()).pathname)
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
await page.goto("http://127.0.0.1:7621/")
await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((button) => button.click())
await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
const { frames, ...data } = await page.evaluate(
    async ({ mode, alternate, cadence }) => {
        game.loop.sleep()
        const s = game.scene.getScene("Game")
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const { FireHit } = await import("/src/game/fx/FireHit.ts")
        const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
        if (!!game.renderer.gl !== (mode === "webgl")) throw Error("renderer")
        if (alternate) {
            const { themes } = await import("/src/game/systems/Arena/ArenaThemeRegistry.ts")
            s.applyArenaTheme({ theme: themes[1].id, seed: 42 })
            s.graphicsQuality.setPreset("normal")
        }
        for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
        const players = ["jacrost", "jacrost", "maximus"].map((name, i) => CharacterRegistry.create(name, s, String(i)))
        const enemies = Array.from({ length: 3 }, () => MonsterRegistry.create("armored_skeleton", s))
        players.forEach((u) => s.playerTeam.add(u))
        enemies.forEach((u) => s.enemyTeam.add(u))
        s.requestStartRound()
        const minion = MonsterRegistry.create("armored_skeleton", s)
        s.enemyTeam.minions.add(minion)
        const units = [...players, ...enemies, minion],
            positions = [
                [246, 508],
                [490, 432],
                [364, 312],
                [490, 264],
                [285, 355],
                [395, 474],
                [411, 382],
            ]
        const [jac, other] = players,
            events = [],
            frames = [],
            path = [],
            states = []
        let step = 0,
            time = performance.now(),
            seed = 121
        P.Math.RND.sow(["121"])
        units.forEach((u, i) => {
            u.refreshStats()
            u.stopMoving()
            u.body.reset(...positions[i])
            u.idle()
            u.health = u.maxHealth = 5000
            u.manaLocked = true
            u.update = (_, delta) => {
                u.updateDepth()
                u.status.tick(delta)
                u.updateCharUi()
            }
            u.on("gain-shield", (v) => events.push([step, i, "gain", v, u.shield]))
            const roll = u.calculateDamage.bind(u),
                take = u.takeDamage.bind(u)
            u.calculateDamage = (...args) => {
                const ambient = Math.random
                Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
                try {
                    const result = roll(...args)
                    events.push([step, i, "roll", result.value, result.crit])
                    return result
                } finally {
                    Math.random = ambient
                }
            }
            u.takeDamage = (...args) => {
                const result = take(...args)
                events.push([step, i, "hit", args[2], result, u.health])
                return result
            }
        })
        s.physics.world.setFPS(60)
        s.physics.world._elapsed = 0
        s.physics.world.setFPS = () => s.physics.world
        s.tweens.getDelta = () => 1000 / 60
        const tick = () => game.step((time += 1000 / 60), 1000 / 60)
        const crop = document.createElement("canvas"),
            ctx = crop.getContext("2d")
        crop.width = 448
        crop.height = 360
        for (let i = 0; i < 8; i++) tick()
        jac.target = enemies[0]
        jac.landAttack()
        const shot = s.projectiles.getChildren()[0]
        if (cadence) {
            // Keep the original trajectory and midpoint comparison on its own timeline.
            other.castAbility()
            const sprites = s.children.list.filter((o) => /^fx-(snowball|protective-frost)$/.test(o.texture?.key))
            const tracks = sprites.map((o) => ({ key: o.texture.key, names: [o.frame.name] }))
            const deltas = []
            for (const [speed, steps] of [[1, 12], [2, 10], [1, 8]]) {
                s.setManualGameSpeed(speed)
                for (let i = 0; i < steps; i++) {
                    tick()
                    deltas.push(s.combatClock.frameDeltaMs)
                    sprites.forEach((sprite, index) => {
                        if (!sprite.active || sprite.anims.animationManager !== s.anims || sprite.anims.timeScale !== 1)
                            throw Error(`Unexpected animation clock: ${tracks[index].key}`)
                        tracks[index].names.push(sprite.frame.name)
                    })
                }
            }
            s.resetFloor()
            return { frames, deltas, tracks }
        }
        let peak = 0,
            lights = 0
        for (; step < 212; step++) {
            if (alternate && (step === 16 || step === 93)) {
                const freezeFrame = () =>
                    JSON.stringify(s.children.list.filter((o) => o.texture?.key?.startsWith("fx-")).map((o) => [o.x, o.y, o.frame.name]))
                const held = freezeFrame()
                game.scene.pause("Game")
                for (let i = 0; i < 10; i++) tick()
                if (held === "[]" || freezeFrame() !== held) throw Error("pause failed")
                game.scene.resume("Game")
            }
            if (step === 45) jac.castAbility()
            if (step === 56) other.castAbility()
            if (step === 104) new FireHit(s, 330, 400)
            if (step === 148) {
                s.graphicsQuality.setPreset("low")
                s.setManualGameSpeed(2)
            }
            if (step === 180) {
                s.graphicsQuality.setPreset("high")
                s.graphicsQuality.lightBudget.setLimit(0)
            }
            if (step === 190) jac.castAbility()
            if (step === 194) jac.emit("died", jac)
            tick()
            if (shot.active) path.push([step, shot.x, shot.y, shot.body.center.x, shot.body.center.y, shot.body.radius])
            const frozen = units.map((u) => +u.frozen).join("")
            if (states.at(-1)?.[1] !== frozen) states.push([step, frozen])
            peak = Math.max(peak, s.children.list.filter((o) => o.active && /^fx-(snowball|protective-frost)$/.test(o.texture?.key)).length)
            lights = Math.max(lights, s.graphicsQuality.lightBudget.inUse)
            if (mode === "canvas" && step % 2 === 0 && step < 166) {
                ctx.drawImage(game.canvas, -160, -185)
                if (shot.active && !alternate) {
                    ctx.beginPath()
                    ctx.arc(shot.body.center.x - 160, shot.body.center.y - 185, shot.body.radius, 0, 2 * Math.PI)
                    ctx.strokeStyle = "#40ff61"
                    ctx.stroke()
                }
                frames.push(crop.toDataURL().split(",")[1])
            }
        }
        s.resetFloor()
        const remaining = s.children.list.filter((o) => o.active && /^fx-(snowball|protective-frost)$/.test(o.texture?.key)).length
        return { frames, path, events, states, peak, lights, remaining, rng: P.Math.RND.state() }
    },
    { mode, alternate: label === "alternate", cadence: label === "cadence" },
)
writeFileSync(`/out/${label}-${mode}.json`, JSON.stringify({ requests, ...data }, null, 2) + "\n")
frames.forEach((f, i) => writeFileSync(`${label}-${i}.png`, Buffer.from(f, "base64")))
if (data.tracks) console.log(data.tracks.length, 'clips over', data.deltas.length, 'steps')
else console.log(data.events, data.states, data.path.length, data.peak)
await browser.close()
