import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.on("pageerror", console.error)
    await page.addInitScript(() => {
        localStorage.setItem("graphics-preset", modeForCanvas())
        function modeForCanvas() {
            return document.createElement("canvas").getContext("webgl") ? "normal" : "low"
        }
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.anims && this.textures) window.game = this
            },
        })
    })
    await page.goto("http://127.0.0.1:17429/")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const data = await page.evaluate(
        async ({ label, mode }) => {
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const { default: Phaser } = await import(
                performance.getEntriesByType("resource").find((e) => e.name.includes("/phaser.js?")).name
            )
            const s = game.scene.getScene("Game"),
                w = s.physics.world
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-fire-ray-tip") !== (label === "after"))
                throw Error("revision/renderer")
            game.loop.sleep()
            // Phaser's TweenManager normally derives its step from wall time (including PNG encoding).
            s.tweens.getDelta = () => 1000 / 60
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            const units = ["yue", "yue", "megumin", "skeleton", "skeleton", "skeleton"].map((name, i) => {
                const u = i < 3 ? CharacterRegistry.create(name, s, "u" + i) : MonsterRegistry.create(name, s)
                ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                u.body.reset([250, 510, 380][i % 3], i < 3 ? 510 : 230)
                return u
            })
            s.requestStartRound()
            const [a, b, m, t, v, z] = units,
                frames = {},
                hits = [],
                casts = [],
                samples = []
            let time = performance.now(),
                step = 0,
                phase = ""
            for (const u of units) {
                u.stopMoving()
                u.update = u.selfUpdate = () => {}
                u.manaLocked = true
                u.health = u.maxHealth = 50000
                u.tryCrit = () => false
                u.minDamageMultiplier = u.maxDamageMultiplier = 1
                const take = u.takeDamage.bind(u)
                u.takeDamage = (value, owner, type, crit, emit, name, ...rest) => {
                    const hp = u.health,
                        result = take(value, owner, type, crit, emit, name, ...rest)
                    hits.push([phase, step, units.indexOf(owner), units.indexOf(u), value, hp - u.health, type, crit, name])
                    return result
                }
            }
            w.setFPS(60)
            w._elapsed = 0
            w.setFPS = () => w
            const crop = document.createElement("canvas")
            crop.width = 440
            crop.height = 400
            function tick(record = false) {
                step++
                if (record)
                    s.events.once("render", () => {
                        const parts = s.children.list.filter((o) => o.visible && o.texture?.key.startsWith("fx-fire-ray"))
                        const tips = parts.filter((o) => o.texture.key.endsWith("tip")).map((o) => [o.x, o.y, o.frame.name])
                        samples.push([phase, step, a.casting, b.casting, s.graphicsQuality.lightBudget.inUse, parts.length, tips])
                    })
                game.step((time += 1000 / 60), 1000 / 60)
                if (record) {
                    crop.getContext("2d").drawImage(game.canvas, -160, -160)
                    frames[phase].push(crop.toDataURL().split(",")[1])
                }
            }
            function cast(u, target) {
                for (const e of [t, v, z]) e.canBeTargeted = e === target
                u.castAbility()
                casts.push([phase, step, units.indexOf(u), units.indexOf(u.target)])
            }
            for (let i = 0; i < 5; i++) tick()
            Phaser.Math.RND.sow(["129"])
            for (const name of ["near", "far", "moving", "simultaneous", "interruptions", "discharge"]) {
                phase = name
                frames[name] = []
                t.body.reset(name === "near" ? 285 : 480, name === "near" ? 455 : 225)
                v.body.reset(240, 230)
                if (name === "discharge") {
                    v.active = z.active = false
                    t.health = 1
                    s.setManualGameSpeed(2)
                }
                cast(a, t)
                if (name === "simultaneous" || name === "interruptions") cast(b, v)
                if (name === "simultaneous") {
                    m.target = z
                    m.landAttack()
                    m.castAbility()
                }
                for (let i = 0; i < 24; i++) {
                    if (name === "moving") {
                        t.body.reset(495 - i * 12, 230 + i * 7)
                        z.body.reset(380 - i * 9, 370)
                    }
                    if (name === "interruptions" && i === 8) {
                        v.die()
                        a.die()
                    }
                    tick(true)
                }
                if (name === "interruptions") {
                    a.revive()
                    v.revive()
                }
                if (name !== "discharge") for (let i = 0; i < 45; i++) tick()
            }
            s.disposeRoundResources()
            return { frames, hits, casts, samples, remaining: s.perRoundFx.getLength() }
        },
        { label, mode },
    )
    writeFileSync(`/out/${label}-${mode}.json`, JSON.stringify(data))
    console.log(data.hits, data.remaining)
} finally {
    await browser.close()
}
