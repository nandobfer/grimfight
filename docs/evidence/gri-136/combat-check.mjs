import { chromium } from "playwright"
import { readFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"

const [, , revision, mode = "canvas"] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(120000)
    page.on("pageerror", console.error)
    await page.addInitScript((mode) => {
        performance.setResourceTimingBufferSize(4096)
        localStorage.setItem("graphics-preset", mode === "canvas" ? "low" : "normal")
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, configurable: true, writable: true })
                if (this.scene && this.textures && this.anims) window.game = this
            },
        })
    }, mode)
    await page.goto(process.env.GF_URL ?? "http://localhost:17436/")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...report } = await page.evaluate(async ({ extra, rng, accelerated }) => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const { default: Phaser } = await import(performance.getEntriesByType("resource").find((e) => e.name.includes("/phaser.js?")).name)
        const s = game.scene.getScene("Game"),
            frames = [],
            casts = [],
            smoke = [],
            hits = [],
            rolls = []
        game.loop.sleep()
        if (extra) s.applyArenaTheme({ theme: "celestial-temple", seed: 42 })
        s.tweens.getDelta = () => 1000 / 60
        for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
        const units = ["mordred", "mordred", "megumin", "skeleton", "skeleton"].map((name, i) => {
            const u = i < 3 ? CharacterRegistry.create(name, s, "u" + i) : MonsterRegistry.create(name, s)
            ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
            u.refreshStats()
            u.body.reset(260 + i * 60, i < 3 ? 490 : 280)
            return u
        })
        s.requestStartRound()
        const [a, b, m, t, v] = units
        let time = performance.now(),
            step = 0,
            phase
        for (const u of units) {
            u.update = u.selfUpdate = () => {}
            u.stopMoving()
            u.health = u.maxHealth = 50000
            const take = u.takeDamage.bind(u)
            u.takeDamage = (value, owner, type, crit, emit, name, ...rest) => {
                const numbers = () => s.children.list.filter((o) => o.visible && o.front && o.back)
                const previous = numbers()
                const hp = u.health,
                    result = take(value, owner, type, crit, emit, name, ...rest)
                if (
                    !rng && name === "Shadow Step" &&
                    !numbers().some(
                        (o) =>
                            !previous.includes(o) &&
                            [o.front, o.back].every((l) => l.visible && Number(l.text) === Math.round(hp - u.health))
                    )
                )
                    throw Error("damage text")
                if (name === "Shadow Step")
                    hits.push([phase, step, units.indexOf(owner), units.indexOf(u), owner.x, owner.y, owner.facing, hp - u.health, crit])
                return result
            }
        }
        const tick = (draw = false) => {
            step++
            time += 1000 / 60
            if (draw) game.step(time, 1000 / 60)
            else game.headlessStep(time, 1000 / 60)
        }
        for (let i = 0; i < 5; i++) tick()
        Phaser.Math.RND.sow(["136"])
        if (rng) {
            a.teleportTo(280, 490)
            t.teleportTo(455, 270)
            v.canBeTargeted = false
            t.facing = "down"
            if (a.minDamageMultiplier === a.maxDamageMultiplier) throw Error("constant damage")
            const original = Math.random
            let draws = 0
            if (accelerated) s.setManualGameSpeed(2)
            Math.random = () => {
                const value = ((++draws * 173) % 65537) / 65537
                return accelerated ? 0.4 + value * 0.2 : value
            }
            try {
                for (let i = 0; i < 13; i++) {
                    if (accelerated) {
                        // Eight low-preset jumps fill the emitter. At 350 ms all lifetimes (420–480 ms) remain.
                        if (i === 8) for (let frame = 0; frame < 21; frame++) tick()
                        if (i === 9) {
                            s.setManualGameSpeed(1.5)
                            for (let frame = 0; frame < 4; frame++) tick()
                        }
                        if (i === 12) for (let frame = 0; frame < 24; frame++) tick()
                    } else if (i === 10 || i === 12) {
                        for (let frame = 0; frame < (i === 10 ? 24 : 60); frame++) tick()
                    }
                    phase = `rng-${i}`
                    a.castAbility()
                    const afterCast = draws
                    const next = a.calculateDamage(a.attackDamage)
                    rolls.push({ afterCast, next, draws })
                }
            } finally {
                Math.random = original
            }
            return { frames, hits, rolls }
        }
        // Replay the same combat draws regardless of the old emitter's random particle speeds.
        Phaser.Math.Between = (lo, hi) => {
            rolls.push([lo, hi])
            return Math.floor((lo + hi) / 2)
        }
        Phaser.Math.FloatBetween = (lo, hi) => {
            rolls.push([lo, hi])
            return (lo + hi) / 2
        }
        const burst = s.particleBursts.burst.bind(s.particleBursts)
        s.particleBursts.burst = (style, x, y, n) => {
            if (style === "smoke") smoke.push([phase, step, x, y])
            return burst(style, x, y, n)
        }
        const sprite = s.add.sprite.bind(s.add)
        s.add.sprite = (x, y, key, ...args) => {
            if (key.startsWith("fx-shadow-step")) smoke.push([phase, step, x, y])
            return sprite(x, y, key, ...args)
        }
        const crop = document.createElement("canvas")
        crop.width = 448
        crop.height = 424
        if (extra) {
            const { Nightedge } = await import("/src/game/systems/Items/completed/Nightedge.ts")
            const item = new Nightedge(s)
            item.applyModifier(t)
            t.health = t.maxHealth = a.attackDamage * 5
            t.armor = 0
            v.canBeTargeted = false
            a.teleportTo(280, 490)
            t.teleportTo(455, 270)
            t.facing = "down"
            phase = "protection"
            a.castAbility()
            const fx = () => s.children.list.filter((o) => o.texture?.key.startsWith("fx-shadow-step"))
            if (t.canBeTargeted || smoke.length !== 3 || fx().length !== 2) throw Error("protection")
            const initial = fx().map((o) => o.frame.name)
            game.anims.pauseAll()
            for (let i = 0; i < 8; i++) tick()
            if (
                initial.join() !==
                fx()
                    .map((o) => o.frame.name)
                    .join()
            )
                throw Error("pause")
            game.anims.resumeAll()
            tick(true)
            crop.getContext("2d").drawImage(game.canvas, -148, -144)
            frames.push(crop.toDataURL().split(",")[1])
            for (let i = 0; i < 72; i++) tick()
            if (fx().length || s.particleBursts.reservedSmoke) throw Error("cleanup")
            s.roundFlow.tick(s.battleTimer.durationMs)
            if (!s.battleTimer.isExpired || s.anims.globalTimeScale !== s.battleTimer.overtimeSpeedMultiplier) throw Error("overtime")
            phase = "overtime"
            v.canBeTargeted = true
            a.castAbility()
            const positions = () =>
                fx()
                    .map((o) => [o.x, o.y])
                    .join()
            const fixed = positions()
            a.teleportTo(350, 400)
            v.teleportTo(470, 310)
            a.takeDamage(a.health * 2, v, "true")
            v.takeDamage(v.health * 2, b, "true")
            if (a.active || v.active || fx().length !== 2 || positions() !== fixed) throw Error("moving or dead units")
            let elapsed = 0
            const duration = Math.max(...fx().map((o) => o.texture.customData.clips.play.duration))
            while (fx().length && elapsed < 60) {
                tick()
                elapsed++
            }
            if (Math.abs(elapsed - (duration * 60) / 1000 / s.anims.globalTimeScale) > 1 || s.particleBursts.reservedSmoke)
                throw Error("speed " + elapsed)
            phase = "lethal"
            item.cleanup(t)
            t.canBeTargeted = true
            t.health = b.attackDamage * 4
            b.castAbility()
            if (s.state !== "idle" || fx().length !== 2) throw Error("last hit")
            tick(true)
            if (fx().length || s.particleBursts.reservedSmoke) throw Error("lethal cleanup")
            return { frames, smoke, hits, initial, elapsed }
        }
        for (phase of ["long", "short", "mixed", "none"]) {
            a.teleportTo(280, 490)
            b.teleportTo(490, 490)
            m.teleportTo(380, 495)
            t.teleportTo(phase === "short" ? 300 : 455, phase === "short" ? 440 : 270)
            v.teleportTo(270, 260)
            t.facing = v.facing = "down"
            t.canBeTargeted = phase !== "none"
            v.canBeTargeted = phase === "mixed"
            if (phase === "mixed")
                a.once("cast", () => {
                    m.target = t
                    m.landAttack()
                    m.castAbility()
                })
            const actors = phase === "mixed" ? [a, b] : [a]
            for (const u of actors) {
                u.refreshStats()
                u.once("cast", () => casts.push([phase, step, u.x, u.y, u.mana, u.canBeTargeted]))
            }
            const start = casts.length
            for (let i = 0; casts.length === start && i < 120; i++) {
                tick()
                for (const u of actors) u.regenMana(1000 / 60)
            }
            if (casts.length - start !== actors.length || s.state !== "fighting") throw Error("cast " + phase)
            if (phase === "mixed") s.setManualGameSpeed(2)
            for (let i = 0; i < 72; i++) {
                const draw = i < 30 && i % 2 === 0
                tick(draw)
                if (draw) {
                    crop.getContext("2d").drawImage(game.canvas, -148, -144)
                    frames.push(crop.toDataURL().split(",")[1])
                }
            }
            s.setManualGameSpeed(1)
        }
        return {
            frames,
            casts,
            hits,
            smoke,
            rolls,
            webgl: !!game.renderer.gl,
            textures: s.textures.getTextureKeys().length,
            remaining: s.children.list.filter((o) => o.texture?.key.startsWith("fx-shadow-step")).length,
            particles: s.particleBursts.aliveParticles,
            reserved: s.particleBursts.reservedSmoke ?? 0,
        }
    }, { extra: revision === "protection", rng: revision.startsWith("rng-"), accelerated: revision.startsWith("rng-fast-") })
    console.log(report)
    if (revision.startsWith("rng-")) {
        assert.equal(report.hits.length, 13)
        assert.ok(new Set(report.hits.map(hit => hit[7])).size > 1)
        writeFileSync(`${revision}-${mode}.json`, JSON.stringify(report, null, 2) + "\n")
        if (revision.endsWith("-after")) assert.deepEqual(report, JSON.parse(readFileSync(`${revision.replace(/after$/, "before")}-${mode}.json`)))
    } else if (revision === "protection") {
        writeFileSync("protection.png", Buffer.from(frames[0], "base64"))
    } else {
        assert.equal(report.webgl, mode === "webgl")
        assert.equal(report.remaining, 0)
        assert.equal(report.reserved, 0)
        assert.equal(report.hits.length, 4)
        assert.equal(report.smoke.length, 8)
        writeFileSync(`${revision}-${mode}.json`, JSON.stringify(report, null, 2) + "\n")
        frames.forEach((f, i) => writeFileSync(`${revision}-${mode}-${i}.png`, Buffer.from(f, "base64")))
    }
} finally {
    await browser.close()
}
