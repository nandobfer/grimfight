import { createRequire } from "node:module"
import { writeFileSync, readFileSync } from "node:fs"
import sharp from "sharp"
import assert from "node:assert/strict"
const [label, mode = "canvas"] = process.argv.slice(2)
const dir = process.env.OUT || "/tmp/opencode/gri146"
const { chromium } = createRequire(dir + "/package.json")("playwright")
const browser = await chromium.launch({
    executablePath: process.env.CHROME,
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(180000)
    page.on("pageerror", console.error)
    await page.goto(process.env.PREVIEW_URL || "http://localhost:18146")
    await page.evaluate(async () => {
        const { EventBus } = await import('/src/game/tools/EventBus.ts')
        EventBus.once('game-ready', scene => {
            window.game = scene.game
            const render = game.scene.render.bind(game.scene)
            game.scene.render = (...args) => {
                if (window.capture !== false) render(...args)
            }
        })
    })
    const legacyStart = page.getByRole("button", { name: "Nova Masmorra", exact: true })
    const play = page.getByRole("button", { name: "Jogar", exact: true })
    await legacyStart.or(play).waitFor()
    if (await legacyStart.isVisible()) await legacyStart.click()
    else {
        await play.click()
        await page.getByRole("button", { name: "Torre Infinita", exact: true }).click()
        await page.getByRole("button", { name: label === "menu" ? /Ampliado/ : /Clássico/ }).click()
        await page.getByRole("button", { name: label === "menu" ? "Catedral Congelada" : "Masmorra", exact: true }).click()
    }
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam, null, { timeout: 180000 })
    if (label === "menu") {
        const open = () => page.getByRole("button", { name: "Open debug menu" }).click()
        const button = (name) => page.getByRole("button", { name, exact: true }).click()
        const state = () =>
            page.evaluate(async () => {
                const s = game.scene.getScene("Game")
                const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
                return [
                    s.floor,
                    s.playerGold,
                    s.playerLives,
                    s.playerTeam.getChildren().map((c) => c.id),
                    s.arena.definition.id,
                    s.appearance,
                    P.Math.RND.state(),
                    localStorage.progress,
                ]
            })
        // A new run has no saved progress until the first checkpoint. Compare committed runs.
        assert.equal(await page.evaluate(() => game.scene.getScene("Game").saveRunBeforeArenaTest()), true)
        const original = await state()
        await open()
        await page.getByText("Rodolfo — Fate Sorcery").click()
        await button("Alvo único")
        await button("Chain Lightning")
        await page.waitForFunction(() => game.scene.getScene("Game").state === "fighting")
        assert.equal(await page.evaluate(() => game.scene.getScene("Game").enemyTeam.getChildren().length), 1)
        await open()
        await button("Grupo")
        await button("Reproduzir sequência completa")
        assert.equal(await page.evaluate(() => game.scene.getScene("Game").enemyTeam.getChildren().length), 5)
        await open()
        await button("Encerrar demonstração")
        await page.waitForFunction(() => !game.scene.getScene("Game").arenaDebug.changing)
        assert.deepEqual(await state(), original)
        console.log("Menu, single target, group replay, save and RNG restored")
    } else {
        await page.evaluate(() => game.scene.getScene("Game").previewFate("all", true))
        await page.waitForFunction(() => game.scene.getScene("Game").state === "fighting")
        const data = await page.evaluate(
            async ({ mode, label }) => {
                game.loop.sleep()
                const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
                const s = game.scene.getScene("Game")
                if (!!game.renderer.gl !== (mode === "webgl")) throw Error("renderer")
                s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "high")
                let now = performance.now(),
                    clock = Date.now(),
                    seed = 146,
                    step = 0
                Date.now = () => clock
                Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
                s.previewFate("all", true)
                s.physics.world.setFPS(60)
                s.physics.world._elapsed = 0
                const hero = s.playerTeam.getChildren()[0],
                    targets = s.enemyTeam.getChildren(),
                    events = [],
                    frames = [],
                    bounds = {},
                    casts = [],
                    seen = new Set()
                let peak = 0
                const contacts = { fire: 0, lightning: 0 }
                const hitFx = s.onHitFx.bind(s)
                s.onHitFx = (...args) => {
                    const result = hitFx(...args)
                    if (result?.active && Object.hasOwn(contacts, args[0])) contacts[args[0]]++
                    return result
                }
                hero.on("cast", () => casts.push([step, hero.mana]))
                targets.forEach((u, i) => {
                    const hit = u.takeDamage.bind(u)
                    u.takeDamage = (...args) => {
                        const hp = u.health,
                            result = hit(...args)
                        events.push([step, i, args[5], args[0], hp - u.health])
                        return result
                    }
                })
                const canvas = document.createElement("canvas")
                canvas.width = 384
                canvas.height = 384
                const dt = 1000 / 60
                for (; step < 820; step++) {
                    if (casts.length >= 4 && step > casts[3][0] + 50) break
                    window.capture =
                        step % 4 === 0 &&
                        (mode === "canvas" ||
                            [
                                64, 68, 72, 76, 80, 84, 124, 128, 132, 136, 140, 144, 148, 284, 288, 292, 296, 300, 304, 444, 448, 452, 456,
                                460, 464, 608, 616, 624, 628, 632, 636, 640, 644,
                            ].includes(step))
                    clock += dt
                    game.step((now += dt), dt)
                    const parts = s.children.list.filter((o) => o.texture?.key?.startsWith("fx-rodolfo-"))
                    peak = Math.max(peak, parts.length)
                    parts.forEach((o) => seen.add(o.texture.key))
                    for (const p of s.projectiles.getChildren()) {
                        const b = p.body,
                            key = p.texture.key + ":" + b.width
                        if (b.velocity.length() && !bounds[key] && b.width < 60)
                            bounds[key] = [b.width, b.height, b.x - p.x, b.y - p.y, b.center.x - p.x, b.center.y - p.y]
                    }
                    if (window.capture) {
                        canvas.getContext("2d").drawImage(game.canvas, -192, -144)
                        frames.push([step, canvas.toDataURL().split(",")[1]])
                    }
                }
                const rng = P.Math.RND.state()
                s.onHitFx = hitFx
                const extra = []
                if (mode === "canvas" || label === "after") {
                    const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
                    s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "normal")
                    s.previewFate("chain", true)
                    const [r] = s.playerTeam.getChildren(),
                        [victim] = s.enemyTeam.getChildren()
                    const ally = (name, x) => {
                        const a = CharacterRegistry.create(name, s, name, x, 426)
                        s.playerTeam.add(a)
                        a.reset()
                        a.refreshStats()
                        a.teleportTo(x, 426)
                        a.target = victim
                        a.update = () => a.updateCharUi()
                        return a
                    }
                    const m = ally("megumin", 260),
                        st = ally("statikk", 468)
                    m.target=s.enemyTeam.getChildren()[4]
                    m.landAttack()
                    m.castAbility()
                    st.attacksCount = 2
                    st.landAttack()
                    r.gainMana(r.maxMana)
                    victim.setVelocityX(55)
                    const initialX = victim.x
                    const pulse = s.children.list.find(o => o.texture?.key === 'fx-rodolfo-chain-pulse' && o.x === victim.x && o.y === victim.y - 14)
                    const advance = (n) => {
                        for (let i = 0; i < n; i++) {
                            window.capture = i === n - 1
                            clock += dt
                            game.step((now += dt), dt)
                        }
                        canvas.getContext("2d").drawImage(game.canvas, -192, -144)
                        extra.push(canvas.toDataURL().split(",")[1])
                    }
                    advance(8)
                    if (victim.x === initialX) throw Error('stationary chain target')
                    if (label === 'after' && (pulse?.x !== victim.x || pulse.y !== victim.y - 14)) throw Error('chain endpoint drift')
                    s.setManualGameSpeed(2)
                    advance(5)
                    s.previewFate("nuke", false)
                    const [solo] = s.enemyTeam.getChildren()
                    const x = solo.x
                    const caster = s.playerTeam.getChildren()[0]
                    caster.gainMana(caster.maxMana)
                    solo.setVelocityX(70)
                    advance(5)
                    const core = s.children.list.find((o) => o.texture?.key === "fx-rodolfo-nuclear-ignition")
                    if (solo.x === x || (label === 'after' && core?.x !== x)) throw Error("ignition drift")
                    s.setManualGameSpeed(1)
                    advance(19)
                    s.previewFate('chain',false)
                    const single=s.playerTeam.getChildren()[0]
                    single.gainMana(single.maxMana)
                    if(label === 'after' && s.children.list.filter(o=>o.texture?.key==='fx-rodolfo-chain-pulse').length!==2)throw Error('single link')
                }
                s.closeFatePreview()
                return { events, casts, rng, bounds, contacts, peak, seen: [...seen], frames, extra, remaining: s.perRoundFx.getLength() }
            },
            { mode, label },
        )
        const { frames, extra, ...stats } = data
        console.log(stats)
        assert.equal(stats.casts.length, 4)
        assert.equal(stats.remaining, 0)
        const path = dir + "/" + mode + ".json"
        if (label === "before") writeFileSync(path, JSON.stringify(data))
        else {
            const { frames: old, extra: reference, ...before } = JSON.parse(readFileSync(path))
            for (const k of ["casts", "events", "rng"]) assert.deepEqual(stats[k], before[k])
            assert.equal(stats.seen.length, 7)
            assert.deepEqual(Object.values(stats.bounds),Object.values(before.bounds))
            assert.equal(stats.contacts.fire,stats.events.filter(e=>e[2]==='Nuclear Fireball').length)
            assert.equal(stats.contacts.lightning,stats.events.filter(e=>e[2]==='Chain Lightning').length)
            if (mode === 'canvas') assert.equal(reference.length, extra.length)
            const samples = mode === 'canvas' ? extra.flatMap((frame, i) => [reference[i], frame]) : extra
            await sharp({ create: { width: 768, height: samples.length / 2 * 384, channels: 4, background: "black" } })
                .composite(samples.map((f, i) => ({ input: Buffer.from(f, "base64"), left: (i % 2) * 384, top: Math.floor(i / 2) * 384 })))
                .webp()
                .toFile(new URL(mode + "-mixed.webp", import.meta.url).pathname)
            const raw = []
            for (const [step, frame] of frames)
                raw.push(
                    await sharp({ create: { width: 768, height: 384, channels: 4, background: "black" } })
                        .composite(
                            [typeof old[0] === "string" ? old[step / 4] : old.find(([n]) => n === step)[1], frame].map((f, j) => ({
                                input: Buffer.from(f, "base64"),
                                left: 384 * j,
                                top: 0,
                            })),
                        )
                        .raw()
                        .toBuffer(),
                )
            await sharp(Buffer.concat(raw), { raw: { width: 768, height: 384 * frames.length, channels: 4, pageHeight: 384 } })
                .webp({ delay: frames.map(() => 67), loop: 0 })
                .toFile(new URL(mode + ".webp", import.meta.url).pathname)
            writeFileSync(new URL(mode + ".json", import.meta.url), JSON.stringify({ before, after: stats }, null, 2) + "\n")
        }
    }
} finally {
    await browser.close()
}
