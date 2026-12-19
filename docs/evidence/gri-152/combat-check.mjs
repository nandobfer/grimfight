import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const revision = process.argv[2]
for (const mode of process.argv[4] ? [process.argv[4]] : ["canvas", "webgl"]) {
    const browser = await chromium.launch({
        args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    })
    try {
        const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
        page.on("pageerror", console.error)
        page.setDefaultTimeout(120000)
        await page.addInitScript(() => {
            performance.setResourceTimingBufferSize(8000)
            Object.defineProperty(Object.prototype, "removeCanvas", {
                configurable: true,
                set(value) {
                    Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                    if (this.scene && this.anims && this.textures) window.game = this
                },
            })
        })
        if (revision === "trim") {
            await page.route(/\/(ludens-tempest|titanic-hydra)\.json(\?|$)/, async (route) => {
                const response = await route.fetch()
                const json = await response.json()
                json.frames[json.animations.play[0]].spriteSourceSize.x++
                await route.fulfill({ response, json })
            })
        }
        await page.goto(process.argv[3] ?? "http://localhost:18152")
        for (const name of ["Jogar", "Torre Infinita", /Clássico/, "Masmorra"])
            await page.getByRole("button", { name, exact: true }).click()
        await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
        const { frames, ...data } = await page.evaluate(
            async ({ mode, revision }) => {
                game.loop.sleep()
                const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
                const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
                const { ItemRegistry } = await import("/src/game/systems/Items/ItemRegistry.ts")
                const { TitanicHydraCone } = await import("/src/game/systems/Items/TitanicHydraCone.ts")
                const P = (await import(performance.getEntriesByType("resource").find((e) => e.name.includes("/phaser.js?")).name)).default
                const s = game.scene.getScene("Game"),
                    frames = [],
                    events = [],
                    probes = [],
                    counts = []
                const isolated = revision.startsWith("solo-")
                if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-titanic-hydra") !== !revision.endsWith("before"))
                    throw Error("revision")
                if (mode === "canvas") s.applyArenaTheme({ theme: "celestial-temple", seed: 42 })
                s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "normal")
                for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
                const positions = [
                    [204, 360],
                    [525, 535],
                    [360, 360],
                    [424, 360],
                    [400, 314],
                    [315, 398],
                    [488, 360],
                    [359, 489],
                ]
                if (revision === "angles") positions.push([700, 200], [700, 260], [700, 320], [700, 380])
                const units = positions.map(([x, y], i) => {
                    const u = i < 2 ? CharacterRegistry.create(i ? "laherce" : "lizwan", s, "p" + i) : MonsterRegistry.create("skeleton", s)
                    ;(i < 2 ? s.playerTeam : s.enemyTeam).add(u)
                    u.refreshStats()
                    u.body.reset(x, y)
                    return u
                })
                const [a, b, target] = units
                for (const [u, key] of [[a, "ludenstempest"], ...(isolated ? [] : [[a, "titanichydra"]]), [b, "titanichydra"]])
                    if (!u.requestEquip(ItemRegistry.create(key, s))) throw Error(key)
                s.requestStartRound()
                let step = 0,
                    now = performance.now(),
                    seed = 152,
                    draws = 0
                Math.random = () => {
                    draws++
                    return (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
                }
                P.Math.RND.sow(["152"])
                s.tweens.getDelta = () => 1000 / 60
                units.forEach((u, i) => {
                    u.update = u.selfUpdate = () => {}
                    u.stopMoving()
                    u.health = u.maxHealth = i < 2 ? 500 : 5000
                    u.teleportTo(...positions[i])
                    u.target = i < 2 ? target : a
                    u.critChance = 0
                    u.armor = 0
                    const take = u.takeDamage.bind(u)
                    u.takeDamage = (...args) => {
                        const loss = take(...args)
                        events.push([step, i, args[5], args[2], args[3], loss, u.health, draws])
                        return loss
                    }
                    u.on("cast", () => events.push([step, i, "cast", u.mana]))
                })
                const canvas = document.createElement("canvas")
                canvas.width = 420
                canvas.height = 360
                const keys = ["fx-ludens-tempest", "fx-titanic-hydra"]
                const live = () => s.children.list.filter((o) => keys.includes(o.texture?.key))
                function tick(capture) {
                    step++
                    now += 1000 / 60
                    if (!capture) return game.headlessStep(now, 1000 / 60)
                    game.step(now, 1000 / 60)
                    canvas.getContext("2d").drawImage(game.canvas, -160, -180)
                    frames.push(canvas.toDataURL().split(",")[1])
                    counts.push(keys.map((k) => live().filter((o) => o.texture.key === k).length))
                }
                function clip() {
                    for (let j = 0; j < 26; j++) tick(j % 2 === 0)
                }
                function probe(owner) {
                    const c = new TitanicHydraCone(owner, target)
                    probes.push({
                        step,
                        x: c.x,
                        y: c.y,
                        angle: c.angle,
                        r: c.radius,
                        half: c.halfAngle,
                        targets: units.slice(2).map((u) => [u.x, u.y, c.contains(u)]),
                    })
                }
                if (isolated) {
                    const equipment = [...a.items].map((item) => item.name)
                    a.landAttack()
                    for (let j = 0; j < 35; j++) tick(false)
                    for (let i = 0; i < 2; i++) {
                        a.regenMana((1000 * (a.maxMana - a.mana)) / a.manaPerSecond + 1)
                        clip()
                    }
                    return { frames, events, counts, equipment, remaining: live().length, mode, revision }
                }
                if (revision === "hud" || revision === "trim") {
                    for (const u of units) {
                        u.hud.updatePosition()
                        u.hud.redrawHealth()
                    }
                    a.landAttack()
                    for (let j = 0; j < 35; j++) tick(false)
                    a.regenMana((1000 * (a.maxMana - a.mana - a.manaPerAttack / 2)) / a.manaPerSecond)
                    a.onAttackLand("normal", target)
                    const clips = live().map((sprite) => {
                        const { frame, anims, texture } = sprite
                        if (frame !== anims.currentFrame.frame || frame !== texture.get(frame.name)) throw Error("frame")
                        return { key: texture.key, name: frame.name, x: frame.x, fps: anims.currentAnim.frameRate }
                    })
                    tick(false)
                    tick(true)
                    s.resetFloor()
                    return { frames, events, counts, clips, remaining: live().length, mode, revision }
                }
                if (revision === "angles") {
                    // Real Arcade flight and a lethal basic hit while other enemies live.
                    b.teleportTo(360, 212)
                    target.health = 1
                    b.landAttack()
                    if (live().length) throw Error("cone before flight")
                    for (let j = 0; j < 90 && !live().length; j++) tick(false)
                    if (target.active || !live().length) throw Error("missing lethal arrow " + JSON.stringify(events))
                    tick(true)
                    for (let j = 0; j < 25; j++) tick(false)
                    for (const angle of [Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 7]) {
                        const victim = units[3]
                        victim.teleportTo(360, 360)
                        b.teleportTo(victim.x - 150 * Math.cos(angle), victim.y - 150 * Math.sin(angle))
                        const c = new TitanicHydraCone(b, victim)
                        const points = [
                            [-8, 0],
                            [c.radius - 3, 0],
                            [c.radius, 0],
                            [c.radius + 3, 0],
                        ]
                        for (const sign of [-1, 1]) for (const offset of [-3, 3]) points.push([60, sign * (c.halfAngle + offset / 60)])
                        const targets = points.map(([d, t], j) => {
                            const u = units[4 + j]
                            u.teleportTo(c.x + d * Math.cos(c.angle + t), c.y + d * Math.sin(c.angle + t))
                            return { id: j + 4, x: u.x, y: u.y, inside: c.contains(u), before: u.health }
                        })
                        b.onAttackLand("normal", victim)
                        const [sprite] = live()
                        for (const p of targets) p.after = units[p.id].health
                        probes.push({ step, x: c.x, y: c.y, angle: c.angle, r: c.radius, half: c.halfAngle, targets })
                        if (!sprite || Math.cos(sprite.rotation - c.angle) < 0.999999 || sprite.x !== c.x || sprite.y !== c.y)
                            throw Error("pivot " + JSON.stringify([sprite?.x, sprite?.y, sprite?.rotation, c]))
                        tick(true)
                        s.disposeRoundResources()
                        if (live().length) throw Error("orphan")
                    }
                    s.resetFloor()
                    return { frames, events, counts, probes, remaining: live().length, mode, revision }
                }
                a.landAttack()
                for (let j = 0; j < 35; j++) tick(false)
                a.regenMana((1000 * (a.maxMana - a.mana)) / a.manaPerSecond + 1)
                clip()
                probe(b)
                b.onAttackLand("normal", target)
                clip()
                a.regenMana((1000 * (a.maxMana - a.mana - a.manaPerAttack / 2)) / a.manaPerSecond)
                probe(a)
                a.onAttackLand("normal", target)
                clip()
                probe(b)
                b.onAttackLand("normal", target)
                a.onAttackLand("normal", target)
                tick(true)
                s.setManualGameSpeed(2)
                s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "high")
                clip()
                s.setManualGameSpeed(1)
                s.graphicsQuality.setPreset("low")
                for (const u of units.slice(3)) u.setActive(false)
                target.health = 1
                b.onHit(target)
                tick(true)
                for (let j = 0; j < 32; j++) tick(false)
                s.disposeRoundResources()
                return { frames, events, counts, probes, remaining: live().length, draws, mode, revision }
            },
            { mode, revision },
        )
        const prefix = `/out/${revision}-${mode}`
        frames.forEach((f, i) => writeFileSync(`${prefix}-${i}.png`, Buffer.from(f, "base64")))
        writeFileSync(`${prefix}.json`, JSON.stringify(data))
        console.log(mode, data.events.length, data.remaining, data.counts.at(-1))
    } finally {
        await browser.close()
    }
}
