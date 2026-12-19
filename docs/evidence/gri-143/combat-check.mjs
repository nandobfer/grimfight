import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.on("pageerror", console.error)
    page.setDefaultTimeout(360000)
    await page.addInitScript(() => {
        performance.setResourceTimingBufferSize(8000)
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.anims && this.textures) {
                    window.game = this
                    // Skip the unmeasured loading screens on software WebGL.
                    const render = this.scene.render.bind(this.scene)
                    this.scene.render = (...args) => {
                        if (window.capturing) render(...args)
                    }
                }
            },
        })
    })
    await page.goto(label === "before" ? "http://localhost:17144" : "http://localhost:17143")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ label, mode }) => {
            game.loop.sleep()
            window.capturing = true
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game")
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-dranho-arcane-core") !== (label === "after"))
                throw Error("renderer/revision")
            if (mode === "canvas") s.applyArenaTheme({ theme: "celestial-temple", seed: 42 })
            s.graphicsQuality.setPreset("high")
            let seed = 143,
                step = 0,
                now = performance.now(),
                clock = Date.now()
            Date.now = () => clock
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            P.Math.RND.sow(["143"])
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 6
            const names = ["dranho", "megumin", "iago", "melo", "arthas", "vania", "skeleton", "skeleton"]
            const positions = [
                [385, 445],
                [230, 455],
                [300, 535],
                [495, 515],
                [570, 425],
                [210, 335],
                [315, 272],
                [493, 291],
            ]
            const units = names.map((name, i) => {
                const u = i < 6 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                ;(i < 6 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            const [d, m, ally, , , , a, b] = units,
                frames = [],
                samples = [],
                events = [],
                timings = [],
                objects = new Set()
            units.forEach((u, i) => {
                if (i) u.update = () => u.updateCharUi()
                u.stopMoving()
                u.body.reset(...positions[i])
                u.health = u.maxHealth = 1e5
                u.target = a
                if (i > 0 && i < 6) u.setActive(false).setVisible(false)
                const hit = u.takeDamage.bind(u)
                u.takeDamage = (...args) => {
                    const hp = u.health,
                        result = hit(...args)
                    events.push([step, i, args[0], args[2], args[5], hp - u.health])
                    return result
                }
            })
            const crop = document.createElement("canvas")
            crop.width = 480
            crop.height = 384
            const dt = 1000 / 60
            for (; step < 236; step++) {
                if (step === 36) {
                    units.slice(1, 6).forEach((u) => u.setActive(true).setVisible(true))
                    ally.setVelocityX(36)
                    a.setVelocityX(32)
                }
                if (step === 86) {
                    m.landAttack()
                    m.castAbility()
                }
                if (step === 112) d.target = b
                if (step === 132) ally.die()
                if (step === 144) b.body.reset(520, 141)
                if (step === 160) b.body.reset(493, 291)
                if (step === 168) s.graphicsQuality.setPreset("low")
                if (step === 184) s.graphicsQuality.setPreset("normal")
                if (step === 200) s.setManualGameSpeed(2)
                if (step === 220) d.die()
                if (step === 228) {
                    s.changeState("idle")
                    s.disposeRoundResources()
                }
                clock += dt
                const start = performance.now()
                game.step((now += dt), dt)
                const elapsed = performance.now() - start
                if (step >= 60 && step < 112) timings.push(elapsed)
                const parts = s.children.list.filter((o) => o.texture?.key?.startsWith("fx-dranho-"))
                parts.forEach((o) => objects.add(o))
                const receiver = parts.find((o) => o.texture.key.endsWith("receiver"))
                if (
                    label === "after" &&
                    (d.channeling !== !!receiver || (receiver && (receiver.x !== d.target.x || receiver.y !== d.target.y - 18)))
                )
                    throw Error(`anchor ${step}`)
                if (step % 4 === 0) {
                    samples.push([
                        step,
                        d.channeling,
                        units.indexOf(d.target),
                        d.x,
                        d.y,
                        ally.x,
                        a.x,
                        b.x,
                        b.y,
                        parts.filter((o) => o.visible).length,
                        objects.size,
                    ])
                    crop.getContext("2d").drawImage(game.canvas, -144, -196)
                    frames.push(crop.toDataURL().split(",")[1])
                }
            }
            if (!events.length || [...objects].some((o) => o.scene)) throw Error("damage/cleanup")
            return {
                frames,
                events,
                samples,
                positions,
                names,
                seed: 143,
                rng: P.Math.RND.state(),
                timings,
                remaining: s.perRoundFx.getLength(),
            }
        },
        { label, mode }
    )
    const base = `/out/${label}-${mode}`
    frames.forEach((image, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(image, "base64")))
    writeFileSync(`${base}.json`, JSON.stringify({ id: `${label}-${mode}-${Date.now()}`, ...data }))
    console.log(data.events, data.remaining)
} finally {
    await browser.close()
}
