import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "low" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.on("pageerror", console.error)
    await page.addInitScript((mode) => {
        localStorage.setItem("graphics-preset", mode)
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.anims && this.textures) window.game = this
            },
        })
    }, mode)
    page.setDefaultTimeout(150000)
    await page.goto(`http://127.0.0.1:${label === "before" ? 17443 : 17442}`)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const data = await page.evaluate(async (label) => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const { default: P } = await import(performance.getEntriesByType("resource").find((e) => e.name.includes("/phaser.js?")).name)
        const s = game.scene.getScene("Game"),
            w = s.physics.world,
            dt = 1000 / 60
        if (s.textures.exists("fx-silvia-chain-hook") !== (label === "after")) throw Error("revision")
        game.loop.sleep()
        s.tweens.getDelta = () => dt
        for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
        const units = ["silvia", "silvia", "megumin", "skeleton", "skeleton", "skeleton"].map((key, i) => {
            const u = i < 3 ? CharacterRegistry.create(key, s, "u" + i) : MonsterRegistry.create(key, s)
            ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
            u.refreshStats()
            u.body.reset([300, 485, 395][i % 3], i < 3 ? 490 : 250)
            return u
        })
        s.requestStartRound()
        const [a, b, m, t, v, z] = units,
            frames = {},
            hits = [],
            samples = [],
            costs = []
        let phase,
            step,
            time = performance.now()
        for (const u of units) {
            u.stopMoving()
            u.update = u.selfUpdate = () => {}
            u.health = u.maxHealth = 50000
            u.tryCrit = () => false
            u.minDamageMultiplier = u.maxDamageMultiplier = 1
            const take = u.takeDamage.bind(u)
            u.takeDamage = (value, owner, ...args) => {
                const hp = u.health,
                    result = take(value, owner, ...args)
                hits.push([phase, step, units.indexOf(owner), units.indexOf(u), value, hp - u.health])
                return result
            }
        }
        m.health /= 2
        w.setFPS(60)
        w._elapsed = 0
        w.setFPS = () => w
        const crop = document.createElement("canvas")
        crop.width = 400
        crop.height = 360
        const tick = () => game.step((time += dt), dt)
        for (let i = 0; i < 5; i++) tick()
        P.Math.RND.sow(["142"])
        for (phase of game.renderer.gl ? ["simultaneous"] : ["protect", "near", "left", "down", "moving", "simultaneous", "lost"]) {
            frames[phase] = []
            a.body.reset(...({ left: [500, 390], down: [300, 260] }[phase] ?? [300, 490]))
            t.body.reset(...({ near: [370, 480], left: [255, 390], down: [300, 485] }[phase] ?? [360, 245]))
            v.body.reset(505, 235)
            for (const e of [t, v, z]) {
                e.target = undefined
                e.canBeTargeted = true
            }
            if (phase !== "simultaneous") t.target = m
            for (const u of phase === "simultaneous" ? [a, b, m] : [a]) {
                if (u === m) {
                    m.target = z
                    m.landAttack()
                }
                for (let i = 0; i < 1200 && !u.casting; i++) {
                    const old = u.mana
                    u.regenMana(dt)
                    if (u.mana < old) break
                }
            }
            for (step = 0; step < 52; step++) {
                if (phase === "moving" && step < 24) t.body.reset(500 - step * 9, 240 + step * 3)
                if (phase === "lost" && step === 13) t.die()
                const start = performance.now()
                tick()
                costs.push(performance.now() - start)
                const parts = s.children.list.filter((o) => o.visible && o.texture?.key.startsWith("fx-silvia-chain-"))
                samples.push([phase, step, a.casting, units.indexOf(a.target), t.x, t.y, v.x, v.y, parts.length, s.perRoundFx.getLength()])
                if (step % 2 === 0) {
                    crop.getContext("2d").drawImage(game.canvas, -185, -185)
                    frames[phase].push(crop.toDataURL().split(",")[1])
                }
            }
            if (!game.renderer.gl) for (let i = 0; i < 55; i++) tick()
        }
        let disposalError
        try {
            s.disposeRoundResources()
        } catch (error) {
            if (label !== "before") throw error
            disposalError = String(error)
        }
        return {
            frames,
            hits,
            samples,
            webgl: !!game.renderer.gl,
            disposalError,
            remaining: s.perRoundFx.getLength(),
            medianMs: costs.sort((a, b) => a - b)[costs.length / 2],
        }
    }, label)
    writeFileSync(`${label}-${mode}.json`, JSON.stringify(data))
    console.log(data.hits, data.remaining, data.webgl)
} finally {
    await browser.close()
}
