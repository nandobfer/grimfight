import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.on("pageerror", console.error)
await page.addInitScript(() => {
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
            if (this.scene && this.textures && this.anims) window.game = this
        },
    })
})
await page.goto("http://127.0.0.1:7620/")
await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((b) => b.click())
await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam, null, { timeout: 120000 })
const { frames, ...report } = await page.evaluate(async (mode) => {
    game.loop.sleep()
    const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
    const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
    const { FireHit } = await import("/src/game/fx/FireHit.ts")
    const s = game.scene.getScene("Game")
    if (!!game.renderer.gl !== (mode === "webgl")) throw Error("renderer")
    for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
    const units = [
        [384, 400],
        [490, 455],
        [315, 350],
        [384, 140],
        [645, 400],
        [240, 510],
    ].map(([x, y], i) => {
        const u = i < 2 ? CharacterRegistry.create("ymir", s, `nova-${i}`) : MonsterRegistry.create("zombie", s)
        ;(i < 2 ? s.playerTeam : s.enemyTeam).add(u)
        u.refreshStats()
        u.body.reset(x, y)
        return { u, x, y }
    })
    s.requestStartRound()
    const events = [],
        frames = [],
        samples = [],
        radii = []
    let step = 0,
        time = performance.now(),
        counter
    for (const [i, { u, x, y }] of units.entries()) {
        u.stopMoving()
        u.body.reset(x, y)
        u.body.enable = false
        u.update = u.selfUpdate = () => {}
        u.on("gain-shield", (v) => events.push([step, i, "shield", v, u.shield]))
    }
    const add = s.tweens.addCounter.bind(s.tweens)
    s.tweens.addCounter = (c) => {
        const update = c.onUpdate,
            id = radii.length
        radii.push([])
        counter = add({
            ...c,
            onUpdate(t) {
                radii[id].push([step, +t.getValue().toFixed(5)])
                update(t)
            },
        })
        return counter
    }
    const crop = document.createElement("canvas")
    crop.width = crop.height = 576
    const live = () =>
        s.children.list.filter((o) => ["fx-freezing-nova", "fx-coldhit", "fx-frozen", "magic_shield"].includes(o.texture?.key))
    const a = units[0].u,
        b = units[1].u
    s.tweens.getDelta = () => 1000 / 60
    for (; step < 126; step++) {
        if (step === 0) {
            s.graphicsQuality.setPreset("normal")
            a.castAbility()
        }
        if (step === 40) {
            s.graphicsQuality.setPreset("low")
            s.setManualGameSpeed(2)
            a.castAbility()
            b.castAbility()
            new FireHit(s, 320, 380)
        }
        if (step === 45) {
            s.graphicsQuality.setPreset("high")
            s.graphicsQuality.lightBudget.setLimit(0)
            s.setManualGameSpeed(1)
        }
        if (step === 72) {
            for (const { u } of units.slice(2)) u.setPosition(640, 600)
            a.castAbility()
        }
        if (step === 75 || step === 93) counter.stop()
        if (step === 84) {
            units[2].u.setPosition(315, 350)
            a.castAbility()
        }
        if (step === 98) {
            units[2].u.setPosition(640, 600)
            a.castAbility()
        }
        game.step((time += 1000 / 60), 1000 / 60)
        const state = units.map(({ u }) => [u.statusEffects.size, u.shield, +u.casting, +u.moveLocked, +u.manaLocked])
        if (JSON.stringify(events.at(-1)?.[1]) !== JSON.stringify(state)) events.push([step, state])
        const keys = live().map((o) => o.texture.key)
        samples.push(keys)
        if (mode === "canvas" && step % 2 === 0) {
            crop.getContext("2d").drawImage(game.canvas, -96, -104)
            frames.push(crop.toDataURL().split(",")[1])
        }
    }
    a.castAbility()
    game.step((time += 17), 17)
    s.resetFloor()
    if (live().length) throw Error("leak")
    s.requestStartRound()
    game.step((time += 17), 17)
    return { events, radii, samples, frames, remaining: live().length }
}, mode)
writeFileSync(`/out/${label}-${mode}.json`, JSON.stringify(report) + "\n")
frames.forEach((png, i) => writeFileSync(`${label}-${i}.png`, Buffer.from(png, "base64")))
console.log(
    mode,
    report.radii.map((r) => r.length),
    report.remaining,
)
await browser.close()
