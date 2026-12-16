// Browser smoke check adapted from GRI-36's pilots-check.mjs. Run through run-in-docker.sh.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "playwright"

const url = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const out = process.env.GF_OUT ?? "."
const forms = ["helyna", "druid_bear", "druid_cat"]
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const page = await browser.newPage({ viewport: { width: 2300, height: 1080 } })
page.setDefaultTimeout(90000)
page.setDefaultNavigationTimeout(180000)
const failures = []
page.on("pageerror", (error) => failures.push(error.message))
page.on("response", (response) => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`) })
await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(10000)
    const games = []
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true, enumerable: true })
            if (this.textures && this.anims && this.scene) games.push(this)
        },
    })
    Object.defineProperty(window, "__gri56Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

const capture = (name) => page.locator("canvas").first().screenshot({ path: join(out, `${name}.png`), timeout: 60000 })
const snapshotRun = () => page.evaluate(() => Object.fromEntries(
    ["progress", "characters", "bench", "store", "runjournal"].map((key) => [key, localStorage.getItem(key)])
))
const waitGame = () => page.waitForFunction(() => window.__gri56Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })

async function preview(name) {
    await page.goto(new URL(`/preview/creature-${name}`, url).href, { waitUntil: "domcontentloaded" })
    await page.getByRole("button", { name: "1x (escala real)", exact: true }).click()
    const group = name === "pilotos"
    const counts = await page.waitForFunction(({ group }) => {
        const scene = window.__gri56Game?.scene.getScenes(true)[0]
        const sprites = scene?.children.list.filter((object) => object.type === "Sprite" && object.anims.currentAnim)
        if (!sprites) return false
        const atlas = sprites.filter((sprite) => sprite.texture.key.startsWith("preview-compare-atlas-"))
        const legacy = sprites.filter((sprite) => sprite.texture.key.startsWith("preview-compare-legacy-"))
        if (atlas.length !== (group ? 120 : 20) || legacy.length !== (group ? 0 : 16)) return false
        const valid = [...atlas, ...legacy].every((sprite) => sprite.anims.currentAnim.frames.every((frame) => sprite.texture.has(frame.textureFrame)))
        return { atlas: atlas.length, legacy: legacy.length, valid }
    }, { group }, { timeout: 45000 }).then((handle) => handle.jsonValue())
    assert.equal(counts.valid, true)
    await capture(`preview-${name}-1x`)
    await page.getByRole("button", { name: "Ir ao impacto" }).click()
    await capture(`preview-${name}-impact`)
    if (group) return counts

    // Art review at 2x: the loop, then the long attack paused on its anticipation, impact and
    // follow-through frames (atlas and legacy side by side, every direction).
    await page.getByRole("button", { name: "2x", exact: true }).click()
    await page.waitForTimeout(800)
    await capture(`preview-${name}-2x`)
    const { clips } = await (await fetch(new URL(`/assets/spritesheets/characters/${name}-rig.json`, url))).json()
    const impact = clips.attacking1_down.impactFrame
    const frames = () => page.evaluate(() => window.__gri56Game.scene.getScenes(true)[0].children.list
        .filter((object) => object.type === "Sprite" && /-attacking1-/.test(object.anims.currentAnim?.key ?? ""))
        .map((sprite) => ({ key: sprite.anims.currentAnim.key, frame: sprite.anims.currentFrame.index, paused: sprite.anims.isPaused })))
    await page.getByRole("button", { name: "Alinhar no início" }).click()
    await page.waitForTimeout(200)
    for (let step = 1; step < impact - 1; step++) {
        await page.getByRole("button", { name: "Próximo quadro" }).click()
        await page.waitForTimeout(120)
    }
    const stages = {}
    for (const [stage, frame] of [["anticipation", impact - 1], ["impact", impact], ["follow", impact + 1]]) {
        if (stage === "impact") await page.getByRole("button", { name: "Ir ao impacto" }).click()
        if (stage === "follow") await page.getByRole("button", { name: "Próximo quadro" }).click()
        await page.waitForTimeout(200)
        const sprites = await frames()
        assert(sprites.length === 8 && sprites.every((sprite) => sprite.paused && sprite.frame === frame), `${name} ${stage}: ${JSON.stringify(sprites)}`)
        stages[stage] = frame
        await capture(`preview-${name}-2x-${stage}`)
    }
    return { ...counts, attacking1At2x: stages }
}

/**
 * One real fight, run by the game loop (physics, combat clock, animation events and the
 * transformation timer), with three Helynas: human (back row), bear (front) and jaguar (middle),
 * next to migrated (Iago, Zombie) and legacy (Arthas, Fandral) units. Only observes: each Helyna's
 * attack, cleave, Rake and form changes are wrapped to record the animation frame, positions and
 * the Arcade body after the physics step; no attack, cast or FX is called by hand.
 */
async function combat(legacy) {
    await waitGame()
    const setup = await page.evaluate(async ({ forms }) => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.__gri56Game
        const scene = game.scene.getScene("Game")
        const before = game.anims.anims.size
        for (const unit of [...scene.playerTeam.getChildren()]) scene.playerTeam.remove(unit, true, true)
        for (const unit of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(unit, true, true)
        const addPlayer = (name, index, x, y) => {
            const unit = CharacterRegistry.create(name, scene, `gri56-${name}-${index}`)
            if (index === 2) unit.levelUpTo(2)
            scene.playerTeam.add(unit)
            unit.refreshStats()
            unit.body.reset(x, y)
            return unit
        }
        const human = addPlayer("helyna", 0, 430, 600)
        const afterFirst = game.anims.anims.size
        const texturesBefore = forms.map((name) => game.textures.get(name))
        const frameCounts = texturesBefore.map((texture) => texture.getFrameNames().length)
        const bear = addPlayer("helyna", 1, 560, 520)
        const jaguar = addPlayer("helyna", 2, 640, 560)
        const afterCopies = game.anims.anims.size
        const reusedTextures = texturesBefore.every((texture, index) => texture === game.textures.get(forms[index]) && frameCounts[index] === texture.getFrameNames().length)
        addPlayer("iago", 3, 360, 560)
        addPlayer("arthas", 4, 720, 600)
        addPlayer("fandral", 5, 300, 600)
        const enemy = MonsterRegistry.create("zombie", scene)
        scene.enemyTeam.add(enemy)
        enemy.refreshStats()
        enemy.body.reset(600, 420)

        const units = { human, bear, jaguar }
        const placements = { human: "back", bear: "front", jaguar: "middle" }
        const log = []
        const body = (unit) => ({
            x: unit.x, y: unit.y, scale: unit.scale, origin: [unit.originX, unit.originY], frameSize: [unit.width, unit.height],
            display: [unit.displayWidth, unit.displayHeight],
            body: { w: unit.body.width, h: unit.body.height, cx: unit.body.center.x, cy: unit.body.center.y },
        })
        const wrap = (role, unit, method, record) => {
            const original = unit[method]
            unit[method] = function (...args) {
                const entry = { role, event: method, t: scene.combatClock.now, state: scene.state, form: unit.druidForm, texture: unit.texture.key, ...record?.before?.(...args) }
                const result = original.apply(this, args)
                log.push({ ...entry, ...record?.after?.(...args) })
                return result
            }
        }
        for (const [role, unit] of Object.entries(units)) {
            unit.getPlacement = () => placements[role]
            wrap(role, unit, "landAttack", {
                before: () => {
                    const animation = unit.anims.currentAnim?.key ?? ""
                    const action = animation.split("-").at(-2)
                    return {
                        animation, frame: unit.anims.currentFrame?.index, impact: unit.getAttackAnimationImpactFrame(action),
                        projectiles: scene.projectiles.getLength(), ...body(unit),
                    }
                },
                after: () => {
                    const arrow = scene.projectiles.getChildren().at(-1)
                    return { projectilesAfter: scene.projectiles.getLength(), arrow: arrow ? { x: arrow.x, y: arrow.y, owner: arrow.owner === unit } : undefined }
                },
            })
            wrap(role, unit, "hitBearCleave", { before: (bounds) => ({ bounds, target: unit.target && { x: unit.target.x, y: unit.target.y } }) })
            wrap(role, unit, "drawRakeBite", { before: (target) => ({ target: { x: target.x, y: target.y }, ...body(unit) }) })
            wrap(role, unit, "shapeshift", { after: () => ({ formAfter: unit.druidForm, frameAfter: unit.frame.name, ...body(unit) }) })
            wrap(role, unit, "returnToHuman", { after: () => ({ formAfter: unit.druidForm, textureAfter: unit.texture.key, frameAfter: unit.frame.name, ...body(unit) }) })
        }
        window.__gri56Combat = { scene, units, enemy, log, body }

        if (!scene.startRound()) throw new Error("Could not start the reference fight")
        // The fight must outlast the transformation: the zombie neither dies nor deals damage.
        enemy.maxHealth = enemy.health = 1e9
        enemy.attackDamage = 0
        scene.setManualGameSpeed(2)
        for (const unit of Object.values(units)) unit.gainMana(unit.maxMana)
        const druidism = scene.playerTeam.activeTraits.find((trait) => trait.name === "Druid")?.activeStage ?? 0
        return { state: scene.state, druidism, animations: { before, afterFirst, afterCopies }, reusedTextures }
    }, { forms })

    // Mid-fight screenshot with both animals on the board.
    await page.waitForFunction(() => {
        const { units } = window.__gri56Combat
        return units.bear.druidForm === "bear" && units.jaguar.druidForm === "cat" && units.bear.anims.currentAnim
    }, null, { timeout: 120000 })
    const cdp = await page.context().newCDPSession(page)
    try {
        const { data } = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false })
        writeFileSync(join(out, legacy ? "battle-legacy.png" : "battle-atlas.png"), Buffer.from(data, "base64"))
    } finally {
        await cdp.detach()
    }

    // Until the timer turns both animals back while the fight goes on, after each form attacked.
    await page.waitForFunction(() => {
        const { log } = window.__gri56Combat
        const done = (role, form) => log.some((entry) => entry.role === role && entry.event === "landAttack" && entry.form === form)
        const back = (role) => log.some((entry) => entry.role === role && entry.event === "returnToHuman" && entry.state === "fighting")
        return done("human", "human") && done("bear", "bear") && done("jaguar", "cat") && back("bear") && back("jaguar")
            && log.some((entry) => entry.event === "hitBearCleave") && log.some((entry) => entry.event === "drawRakeBite")
    }, null, { timeout: Number(process.env.GF_COMBAT_TIMEOUT ?? 180000), polling: 250 }).catch(async (error) => {
        const seen = await page.evaluate(() => {
            const { scene, units, log } = window.__gri56Combat
            return {
                state: scene.state, clock: { now: scene.time.now, timeScale: scene.time.timeScale, paused: scene.time.paused, pending: scene.time.getAllEvents?.().length },
                units: Object.fromEntries(Object.entries(units).map(([role, unit]) => {
                    const timer = unit.transformationTimer
                    return [role, { form: unit.druidForm, active: unit.active, health: unit.health, animation: unit.anims.currentAnim?.key, target: unit.target?.name,
                        timer: timer && { delay: timer.delay, elapsed: timer.elapsed, paused: timer.paused, dispatched: timer.hasDispatched, progress: timer.getProgress(), timeScale: timer.timeScale } }]
                })),
                events: log.map(({ role, event, form, state, t }) => `${t} ${role} ${event} ${form} ${state}`).slice(-40),
            }
        })
        throw new Error(`${error.message}\n${JSON.stringify(seen, null, 2)}`)
    })

    const report = await page.evaluate(({ legacy, forms }) => {
        const { scene, units, log, body } = window.__gri56Combat
        scene.scene.pause()
        const game = window.__gri56Game
        const preloaded = forms.map((name) => {
            const texture = game.textures.get(name)
            const page = [texture.source[0].width, texture.source[0].height]
            const resources = performance.getEntriesByType("resource").filter(({ name: url }) => new URL(url).pathname.includes(`/characters/${name}${legacy ? "." : "-rig."}`))
            return { name, page, rgbaBytes: page[0] * page[1] * 4, atlas: texture.has("idle_down_0"), loads: resources.map(({ name: url, duration, decodedBodySize }) => ({ file: new URL(url).pathname.split("/").at(-1), durationMs: Math.round(duration), decodedBodySize })) }
        })
        return { legacy, preloaded, final: Object.fromEntries(Object.entries(units).map(([role, unit]) => [role, { form: unit.druidForm, texture: unit.texture.key, ...body(unit) }])), log }
    }, { legacy, forms })
    Object.assign(report, setup)

    assert.equal(report.state, "fighting")
    assert(report.druidism > 0)
    assert.equal(report.animations.afterCopies, report.animations.afterFirst)
    assert.equal(report.reusedTextures, true)
    assert(report.preloaded.every(({ atlas }) => atlas === !legacy))
    for (const { name, loads } of report.preloaded) {
        const base = `${name}${legacy ? "" : "-rig"}`
        assert(loads.some(({ file }) => file === `${base}.png`), `missing PNG load for ${name}`)
        if (!legacy) assert(loads.some(({ file }) => file === `${base}.json`), `missing JSON load for ${name}`)
    }

    const attacks = report.log.filter((entry) => entry.event === "landAttack")
    for (const attack of attacks) {
        // The attack lands on the impact frame of the texture being played, never another one.
        assert.equal(attack.frame, attack.impact, `${attack.role} landed on frame ${attack.frame} of ${attack.animation}`)
        assert(attack.animation.startsWith(`${attack.texture}-`), `${attack.role} played ${attack.animation} on ${attack.texture}`)
        // After the physics step the body stays centered on the sprite's drawn frame.
        const center = { x: attack.x + (0.5 - attack.origin[0]) * attack.display[0], y: attack.y + (0.5 - attack.origin[1]) * attack.display[1] }
        assert(Math.abs(attack.body.cx - center.x) <= 1 && Math.abs(attack.body.cy - center.y) <= 1, `${attack.role} body off its frame ${JSON.stringify(attack)}`)
    }
    for (const arrow of attacks.filter((entry) => entry.form === "human")) {
        assert.equal(arrow.projectilesAfter, arrow.projectiles + 1)
        assert(arrow.arrow.owner && Math.abs(arrow.arrow.x - arrow.x) <= 1 && Math.abs(arrow.arrow.y - arrow.y) <= 1, "arrow not fired from Helyna")
    }
    const bearAttacks = attacks.filter((entry) => entry.form === "bear")
    assert(bearAttacks.length > 0 && bearAttacks.every((entry) => entry.texture === "druid_bear" && entry.scale / report.final.bear.scale === 1.5))
    assert(attacks.some((entry) => entry.form === "cat" && entry.texture === "druid_cat"))
    for (const cleave of report.log.filter((entry) => entry.event === "hitBearCleave")) {
        const { bounds } = cleave
        assert(bounds.minX < bounds.maxX && bounds.minY < bounds.maxY)
    }
    for (const shift of report.log.filter((entry) => entry.event === "shapeshift")) {
        assert.equal(shift.state, "fighting")
        assert.equal(shift.frameAfter, legacy ? 0 : "idle_down_0")
    }
    for (const back of report.log.filter((entry) => entry.event === "returnToHuman")) {
        assert.equal(back.state, "fighting", "the animal form must end by its timer, not by the round end")
        assert.equal(back.textureAfter, "helyna")
        assert.equal(back.scale, report.final.human.scale)
    }
    return report
}

/** Per form, the Arcade body relative to the sprite after the physics step, which both visuals must share. */
function bodyGeometry(report) {
    const geometry = {}
    for (const attack of report.log.filter((entry) => entry.event === "landAttack")) {
        geometry[attack.form] ??= { size: [attack.body.w, attack.body.h], offset: [Math.round(attack.body.cx - attack.x), Math.round(attack.body.cy - attack.y)], display: attack.display }
    }
    return geometry
}

try {
    const previews = {}
    if (process.env.GF_ONLY !== "combat") {
        for (const name of [...forms, "pilotos"]) {
            console.log(`preview: ${name}`)
            previews[name] = await preview(name)
        }
    }
    console.log("debug menu and saved run")
    await page.setViewportSize({ width: 1350, height: 930 })
    await page.goto(url)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await waitGame()
    async function toggle(legacy) {
        assert.equal(await page.evaluate(() => window.__gri56Game.scene.getScene("Game").saveRunBeforeReload()), true)
        const original = await snapshotRun()
        await page.getByRole("button", { name: "Open debug menu" }).click()
        await page.getByLabel("helyna (LPC)", { exact: true }).click()
        await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "aplicar e recarregar" }).click()])
        assert.deepEqual(await snapshotRun(), original)
        assert.equal(await page.evaluate(() => localStorage.getItem("legacy-creature-visuals")), legacy ? '["helyna"]' : null)
        await page.getByRole("button", { name: "Continuar" }).click()
        await waitGame()
    }
    await toggle(true)
    await toggle(false)
    console.log("combat: atlas")
    const atlas = await combat(false)
    await page.reload()
    await page.getByRole("button", { name: "Continuar" }).click()
    await waitGame()
    console.log("combat: LPC")
    await toggle(true)
    const legacy = await combat(true)
    assert.deepEqual(bodyGeometry(atlas), bodyGeometry(legacy), "the atlas moved an Arcade body compared to the LPC visual")
    assert.deepEqual(failures, [])
    writeFileSync(join(out, "helyna-check.json"), JSON.stringify({ previews, reversal: "run keys unchanged", atlas, legacy, failures }, null, 2) + "\n")
} finally {
    await browser.close()
}
