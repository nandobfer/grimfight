import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.on("pageerror", console.error)
    page.setDefaultTimeout(90000)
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
    await page.goto(`http://localhost:${process.env.PORT || 17740}`)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ label, mode }) => {
            game.loop.sleep()
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game"),
                after = label === "after"
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-sorita-dice-1") !== after) throw Error("renderer or revision")
            s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "normal")
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 7
            s.playerTeam.tryMerge = () => {}
            const units = [...Array(6).fill("sorita"), "megumin", "zombie"].map((name, i) => {
                const u = i < 7 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                ;(i < 7 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            let seed = 140,
                clock = Date.now(),
                time = performance.now(),
                step = 0,
                physics = 0
            Date.now = () => clock
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            P.Math.RND.sow(["140"])
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            s.physics.world.on("worldstep", () => physics++)
            const target = units[7],
                hits = [],
                dice = [],
                frames = [],
                samples = []
            target.health = target.maxHealth = 10000
            units.forEach((u, i) => {
                u.withTargetUpdate = u.newTarget = () => {}
                u.stopMoving()
                u.body.reset(...(i < 6 ? [235 + 135 * (i % 3), 345 + 170 * Math.floor(i / 3)] : i === 6 ? [310, 430] : [452, 430]))
                u.boardX = u.x
                u.boardY = u.y
                u.target = i === 7 ? units[0] : target
                if (i >= 6) return
                const start = u.startCastingAbility.bind(u),
                    roll = u.rollDestiny.bind(u)
                u.rollDestiny = (max) => (max === 6 ? i + 1 : roll(max))
                u.startCastingAbility = () => {
                    const hp = target.health,
                        mana = u.mana
                    const old = new Set(s.perRoundFx.getChildren())
                    const visible = new Set(s.children.list.filter(o => o.front && o.visible))
                    // Only constrain the angle and radius in this external fixture.
                    const point = u.randomPointAround.bind(u)
                    u.randomPointAround = () => {
                        point()
                        return { x: u.x - 12, y: u.y - 69 }
                    }
                    start()
                    const die = s.perRoundFx.getChildren().find((o) => !old.has(o) && o.list?.[1]?.text === String(i + 1))
                    const damage = s.children.list.find(o => o.front && o.visible && !visible.has(o))
                    if (!damage || damage.front.text !== String(Math.round(hp - target.health))) throw Error(`damage text ${i}: ${damage?.front.text}`)
                    if (!die || !physics || s.state !== "fighting" || !target.active || mana !== u.maxMana || u.mana || target.health >= hp)
                        throw Error(`cast ${i} ${step}`)
                    hits.push({
                        face: i + 1,
                        step,
                        physics,
                        mana,
                        spent: u.mana,
                        hp,
                        loss: hp - target.health,
                        damageText: damage.front.text,
                        target: target.name,
                        x: die.x,
                        y: die.y,
                        depth: die.depth,
                    })
                    dice[i] = die
                }
            })
            const canvas = document.createElement("canvas"),
                ctx = canvas.getContext("2d", { willReadFrequently: true })
            canvas.width = 480
            canvas.height = 400
            const dt = 1000 / 60,
                render = game.scene.render.bind(game.scene),
                limit = 600,
                minPixels = 6
            game.scene.render = (...args) => {
                if (hits.length) render(...args)
            }
            let previous,
                confirmed = false,
                interrupted = false
            for (; step < limit; step++) {
                clock += dt
                game.step((time += dt), dt)
                if (hits.length !== 6) continue
                const age = step - hits[0].step
                if (age === 1) {
                    units[6].landAttack()
                    units[6].castAbility()
                }
                if (age === 29) {
                    s.setGameSpeed(2)
                    if (mode === "webgl") s.graphicsQuality.setPreset("high")
                }
                if (age === 39 && mode === "webgl") {
                    units[0].die()
                    if (after) {
                        dice[1].list[0].destroy()
                        if (dice[0].active || dice[1].active || !dice[5].active) throw Error("independent cleanup failed")
                    }
                    s.disposeRoundResources()
                    interrupted = true
                }
                const d = dice[5]
                if (!d.active) {
                    if (dice.some((o) => o.active)) throw Error("residue")
                    break
                }
                const progress = [d.scaleX, d.alpha, d.list[0].frame?.name].join("/")
                const advanced = previous !== undefined && previous !== progress
                previous = progress
                if (!advanced && !confirmed) continue
                ctx.drawImage(game.canvas, -144, -180)
                const pixels = dice.map((o, i) => {
                    const p = s.camera.matrix.transformPoint(o.x - s.camera.scrollX, o.y - s.camera.scrollY)
                    const count = (x, y, w, h) => {
                        const a = ctx.getImageData(p.x - 144 + x, p.y - 180 + y, w, h).data
                        let n = 0
                        for (let j = 0; j < a.length; j += 4) if (a[j] > 219 && a[j + 1] > 155) n++
                        return n
                    }
                    return [count(-16, -10, 32, 30), count(22, -13, 18, 26), i === 5 ? count(-9, -36, 18, 22) : null]
                })
                if (advanced && d.scaleX >= 0.98 && d.alpha > 0.9 && pixels.flat().every((n) => n === null || n >= minPixels)) confirmed = true
                samples.push({ age, physics, progress, hp: target.health, pixels })
                frames.push(canvas.toDataURL().split(",")[1])
            }
            if (!confirmed || step === limit || !frames.length)
                throw Error(`missing visible dice/damage or frozen: ${JSON.stringify([hits, samples.at(10)])}`)
            const requests = performance
                .getEntriesByType("resource")
                .map((x) => new URL(x.name).pathname)
                .filter((x) => x.includes("/particles/rig/sorita-dice-"))
            return { label, mode, hits, frames, samples, requests, interrupted, step }
        },
        { label, mode },
    )
    const path = `/out/${label}-${mode}`
    writeFileSync(path + ".json", JSON.stringify(data))
    frames.forEach((f, i) => writeFileSync(`${path}-${i}.png`, Buffer.from(f, "base64")))
    console.log(path, data.step, frames.length)
} finally {
    await browser.close()
}
