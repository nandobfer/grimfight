import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [label, renderer = "canvas"] = process.argv.slice(2)
const browser = await chromium.launch({
    args: renderer === "webgl" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"],
})
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.setDefaultTimeout(240000)
page.on("pageerror", console.error)
await page.addInitScript(() => {
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
            if (this.scene && this.anims && this.textures) window.game = this
        },
    })
})
await page.goto(label === "base" ? "http://localhost:7414" : "http://localhost:7413")
await page.getByRole("button", { name: "Nova Masmorra" }).click()
await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
const results = await page.evaluate(
    async ({ label, renderer }) => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const { RODOLFO_OUTCOME_BANDS } = await import("/src/game/creature/classes/RodolfoDestiny.ts")
        const s = game.scene.getScene("Game"),
            data = {},
            images = {}
        game.loop.sleep()
        if (!!game.renderer.gl !== (renderer === "webgl")) throw Error("renderer")
        for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
        const add = (team, u) => {
            team.add(u)
            u.refreshStats()
            return u
        }
        const [rodolfo, statikk, megumin] = ["rodolfo", "statikk", "megumin"].map((n) => add(s.playerTeam, CharacterRegistry.create(n, s, n)))
        const foes = Array.from({ length: 5 }, () => add(s.enemyTeam, MonsterRegistry.create("skeleton", s)))
        s.requestStartRound()
        s.forEachCombatant((u) => {
            u.selfUpdate = u.update = () => {}
            u.stopMoving()
            u.health = u.maxHealth = 1e7
            u.armor = 0
            u.calculateDamage = (value) => ({ value, crit: false })
        })
        rodolfo.rollDestiny = () => RODOLFO_OUTCOME_BANDS.chain.min
        const canvas = document.createElement("canvas")
        canvas.width = 420
        canvas.height = 420
        let now = performance.now(),
            dt = 1000 / 60,
            events,
            frame,
            lines,
            widths
        s.tweens.getDelta = () => dt
        const step = (render = false) => game[render ? "step" : "headlessStep"]((now += dt), dt)
        const graphics = s.add.graphics.bind(s.add)
        s.add.graphics = (...args) => {
            const g = graphics(...args)
            let start, end
            for (const m of ["moveTo", "lineTo", "lineStyle", "strokePath"]) {
                const fn = g[m]
                g[m] = function (...a) {
                    if (s.perRoundFx.contains(g)) {
                        if (m === "moveTo") start = a
                        if (m === "lineTo") end = a
                        if (m === "lineStyle") widths.add(a[0])
                        if (m === "strokePath" && end) lines.set(start.join(","), end)
                    }
                    return fn.apply(this, a)
                }
            }
            return g
        }
        const audit = label === "base" || label === "final"
        foes.forEach((u, i) => {
            const take = u.takeDamage.bind(u)
            u.takeDamage = (...a) => {
                const hp = u.health
                const result = take(...a)
                if (a[2] === "lightning") events.push([frame, a[5], i, a[0], ...(audit ? [hp - u.health] : [])])
                return result
            }
        })
        const active = (key) => s.children.list.filter((u) => u.active && u.texture?.key === key).length
        const graphicsCount = () => s.perRoundFx.getChildren().filter((u) => u.active && u.type === "Graphics").length
        const positions = [
            [270, 330],
            [330, 222],
            [450, 222],
            [520, 330],
            [400, 380],
        ]
        for (const mode of ["rodolfo", "statikk", "isolated", "compact", "soloRod", "combat", "unlit", "fast", "switch", "fade"]) {
            const multi = ["combat", "unlit"].includes(mode),
                solo = ["isolated", "soloRod"].includes(mode),
                useStat = multi || ["statikk", "isolated"].includes(mode)
            s.graphicsQuality.setPreset(mode === "unlit" ? "low" : "high")
            s.setManualGameSpeed(mode === "fast" ? 2 : 1)
            const pos =
                mode === "compact"
                    ? [
                          [270, 330],
                          [304, 330],
                          [338, 330],
                          [338, 296],
                          [304, 296],
                      ]
                    : positions
            foes.forEach((u, i) => {
                u.setActive(!solo || !i).setVisible(u.active)
                u.body.reset(...pos[i])
            })
            for (const [i, u] of [statikk, rodolfo, megumin].entries()) {
                u.setVisible(multi || u === (useStat ? statikk : rodolfo))
                u.body.reset(multi ? 270 + i * 120 : 270, 510)
                u.target = foes[0]
            }
            events = []
            lines = new Map()
            widths = new Set()
            frame = -30
            if (useStat) {
                statikk.landAttack()
                statikk.landAttack()
            }
            for (let j = 0; j < 30; j++) step()
            const start = performance.now()
            frame = 0
            if (useStat) statikk.landAttack()
            if (!useStat || multi) rodolfo.castAbility()
            if (multi) megumin.castAbility()
            const r = (data[mode] = {
                events,
                instant: events.length,
                shots: s.projectiles.getChildren().filter((p) => p.owner === statikk).length,
                lights: s.lights.lights.length,
                peak: 0,
            })
            for (frame = 1; frame <= 60; frame++) {
                if (mode === "switch" && frame === 6) s.setManualGameSpeed(2)
                if (mode === "fade" && frame === 18) s.setManualGameSpeed(2)
                const capture = !audit && frame <= 30 && (renderer === "canvas" || [2, 12, 21].includes(frame)) && !["fast", "switch", "fade"].includes(mode)
                step(capture)
                const count = active("fx-lightninghit")
                r.peak = Math.max(r.peak, count)
                if (!count && r.peak) r.hitEnd ??= frame
                if (!graphicsCount() && frame > 2) r.end ??= frame
                if (frame === 2) {
                    r.lines = [...lines]
                    r.widths = [...widths]
                    r.nodes = active("fx-chainlightning")
                }
                if (capture) {
                    canvas.getContext("2d").drawImage(game.canvas, 180, 150, 420, 420, 0, 0, 420, 420)
                    ;(images[mode] ??= []).push(canvas.toDataURL().split(",")[1])
                }
            }
            r.elapsed = performance.now() - start
            r.remaining = graphicsCount() + active("fx-chainlightning") + active("fx-lightninghit")
            s.disposeRoundResources()
        }
        return { data, images }
    },
    { label, renderer },
)
writeFileSync(`${renderer}-${label}.json`, JSON.stringify(results.data, null, 2))
for (const [mode, frames] of Object.entries(results.images))
    frames.forEach((b, i) => writeFileSync(`${renderer}-${label}-${mode}-${i}.png`, Buffer.from(b, "base64")))
console.log(results.data.rodolfo, results.data.combat)
await browser.close()
