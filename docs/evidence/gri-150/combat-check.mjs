import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const revision = process.argv[2]
for (const mode of process.argv[3] ? [process.argv[3]] : ["canvas", "webgl"]) {
    const browser = await chromium.launch({
        args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    })
    try {
        const page = await browser.newPage({
            viewport: { width: 1152, height: 768 },
        })
        page.setDefaultTimeout(240000)
        page.on("pageerror", console.error)
        await page.addInitScript(() => {
            performance.setResourceTimingBufferSize(8000)
            Object.defineProperty(Object.prototype, "removeCanvas", {
                configurable: true,
                set(value) {
                    Object.defineProperty(this, "removeCanvas", {
                        value,
                        writable: true,
                        configurable: true,
                    })
                    if (this.scene && this.anims && this.textures) {
                        window.game = this
                        const render = this.scene.render.bind(this.scene)
                        this.scene.render = (...args) => {
                            if (window.ready) render(...args)
                        }
                    }
                },
            })
        })
        await page.goto(process.env.GF_URL ?? "http://localhost:17550")
        for (const name of ["Jogar", "Torre Infinita", /Clássico/, "Masmorra"]) await page.getByRole("button", { name, exact: true }).click()
        await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam, null, { timeout: 120000 })
        const { frames, ...data } = await page.evaluate(
            async ({ mode, revision }) => {
                game.loop.sleep()
                window.ready = true
                const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
                const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
                const P = (await import(performance.getEntriesByType("resource").find((e) => e.name.includes("/phaser.js?")).name)).default
                const s = game.scene.getScene("Game"),
                    frames = [],
                    events = [],
                    metrics = {}
                if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-blood-drop") !== (revision === "after"))
                    throw Error("renderer/revision")
                if (mode === "canvas") s.applyArenaTheme({ theme: "celestial-temple", seed: 42 })
                s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "normal")
                let seed = 150,
                    draws = 0,
                    now = performance.now(),
                    step = 0
                Math.random = () => {
                    draws++
                    return (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
                }
                P.Math.RND.sow(["150"])
                s.tweens.getDelta = () => 1000 / 60
                for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
                const units = ["arthas", "megumin", "zombie", "skeleton_archer", "zombie", "armored_skeleton"].map((name, i) => {
                    const u = i < 2 ? CharacterRegistry.create(name, s, "p" + i) : MonsterRegistry.create(name, s)
                    ;(i < 2 ? s.playerTeam : s.enemyTeam).add(u)
                    u.refreshStats()
                    u.body.reset(260 + i * 48, i < 2 ? 490 : 280)
                    return u
                })
                s.requestStartRound()
                const [a, m, ...targets] = units
                units.forEach((u, i) => {
                    u.update = u.selfUpdate = () => {}
                    u.stopMoving()
                    u.health = u.maxHealth = 50000
                    u.teleportTo(i < 2 ? 300 + i * 165 : 230 + (i - 2) * 100, i < 2 ? 435 : 310)
                    const take = u.takeDamage.bind(u)
                    u.takeDamage = (value, owner, type, crit, ...rest) => {
                        const lost = take(value, owner, type, crit, ...rest)
                        events.push([step, i, type, crit, lost, u.health, u.active, draws, s.particleBursts.aliveParticles])
                        return lost
                    }
                })
                const crop = document.createElement("canvas")
                const tracks = []
                const live = () => s.children.list.filter((o) => o.type === "ParticleEmitter").flatMap((o) => o.alive)
                crop.width = 420
                crop.height = 260
                const tick = (capture = false, render = capture) => {
                    step++
                    now += 1000 / 60
                    if (render) game.step(now, 1000 / 60)
                    else game.headlessStep(now, 1000 / 60)
                    if (capture) {
                        if (mode === "canvas") tracks.push(live().map((p) => [p.x, p.y, p.velocityX, p.velocityY, p.lifeCurrent]))
                        crop.getContext("2d").drawImage(game.canvas, -170, -230)
                        frames.push(crop.toDataURL())
                    }
                }
                const hit = (u) => {
                    const prior = new Set(live())
                    const numbers = () => s.children.list.filter((o) => o.visible && o.front && o.back)
                    const shown = new Set(numbers())
                    const health = u.health
                    const d = a.calculateDamage(a.attackDamage)
                    u.takeDamage(d.value, a, "normal", d.crit)
                    if (revision !== "after") return
                    const key = u.name === "zombie" ? "fx-blood-drop" : "fx-bone-shard"
                    const lost = Math.round(health - u.health)
                    const entries = numbers().filter((o) => !shown.has(o))
                    const entry = entries[0]
                    if (
                        s.state !== "fighting" ||
                        lost <= 0 ||
                        entries.length !== 1 ||
                        entry.alpha <= 0 ||
                        Math.abs(entry.x - u.x) > 2 ||
                        entry.y !== u.y - 18 ||
                        [entry.front, entry.back].some((l) => !l.visible || l.alpha <= 0 || l.text !== String(lost))
                    )
                        throw Error(`Missing damage text: ${key} at step ${step}`)
                    const added = live().filter((p) => !prior.has(p))
                    if (!added.length) throw Error(`Missing impact: ${key} at step ${step}`)
                    for (const p of added) {
                        const f = p.frame
                        if (
                            !p.emitter.visible ||
                            p.emitter.alpha * p.alpha <= 0 ||
                            p.scaleX * p.scaleY <= 0 ||
                            f.texture.key !== key ||
                            !f.texture.customData.animations.play.includes(f.name) ||
                            f.x + f.halfWidth !== f.realWidth / 2 ||
                            f.y + f.halfHeight !== f.realHeight / 2 ||
                            p.worldPosition.x !== u.x ||
                            p.worldPosition.y !== u.y
                        )
                            throw Error(`Invalid ${key} at step ${step}: ${f.name}`)
                    }
                }
                for (let i = 0; i < 6; i++) tick()
                for (let i = 0; i < 144; i++) {
                    if (i === 0 || i === 26) hit(targets[Number(i > 0)])
                    if (i === 48) {
                        m.target = targets[3]
                        m.castAbility()
                    }
                    if (i === 52 || i === 65) targets.forEach(hit)
                    if (i === 72) s.setManualGameSpeed(2)
                    if (i === 88) for (const t of targets.slice(0, 3)) t.takeDamage(1e6, a, "normal")
                    tick(i % 3 === 0)
                }
                const marks = () => s.children.list.filter((o) => o.type === "Image" && ["blood", "fx-blood-pool"].includes(o.texture?.key))
                const pools = marks().map((o) => [o.x, o.y, o.depth, o.rotation, o.alpha])
                if (pools.length !== 2) throw Error(JSON.stringify(pools))
                s.resetFloor()
                tick(true)
                if (marks().length) throw Error("pools after reset")
                s.setManualGameSpeed(1)
                s.requestStartRound()
                if (mode === "webgl") s.graphicsQuality.setPreset("high")
                for (let i = 0; i < 60; i++) tick(false, true)
                for (const [label, n] of [
                    ["normal", 1],
                    ["burst", 8],
                    ["saturated", 150],
                ]) {
                    let peak = 0,
                        last = performance.now()
                    s.performanceMonitor.enable()
                    for (let i = 0; i < 90; i++) {
                        if (i % 12 === 0) for (let j = 0; j < n; j++) targets[j % 4].onNormalHit()
                        peak = Math.max(peak, s.particleBursts.aliveParticles)
                        await new Promise(requestAnimationFrame)
                        const current = performance.now()
                        game.loop.rawDelta = current - last
                        last = current
                        tick(false, true)
                    }
                    metrics[label] = { peak, ...s.performanceMonitor.capture() }
                    s.performanceMonitor.disable()
                    events.push([step, draws, a.calculateDamage(a.attackDamage), peak])
                }
                s.resetFloor()
                if (mode === "canvas") {
                    tick()
                    if (!live().length || (revision === "after" && live().some((p) => p.alpha !== 0))) throw Error("immediate reset")
                }
                for (let i = 0; i < 65; i++) tick()
                metrics.end = s.performanceMonitor.capture()
                if (mode === "canvas") {
                    s.requestStartRound()
                    s.events.once("postupdate", () => {
                        for (const t of targets) t.takeDamage(1e6, a, "normal")
                    })
                    tick(true)
                    if (!live().some((p) => p.alpha > 0)) throw Error("last impact missing")
                    for (let i = 0; i < 180; i++) tick()
                    if (s.state !== "idle" || marks().length) throw Error("final blow cleanup")
                    tick(true)
                }
                return {
                    tracks,
                    events,
                    pools,
                    frames,
                    metrics,
                    draws,
                    alive: s.particleBursts.aliveParticles,
                }
            },
            { mode, revision },
        )
        const base = `${mode}-${revision}`
        writeFileSync(base + ".json", JSON.stringify(data, null, 2))
        frames.forEach((f, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(f.split(",")[1], "base64")))
        console.log(base, frames.length, data.draws, data.pools, data.alive)
    } finally {
        await browser.close()
    }
}
