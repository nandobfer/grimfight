// Run from the external Playwright directory via stdin, once per revision.
import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const label = process.argv[2]
for (const mode of process.argv.slice(3).length ? process.argv.slice(3) : ["canvas", "webgl"]) {
    const webgl = mode === "webgl"
    const browser = await chromium.launch({
        args: webgl ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"],
    })
    try {
        const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
        page.on("pageerror", console.error)
        await page.addInitScript(() =>
            Object.defineProperty(Object.prototype, "removeCanvas", {
                configurable: true,
                set(value) {
                    Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                    if (this.scene && this.anims && this.textures) {
                        window.game = this
                        const render = this.scene.render
                        this.scene.render = function (...args) {
                            if (window.draw) render.apply(this, args)
                        }
                    }
                },
            }),
        )
        page.setDefaultTimeout(360000)
        await page.goto(`http://localhost:${label === "before" ? 7315 : 7314}`)
        await page.getByRole("button", { name: "Nova Masmorra" }).click()
        await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
        const result = await page.evaluate(
            async ({ label, webgl }) => {
                const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
                const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
                const Phaser =
                    window.Phaser ||
                    (await import(performance.getEntriesByType("resource").find((r) => r.name.includes("/phaser.js?")).name)).default
                game.loop.sleep()
                const s = game.scene.getScene("Game"),
                    world = s.physics.world
                if (!!game.renderer.gl !== webgl || s.textures.exists("fx-holy-shield-aura") !== (label === "after"))
                    throw Error("renderer/revision")
                Phaser.Math.RND.sow(["124"])
                for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
                const { allowedRowStart, rows, cols } = s.grid.geometry()
                const col = Math.floor(cols / 2)
                const cells = [allowedRowStart, allowedRowStart + 1, rows - 1].map((row) => s.grid.cellToCenter(col, row))
                const allies = [
                    cells[0],
                    s.grid.cellToCenter(col + 1, allowedRowStart),
                    s.grid.cellToCenter(0, rows - 1),
                    s.grid.cellToCenter(cols - 1, rows - 1),
                ]
                const enemies = [
                    [360, 205],
                    [490, 235],
                    [245, 260],
                ]
                const units = ["lalatina", "melo", "maximus", "megumin", "skeleton", "skeleton", "skeleton"].map((name, i) => {
                    const u = i < 4 ? CharacterRegistry.create(name, s, "u" + i) : MonsterRegistry.create(name, s)
                    ;(i < 4 ? s.playerTeam : s.enemyTeam).add(u)
                    if (i < 4) s.playerTeam.placeAt(u, allies[i])
                    else u.body.reset(...enemies[i - 4])
                    u.refreshStats()
                    return u
                })
                const [lala, melo, max, meg, target] = units
                const frames = [],
                    launches = [],
                    hits = [],
                    paths = [],
                    vows = [],
                    resources = [],
                    announcements = []
                let time = performance.now(),
                    step = 0
                units.forEach((u, i) => {
                    u.stopMoving()
                    u.update = u.selfUpdate = () => {}
                    u.manaLocked = true
                    u.tryCrit = () => false
                    Object.defineProperties(u, { minDamageMultiplier: { value: 1 }, maxDamageMultiplier: { value: 1 } })
                    u.health = u.maxHealth = 50000
                    for (const key of ["takeDamage", "gainShield", "heal"]) {
                        const fn = u[key].bind(u)
                        u[key] = (value, ...args) => {
                            if (key === "takeDamage") hits.push([step, i, value, args[1], args[2], args[4]])
                            else vows.push([step, i, key, value])
                            return fn(value, ...args)
                        }
                    }
                })
                world.setFPS(60)
                world.setFPS = () => world
                world._elapsed = 0
                const crop = document.createElement("canvas")
                crop.width = 400
                crop.height = 450
                const ctx = crop.getContext("2d")
                for (const [row, placement] of ["front", "middle", "back"].entries()) {
                    s.graphicsQuality.setPreset(["normal", "low", "high"][row])
                    s.setManualGameSpeed(1)
                    if (row) s.changeState("idle")
                    s.playerTeam.placeAt(lala, cells[row])
                    const center = [lala.boardX, lala.boardY]
                    const cell = s.grid.worldToCell(...center)
                    if (s.state !== "idle" || lala.getConfirmedPlacement() !== placement || lala.aura?.placement !== placement)
                        throw Error(`Invalid placement ${placement}: ${JSON.stringify(cell)}, ${s.state}, ${lala.aura?.placement}`)
                    s.requestStartRound()
                    if (s.state !== "fighting") throw Error(`Round did not start: ${placement}`)
                    units.slice(4).forEach((u, i) => u.body.reset(...enemies[i]))
                    units.slice(4).forEach((u, i) => u.setActive(i < 3 - row).setVisible(i < 3 - row))
                    melo.health = melo.maxHealth / 2
                    for (let j = 0; j < 205; j++) {
                        if (j === 22) {
                            lala.target = target
                            lala.castAbility()
                            const shot = s.projectiles.getChildren().find((p) => p.sprite === "holy_shield")
                            launches.push({ placement: lala.aura.placement, cell, center, origin: [shot.x, shot.y], step })
                        }
                        if (row === 1 && j === 42) s.setManualGameSpeed(2)
                        if (row === 2 && j === 24) {
                            melo.castAbility()
                            meg.target = target
                            meg.landAttack()
                            max.target = target
                            max.castAbility()
                        }
                        window.draw = j % (webgl ? 12 : 4) === 0 && j < 180
                        step++
                        game.step((time += 1000 / 60), 1000 / 60)
                        if (j === 5) announcements.push([placement, ...Array.from(lala.aura.activeFx, (f) => [f.x, f.y])])
                        const shot = s.projectiles.getChildren().find((p) => p.sprite === "holy_shield")
                        if (shot) {
                            const b = shot.body
                            paths.push([step, shot.x, shot.y, b.x, b.y, b.width, b.height, b.halfWidth, b.velocity.x, b.velocity.y])
                            if (label === "after" && shot.light && (shot.light.x !== shot.x || shot.light.y !== shot.y))
                                throw Error("light lag")
                        }
                        if (window.draw) {
                            ctx.drawImage(game.canvas, -180, -140)
                            frames.push(crop.toDataURL("image/webp", 0.94).split(",")[1])
                        }
                        if (j % 20 === 0) resources.push([step, s.projectiles.getLength(), lala.aura.activeFx.size, !!shot?.light])
                    }
                }
                return { frames, hits, paths, vows, resources, announcements, launches }
            },
            { label, webgl },
        )
        console.log(mode, result.paths[0], result.hits.slice(0, 8), result.announcements)
        writeFileSync(`${label}-${mode}.json`, JSON.stringify(result))
    } finally {
        await browser.close()
    }
}
