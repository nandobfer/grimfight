import { chromium } from "playwright-core"
import sharp from "sharp"
import { writeFileSync, readFileSync } from "node:fs"
import assert from "node:assert/strict"

const label = process.argv[2] ?? "after"
const webgl = label.includes("webgl")
const lethal = label === "lethal"
const out = (name) => new URL(name, import.meta.url)
const browser = await chromium.connectOverCDP("http://127.0.0.1:9417")
const page = await browser.newPage({ viewport: { width: 768, height: 768 }, hasTouch: !webgl })
page.on("pageerror", console.error)
try {
    await page.route("**/capture", (r) =>
        r.fulfill({ contentType: "text/html", body: '<style>body{margin:0}</style><div id="game-container"></div>' }),
    )
    await page.goto("http://127.0.0.1:7719/capture")
    await page.evaluate(async (light) => {
        const start = (await import("/src/game/main.ts")).default
        const { readConfiguration } = await import("/src/game/systems/Run/RunConfiguration.ts")
        const { themes } = await import("/src/game/systems/Arena/ArenaThemeRegistry.ts")
        const configuration = readConfiguration({ appearance: { theme: themes[light ? 2 : 0].id } }).value
        window.game = start("game-container", { kind: "new", configuration })
    }, webgl)
    await page.waitForFunction(() => window.game.scene.getScene("Game")?.playerTeam, null, { timeout: 90000 })
    const { frames, shots, hits, path, mode, launches } = await page.evaluate(
        async ({ webgl, after, lethal }) => {
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const { Freeze } = await import("/src/game/objects/StatusEffect/Freeze.ts")
            const s = game.scene.getScene("Game"),
                frames = [],
                shots = [],
                hits = [],
                path = [],
                launches = []
            game.loop.sleep()
            s.graphicsQuality.setPreset(webgl ? "normal" : "low")
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            const units = [
                CharacterRegistry.create("reno", s, "archer"),
                MonsterRegistry.create("skeleton", s),
                MonsterRegistry.create("skeleton", s),
            ]
            if (lethal) units.pop().destroy()
            let verifyLethalFrame
            units.forEach((u, i) => {
                ;(i ? s.enemyTeam : s.playerTeam).add(u)
                u.refreshStats()
            })
            const [r, a] = units
            s.requestStartRound()
            let step = 0,
                time = performance.now(),
                p,
                seed = 197
            const start = s.combatClock.nowMs
            const visible = (o) => o.active && o.visible && o.alpha > 0 && o.scaleX > 0 && o.scaleY > 0
            const fx = (name) => s.children.list.filter((o) => o.texture?.key === `fx-reno-frost-${name}` && visible(o))
            units.forEach((u, i) => {
                u.health = u.maxHealth = lethal && i ? 250 : 5000
                u.update = (_, dt) => {
                    u.updateDepth()
                    u.status.tick(dt)
                    u.updateCharUi()
                }
                u.stopMoving()
                u.body.reset(webgl ? 568 - i * 172 : 200 + i * 172, 384)
                u.idle()
                const take = u.takeDamage
                u.takeDamage = function (...args) {
                    const old = s.children.list.filter(visible),
                        hp = u.health,
                        box = p.getBounds()
                    const target = u.getBounds()
                    if (
                        !visible(p) ||
                        box.right < target.left ||
                        box.left > target.right ||
                        box.bottom < target.top ||
                        box.top > target.bottom
                    )
                        throw Error("invisible shot")
                    const pose = [p.x, p.y, p.alpha, p.scaleX, p.active, p.visible]
                    const result = take.apply(this, args)
                    const text = s.children.list.find((o) => !old.includes(o) && visible(o) && o.front && o.back)
                    if (!(
                        hp > u.health &&
                        text &&
                        [text.front, text.back].every((o) => visible(o) && o.text === String(Math.round(result)))
                    ))
                        throw Error("feedback " + result)
                    const hit = { step, i, type: args[2], loss: hp - u.health, pose, text: text.front.text }
                    hits.push(hit)
                    if (lethal) {
                        Object.assign(hit, { hp, remaining: u.health, state: s.state, ending: s.roundFlow.isEnding })
                        if (shots.length < 5) {
                            if (!u.active || u.health <= 0 || s.state !== "fighting") throw Error("premature death")
                        } else {
                            if (u.active || u.health > 0 || s.state !== "idle" || !hit.ending) throw Error("expected lethal damage")
                            const impact = fx("impact").find((o) => o.x === u.x && o.y === u.y)
                            if (!impact) throw Error("no visible lethal impact")
                            // Measure this sprite's actual contribution, excluding the shared ColdHit.
                            const draw = impact.renderCanvas
                            impact.renderCanvas = function (...params) {
                                const camera = params[2]
                                const point = camera.matrix.transformPoint(u.x - camera.scrollX, u.y - camera.scrollY)
                                const x = Math.round(point.x),
                                    y = Math.round(point.y)
                                hit.screen = { x, y }
                                const pixels = () => game.canvas.getContext("2d").getImageData(x - 24, y - 24, 48, 48).data
                                const before = pixels()
                                draw.apply(this, params)
                                const after = pixels()
                                const changed = []
                                for (let k = 0; k < before.length; k += 4) {
                                    if (
                                        Math.abs(before[k] - after[k]) +
                                            Math.abs(before[k + 1] - after[k + 1]) +
                                            Math.abs(before[k + 2] - after[k + 2]) >
                                        30
                                    )
                                        changed.push(k)
                                }
                                hit.changedPixels = changed.length
                                verifyLethalFrame = () => {
                                    const final = pixels()
                                    hit.presentedPixels = changed.filter(
                                        (k) => final[k] === after[k] && final[k + 1] === after[k + 1] && final[k + 2] === after[k + 2],
                                    ).length
                                    if (!hit.presentedPixels) throw Error("rupture covered before presentation")
                                }
                            }
                            impact.once("destroy", () => {
                                hit.removedAfterDraw = step === hit.step && hit.changedPixels > 0
                            })
                        }
                    }
                    return result
                }
            })
            const roll = r.calculateDamage
            r.calculateDamage = function (...args) {
                const random = Math.random
                Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
                try {
                    return roll.apply(this, args)
                } finally {
                    Math.random = random
                }
            }
            const land = r.landAttack
            r.landAttack = function () {
                land.call(this)
                p = s.projectiles.getChildren().at(-1)
                launches.push(step)
                shots.push([step, Math.round(s.combatClock.nowMs - start), p.startX, p.startY, p.speed, p.sprite, p.destroyOnWallHit])
            }
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            s.physics.world.setFPS = () => s.physics.world
            const c = document.createElement("canvas")
            c.width = 512
            c.height = 176
            const tick = () => {
                if (++step > 650) throw Error("attack timeout " + shots.length)
                const last = hits.length
                game.step((time += 1000 / 60), 1000 / 60)
                if (after && shots.length === 4 && fx("charge").length !== Number(!r.frozen)) throw Error("charge state")
                if (after && launches.includes(step) && shots.length < 5 && fx("release").length) throw Error("ordinary flash")
                if (after && launches[4] === step) {
                    const flash = fx("release")[0]
                    if (
                        fx("release").length !== 1 ||
                        flash.x !== p.startX ||
                        flash.y !== p.startY ||
                        flash.rotation !== p.rotation ||
                        fx("charge").length
                    )
                        throw Error("release")
                }
                if (p?.active) {
                    const b = p.body
                    path.push([step, b.x, b.y, b.width, b.height, b.x - p.x, b.y - p.y])
                }
                if (after && hits.length > last && shots.length === 5) {
                    const target = units[hits.at(-1).i]
                    if (lethal) {
                        if (!hits.at(-1).removedAfterDraw || fx("impact").length || p.active)
                            throw Error(JSON.stringify({ hit: hits.at(-1), remaining: fx("impact").length, active: p.active }))
                        verifyLethalFrame()
                        c.getContext("2d").drawImage(game.canvas, 128, hits.at(-1).screen.y - 88, 512, 176, 0, 0, 512, 176)
                        frames.push(c.toDataURL().split(",")[1])
                    } else if (!fx("impact").some((o) => o.x === target.x && o.y === target.y)) throw Error("impact missing")
                }
                if (!lethal && (webgl ? shots.length === 5 && step - launches[4] <= 23 : step % 2 === 0)) {
                    c.getContext("2d").drawImage(game.canvas, 128, 296, 512, 176, 0, 0, 512, 176)
                    frames.push(c.toDataURL().split(",")[1])
                }
            }
            tick()
            r.target = a
            for (let i = 1; i <= 5; i++) {
                r.startAttack()
                while (r.attacking && s.state === "fighting") tick()
                if (i === 4) {
                    r.setVelocityX(90)
                    for (let j = 0; j < 24; j++) tick()
                    r.stopMoving()
                    new Freeze(r, a, 450).start()
                    while (r.frozen) tick()
                }
            }
            while (p.active) tick()
            if (!lethal) {
                s.changeState("idle")
                s.disposeRoundResources()
                tick()
                tick()
            }
            if (["charge", "release", "impact", "lance"].some((k) => fx(k).length)) throw Error("residue")
            return { shots, hits, path, frames, launches, mode: game.renderer.type }
        },
        { webgl, lethal, after: lethal || label.startsWith("after") },
    )
    console.log(mode, shots, hits.length, path[0], path.at(-1))
    assert.equal(hits.length, lethal ? 5 : 6)
    assert.equal(mode, webgl ? 2 : 1)
    const report = { mode, shots, hits, path }
    if (label === "after") {
        const before = JSON.parse(readFileSync(out("before.json")))
        assert.equal(before.shots[4][5], "fx-iceshard")
        assert.equal(shots[4][5], "fx-reno-frost-lance")
        before.shots[4][5] = shots[4][5]
        // Compare logical scale, accounting for the 4x original vs 2x lance PNG.
        const resolution = (id) => JSON.parse(readFileSync(out(`../../../public/assets/particles/rig/${id}.json`))).meta.resolution
        for (const hit of before.hits) if (hit.type === "cold") hit.pose[3] *= resolution("iceshard") / resolution("reno-frost-lance")
        assert.deepEqual(report, before)
    }
    writeFileSync(out(`${label}.json`), JSON.stringify(report))
    if (lethal) {
        assert.equal(frames.length, 1)
        writeFileSync(out("lethal.png"), Buffer.from(frames[0], "base64"))
    } else if (frames.length) {
        const raw = await Promise.all(frames.map((b) => sharp(Buffer.from(b, "base64")).removeAlpha().raw().toBuffer()))
        const save = (name, arr) =>
            sharp(Buffer.concat(arr), {
                raw: { width: 512, height: (arr[0].length / 1536) * arr.length, channels: 3, pageHeight: arr[0].length / 1536 },
            })
                .webp({ delay: webgl ? 17 : 33, quality: 93, loop: 0 })
                .toFile(out(name).pathname)
        await save(`${label}.webp`, raw)
        if (label === "after") {
            const pairs = Array.from({ length: 22 }, (_, i) => [0, 4].map((j) => raw[Math.ceil(launches[j] / 2) - 10 + i]))
            const sideBySide = pairs.map((pair) =>
                Buffer.concat(Array.from({ length: 176 }, (_, row) => pair.map((b) => b.subarray(row * 1536, (row + 1) * 1536))).flat()),
            )
            await sharp(Buffer.concat(sideBySide), { raw: { width: 1024, height: 176 * pairs.length, channels: 3, pageHeight: 176 } })
                .webp({ delay: 33, quality: 94, loop: 0 })
                .toFile(out("compare.webp").pathname)
        }
    }
} finally {
    await page.close()
    await browser.close()
}
