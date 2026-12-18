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

/** Creatures the preview manifest pairs with a rig atlas: the set the `pilotos` view shows. */
const manifestAtlases = () => page.evaluate(async () => {
    const { default: manifest } = await import("/@id/__x00__virtual:asset-preview-manifest")
    return manifest.creatures.filter((creature) => creature.atlas).map((creature) => creature.name)
})

async function preview(name) {
    await page.goto(new URL(`/preview/creature-${name}`, url).href, { waitUntil: "domcontentloaded" })
    await page.getByRole("button", { name: "1x (escala real)", exact: true }).click()
    const group = name === "pilotos"
    // The pilots view shows every atlas of the manifest (20 cells each), whatever the catalog holds;
    // Helyna and her two forms must be among them.
    const atlases = group ? await manifestAtlases() : [name]
    if (group) for (const form of forms) assert(atlases.includes(form), `${form} missing from the preview manifest: ${atlases.join(", ")}`)
    const counts = await page.waitForFunction(({ group, atlases }) => {
        const scene = window.__gri56Game?.scene.getScenes(true)[0]
        const sprites = scene?.children.list.filter((object) => object.type === "Sprite" && object.anims.currentAnim)
        if (!sprites) return false
        const atlas = sprites.filter((sprite) => sprite.texture.key.startsWith("preview-compare-atlas-"))
        const legacy = sprites.filter((sprite) => sprite.texture.key.startsWith("preview-compare-legacy-"))
        if (atlas.length !== atlases.length * 20 || legacy.length !== (group ? 0 : 16)) return false
        const shown = [...new Set(atlas.map((sprite) => sprite.texture.key.slice("preview-compare-atlas-".length)))].sort()
        const valid = [...atlas, ...legacy].every((sprite) => sprite.anims.currentAnim.frames.every((frame) => sprite.texture.has(frame.textureFrame)))
        return { atlas: atlas.length, legacy: legacy.length, creatures: shown, valid }
    }, { group, atlases }, { timeout: 45000 }).then((handle) => handle.jsonValue())
    assert.equal(counts.valid, true)
    assert.deepEqual(counts.creatures, [...atlases].sort(), `${name}: atlases shown differ from the manifest`)
    await capture(`preview-${name}-1x`)
    await page.getByRole("button", { name: "Ir ao impacto" }).click()
    await capture(`preview-${name}-impact`)
    if (group) return counts

    // Art review at 2x: the loop, then the long attack paused on its anticipation, impact and
    // follow-through frames (atlas and legacy side by side, every direction).
    await page.getByRole("button", { name: "2x", exact: true }).click()
    await page.waitForTimeout(800)
    await capture(`preview-${name}-2x`)
    const { clips, animations, frames: atlasFrames } = await (await fetch(new URL(`/assets/spritesheets/characters/${name}-rig.json`, url))).json()
    const impact = clips.attacking1_down.impactFrame
    // Follow-through: the first frame after the impact that shows another pose in every direction
    // (a held strike, like Helyna's, repeats the impact pose on the next frame).
    const directions = ["up", "left", "down", "right"]
    const pose = (direction, frame) => animations[`attacking1_${direction}`][frame - 1]
    // Compared by the pixels each name points to (deduplicated frames share a region).
    const region = (direction, frame) => JSON.stringify([atlasFrames[pose(direction, frame)].frame, atlasFrames[pose(direction, frame)].spriteSourceSize])
    let follow = impact + 1
    while (directions.some((direction) => region(direction, follow) === region(direction, impact))) follow++
    assert(follow <= animations.attacking1_down.length, `${name}: no pose after the impact differs from it`)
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
    for (const [stage, frame] of [["anticipation", impact - 1], ["impact", impact], ["follow", follow]]) {
        if (stage === "impact") await page.getByRole("button", { name: "Ir ao impacto" }).click()
        if (stage === "follow") {
            for (let step = impact; step < follow; step++) {
                await page.getByRole("button", { name: "Próximo quadro" }).click()
                await page.waitForTimeout(120)
            }
        }
        await page.waitForTimeout(200)
        const sprites = await frames()
        assert(sprites.length === 8 && sprites.every((sprite) => sprite.paused && sprite.frame === frame), `${name} ${stage}: ${JSON.stringify(sprites)}`)
        stages[stage] = { frame, atlasFrames: Object.fromEntries(directions.map((direction) => [direction, pose(direction, frame)])) }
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
        const clock = scene.combatClock
        // Tweens (the bear's cleave) run on the tween manager's own clock: wall time from
        // Date.now(), scaled by game speed, with long gaps cut by maxLag/lagSkip. It only matches
        // the combat clock at a steady frame rate, so tween-driven events are timed on it.
        const tweenNow = () => scene.tweens.time * 1000 * scene.tweens.timeScale
        const tweenSteps = { last: tweenNow(), current: 0, max: 0, trace: [] }
        const trackTween = () => {
            const now = tweenNow()
            tweenSteps.current = now - tweenSteps.last
            tweenSteps.max = Math.max(tweenSteps.max, tweenSteps.current)
            tweenSteps.trace.push([now, tweenSteps.current])
            tweenSteps.last = now
        }
        scene.events.on("postupdate", trackTween)
        const wrap = (role, unit, method, record) => {
            const original = unit[method]
            unit[method] = function (...args) {
                const entry = { role, event: method, t: clock.nowMs, dt: clock.frameDeltaMs, tween: tweenNow(), tweenStep: tweenSteps.current, state: scene.state, form: unit.druidForm, texture: unit.texture.key, ...record?.before?.(...args) }
                const result = original.apply(this, args)
                const done = { ...entry, ...record?.after?.(...args) }
                if (record?.keep?.(done) !== false) log.push(done)
                return result
            }
        }
        // The Arcade body after the first physics step that follows a form change, once the world's
        // post-update has synced the sprite to it (mid-step the body is ahead by its velocity).
        const afterNextStep = (role, unit, event) => scene.physics.world.once("worldstep", () => {
            const sample = body(unit)
            sample.body.prevFrameX = unit.body.prevFrame.x
            sample.body.prevFrameY = unit.body.prevFrame.y
            log.push({ role, event: `${event}:step`, t: clock.nowMs, dt: clock.frameDeltaMs, stepsLastFrame: scene.physics.world.stepsLastFrame, form: unit.druidForm, texture: unit.texture.key, ...sample })
            scene.events.once("postupdate", () => {
                log.push({ role, event: `${event}:sync`, t: clock.nowMs, dt: clock.frameDeltaMs, form: unit.druidForm, texture: unit.texture.key, ...body(unit) })
            })
        })
        for (const [role, unit] of Object.entries(units)) {
            unit.getPlacement = () => placements[role]
            wrap(role, unit, "startAttack", {
                before: () => ({ wasAttacking: unit.attacking }),
                after: () => ({ started: unit.attacking, animation: unit.anims.currentAnim?.key, msPerFrame: unit.anims.msPerFrame }),
                // Called every frame; only the calls that start an attack animation are kept.
                keep: (entry) => entry.started && !entry.wasAttacking,
            })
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
            wrap(role, unit, "drawRakeBite", {
                before: (target) => ({ target: { x: target.x, y: target.y, enemy: target === enemy }, ...body(unit) }),
                // The bite graphic just added: its two fang circles must be drawn on the target.
                after: (target) => {
                    const graphic = scene.perRoundFx.getChildren().filter((object) => object.type === "Graphics").at(-1)
                    const buffer = graphic?.commandBuffer ?? []
                    const at = (x, y) => buffer.some((value, index) => value === x && buffer[index + 1] === y)
                    return { fangsOnTarget: at(target.x - 7, target.y - 9) && at(target.x + 7, target.y - 9) }
                },
            })
            wrap(role, unit, "shapeshift", { after: () => (afterNextStep(role, unit, "shapeshift"), { formAfter: unit.druidForm, frameAfter: unit.frame.name, ...body(unit) }) })
            wrap(role, unit, "returnToHuman", { after: () => (afterNextStep(role, unit, "returnToHuman"), { formAfter: unit.druidForm, textureAfter: unit.texture.key, frameAfter: unit.frame.name, ...body(unit) }) })
        }
        // Every hit the zombie takes from a Helyna: the source, the health it lost, the damage text the
        // game showed on it and, for the cleave, whether the swept area covered its body.
        const roleOf = new Map(Object.entries(units).map(([role, unit]) => [unit, role]))
        const takeDamage = enemy.takeDamage
        enemy.takeDamage = function (damage, attacker, type, crit, emit, source) {
            const role = roleOf.get(attacker)
            const healthBefore = enemy.health
            const result = takeDamage.apply(this, [damage, attacker, type, crit, emit, source])
            if (role) {
                const lost = healthBefore - enemy.health
                const text = scene.children.list.find((object) => object.type === "Container" && object.visible && object.front?.text === String(Math.round(lost))
                    && Math.abs(object.x - enemy.x) <= 2 && object.y === enemy.y - 18)
                const hitBounds = { minX: enemy.body.x, maxX: enemy.body.x + enemy.body.width, minY: enemy.body.y, maxY: enemy.body.y + enemy.body.height }
                log.push({ role, event: "damage", source, t: clock.nowMs, dt: clock.frameDeltaMs, form: attacker.druidForm, lost, textOnTarget: Boolean(text), hitBounds, enemy: { x: enemy.x, y: enemy.y } })
            }
            return result
        }
        window.__gri56Combat = { scene, units, enemy, log, body, tweenSteps, stopTracking: () => scene.events.off("postupdate", trackTween) }
        const helynaForms = await import("/src/game/creature/classes/HelynaForms.ts")
        const slash = await import("/src/game/creature/classes/FandralFlameSlash.ts")
        const timing = {
            transformationMs: helynaForms.HELYNA_TRANSFORMATION_DURATION_MS,
            // The cleave lands when its Sine.easeInOut tween passes the impact progress.
            cleaveMs: slash.FANDRAL_FLAME_SLASH_DURATION_MS * (Math.acos(1 - 2 * slash.FANDRAL_FLAME_SLASH_IMPACT_PROGRESS) / Math.PI),
        }

        if (!scene.startRound()) throw new Error("Could not start the reference fight")
        // The fight must outlast the transformation: the zombie neither dies nor deals damage.
        enemy.maxHealth = enemy.health = 1e9
        enemy.attackDamage = 0
        scene.setManualGameSpeed(2)
        for (const unit of Object.values(units)) unit.gainMana(unit.maxMana)
        const druidism = scene.playerTeam.activeTraits.find((trait) => trait.name === "Druid")?.activeStage ?? 0
        return { state: scene.state, druidism, animations: { before, afterFirst, afterCopies }, reusedTextures, timing }
    }, { forms })

    // Mid-fight screenshot with both animals on the board.
    await page.waitForFunction(() => {
        const { units } = window.__gri56Combat
        return units.bear.druidForm === "bear" && units.jaguar.druidForm === "cat" && units.bear.anims.currentAnim
    }, null, { timeout: 120000 })
    // Phaser's own renderer snapshot: a CDP screenshot can stall the headless game loop mid-fight.
    const snapshot = await page.evaluate(() => new Promise((resolve) => window.__gri56Game.renderer.snapshot((image) => resolve(image.src), "image/png")))
    writeFileSync(join(out, legacy ? "battle-legacy.png" : "battle-atlas.png"), Buffer.from(snapshot.split(",")[1], "base64"))

    // Until the timer turns both animals back while the fight goes on, after each form attacked.
    // The wait is measured in combat time, not wall time: under a loaded host the headless loop can
    // drop to a couple of frames per second, and each frame only advances the clamped delta. It
    // fails if the combat clock stops moving, or if the timer is late in combat time (a real bug).
    const settled = () => page.evaluate(() => {
        const { scene, log } = window.__gri56Combat
        const done = (role, form) => log.some((entry) => entry.role === role && entry.event === "landAttack" && entry.form === form)
        const back = (role) => log.some((entry) => entry.role === role && entry.event === "returnToHuman" && entry.state === "fighting")
        const shiftedAt = Math.max(...log.filter((entry) => entry.event === "shapeshift").map((entry) => entry.t))
        return {
            done: done("human", "human") && done("bear", "bear") && done("jaguar", "cat") && back("bear") && back("jaguar")
                && log.some((entry) => entry.event === "damage" && entry.source === "Bear Cleave" && entry.role === "bear")
                && log.some((entry) => entry.event === "damage" && entry.source === "Rake" && entry.role === "jaguar"),
            nowMs: scene.combatClock.nowMs,
            shiftedAt,
        }
    })
    const diagnose = () => page.evaluate(() => {
        const { scene, units, log } = window.__gri56Combat
        return {
            state: scene.state,
            loop: (({ loop }) => ({ running: loop.running, inFocus: loop.inFocus, delta: loop.delta, rawDelta: loop.rawDelta, actualFps: loop.actualFps, frame: loop.frame }))(window.__gri56Game),
            combatClock: { nowMs: scene.combatClock.nowMs, frameDeltaMs: scene.combatClock.frameDeltaMs, speed: scene.combatClock.speed },
            units: Object.fromEntries(Object.entries(units).map(([role, unit]) => {
                const timer = unit.transformationTimer
                return [role, { form: unit.druidForm, animation: unit.anims.currentAnim?.key,
                    timer: timer && { delay: timer.delay, elapsed: timer.elapsed, paused: timer.paused, dispatched: timer.hasDispatched } }]
            })),
            events: log.filter((entry) => entry.event !== "startAttack").map(({ role, event, form, state, t }) => `${Math.round(t)} ${role} ${event} ${form} ${state}`).slice(-30),
        }
    })
    const { transformationMs } = setup.timing
    let lastClock = -1
    let lastProgressAt = Date.now()
    for (;;) {
        const status = await settled()
        if (status.done) break
        if (status.nowMs > lastClock) {
            lastClock = status.nowMs
            lastProgressAt = Date.now()
        } else if (Date.now() - lastProgressAt > 60000) {
            throw new Error(`the combat clock stopped moving\n${JSON.stringify(await diagnose(), null, 2)}`)
        }
        if (status.nowMs > status.shiftedAt + transformationMs + 3000) {
            throw new Error(`the fight passed the transformation time without every expected event\n${JSON.stringify(await diagnose(), null, 2)}`)
        }
        await page.waitForTimeout(1000)
    }

    const report = await page.evaluate(({ legacy, forms }) => {
        const { scene, units, log, body, tweenSteps, stopTracking } = window.__gri56Combat
        scene.scene.pause()
        stopTracking()
        const game = window.__gri56Game
        const preloaded = forms.map((name) => {
            const texture = game.textures.get(name)
            const page = [texture.source[0].width, texture.source[0].height]
            const resources = performance.getEntriesByType("resource").filter(({ name: url }) => new URL(url).pathname.includes(`/characters/${name}${legacy ? "." : "-rig."}`))
            return { name, page, rgbaBytes: page[0] * page[1] * 4, atlas: texture.has("idle_down_0"), loads: resources.map(({ name: url, duration, decodedBodySize }) => ({ file: new URL(url).pathname.split("/").at(-1), durationMs: Math.round(duration), decodedBodySize })) }
        })
        return { legacy, preloaded, final: Object.fromEntries(Object.entries(units).map(([role, unit]) => [role, { form: unit.druidForm, texture: unit.texture.key, ...body(unit) }])), log, maxTweenStepMs: tweenSteps.max, tweenTrace: tweenSteps.trace }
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
    // The cleave and the Rake really hit the zombie (the only enemy, so each blow has one target):
    // it loses health from that source, the game shows the damage on it and the effect is drawn there.
    const damage = (source, role) => report.log.filter((entry) => entry.event === "damage" && entry.source === source && entry.role === role)
    const intersects = (a, b) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
    const cleaveHits = damage("Bear Cleave", "bear")
    assert(cleaveHits.length > 0, "no cleave hit the zombie")
    for (const hit of cleaveHits) {
        assert(hit.lost > 0 && hit.textOnTarget, `cleave without damage on the zombie: ${JSON.stringify(hit)}`)
        // `hitBearCleave` is logged once it returns, right after the damage it dealt.
        const cleave = report.log.slice(report.log.indexOf(hit)).find((entry) => entry.event === "hitBearCleave" && entry.role === "bear")
        assert(cleave && cleave.t === hit.t && intersects(cleave.bounds, hit.hitBounds), `cleave area missed the zombie it damaged: ${JSON.stringify({ hit, cleave })}`)
    }
    const bites = report.log.filter((entry) => entry.event === "drawRakeBite")
    assert(bites.length > 0 && bites.every((bite) => bite.role === "jaguar" && bite.target.enemy && bite.fangsOnTarget), `Rake bite not drawn on the zombie: ${JSON.stringify(bites)}`)
    const rakeTicks = damage("Rake", "jaguar")
    assert(rakeTicks.length > 0, "Rake never made the zombie bleed")
    for (const tick of rakeTicks) {
        assert(tick.lost > 0 && tick.textOnTarget, `Rake tick without damage on the zombie: ${JSON.stringify(tick)}`)
        assert(bites.some((bite) => bite.t <= tick.t), "Rake damage before any bite")
    }
    report.hits = { cleave: cleaveHits.length, rakeBites: bites.length, rakeTicks: rakeTicks.length }
    for (const shift of report.log.filter((entry) => entry.event === "shapeshift")) {
        assert.equal(shift.state, "fighting")
        assert.equal(shift.frameAfter, legacy ? 0 : "idle_down_0")
    }
    for (const back of report.log.filter((entry) => entry.event === "returnToHuman")) {
        assert.equal(back.state, "fighting", "the animal form must end by its timer, not by the round end")
        assert.equal(back.textureAfter, "helyna")
        assert.equal(back.scale, report.final.human.scale)
    }

    // Timing, in combat-clock milliseconds (`CombatClock.nowMs`, the time the scene timers and the
    // animations run on), except the cleave: its tween runs on the tween clock (see `tweenNow`).
    // A frame boundary can move each event by up to one frame step of its clock.
    const slack = 2 * Math.max(...report.log.map((entry) => entry.dt)) + 1
    const previous = (entry, event, match = () => true) =>
        report.log.slice(0, report.log.indexOf(entry)).reverse().find((other) => other.role === entry.role && other.event === event && match(other))
    report.timingChecks = []
    const within = (label, actual, expected, clock = "combat", tolerance = slack) => {
        report.timingChecks.push({ label, clock, actualMs: Math.round(actual), expectedMs: Math.round(expected), slackMs: Math.round(tolerance), ok: Math.abs(actual - expected) <= tolerance })
    }
    for (const attack of attacks) {
        // From the play of the attack animation to its impact frame: (impact - 1) frames.
        const start = previous(attack, "startAttack", (other) => other.started && !other.wasAttacking && other.animation === attack.animation)
        assert(start, `${attack.role} landed ${attack.animation} without a recorded start`)
        within(`${attack.role} ${attack.animation} impact`, attack.t - start.t, (attack.impact - 1) * start.msPerFrame)
    }
    for (const cleave of report.log.filter((entry) => entry.event === "hitBearCleave")) {
        const land = previous(cleave, "landAttack", (other) => other.form === "bear")
        // Tolerance from the tween steps around this cleave (one late frame can stretch a single step).
        // Tolerance: two of the largest tween steps between the impact and the cleave (a stalled
        // headless frame can make one step much longer than the others; maxLag caps it).
        const steps = report.tweenTrace.filter(([at]) => at > land.tween && at <= cleave.tween + 0.001).map(([, step]) => step)
        within("bear cleave after its impact frame", cleave.tween - land.tween, report.timing.cleaveMs, "tween", 2 * Math.max(land.tweenStep, cleave.tweenStep, ...steps) + 1)
    }
    for (const back of report.log.filter((entry) => entry.event === "returnToHuman")) {
        within(`${back.role} transformation`, back.t - previous(back, "shapeshift").t, report.timing.transformationMs)
    }

    writeFileSync(join(out, `helyna-check-${legacy ? "legacy" : "atlas"}.json`), JSON.stringify(report, null, 2) + "\n")
    const late = report.timingChecks.filter(({ ok }) => !ok)
    assert.deepEqual(late, [], `events off their expected time: ${JSON.stringify(late)}`)

    // The first physics step after each form change, read inside that step (`worldstep`, after its
    // integration and its collider separation, before the sprite follows the body). The body must
    // have started that step on the new frame and scale: `prevFrame` is where Arcade took it from
    // the sprite, and `position - prevFrame` is the movement not yet applied to the sprite.
    const changes = report.log.filter((entry) => entry.event === "shapeshift" || entry.event === "returnToHuman").length
    const displayCenter = (entry) => ({ x: entry.x + (0.5 - entry.origin[0]) * entry.display[0], y: entry.y + (0.5 - entry.origin[1]) * entry.display[1] })
    const steps = report.log.filter((entry) => entry.event.endsWith(":step"))
    assert.equal(steps.length, changes)
    for (const step of steps) {
        const center = displayCenter(step)
        const start = { x: step.body.prevFrameX + step.body.w / 2, y: step.body.prevFrameY + step.body.h / 2 }
        assert(Math.abs(start.x - center.x) <= 1 && Math.abs(start.y - center.y) <= 1, `${step.role} ${step.event}: body started the step off its frame ${JSON.stringify(step)}`)
        assert.deepEqual([step.body.w, step.body.h], step.display, `${step.role} ${step.event}: body not resized with the form in its first step`)
    }
    // Visual sync, separately: after the world's post-update the sprite has followed the body.
    const syncs = report.log.filter((entry) => entry.event.endsWith(":sync"))
    assert.equal(syncs.length, changes)
    for (const sync of syncs) {
        const center = displayCenter(sync)
        assert(Math.abs(sync.body.cx - center.x) <= 1 && Math.abs(sync.body.cy - center.y) <= 1, `${sync.role} ${sync.event}: sprite not synced to its body ${JSON.stringify(sync)}`)
        assert.deepEqual([sync.body.w, sync.body.h], sync.display)
    }
    return report
}

/**
 * Per form, the Arcade body relative to the sprite, which both visuals must share: on attacks, at
 * the start of the first physics step after each form change (from `prevFrame`, so the step's own
 * movement does not count) and after the sync that follows it.
 */
function bodyGeometry(report) {
    const geometry = {}
    for (const entry of report.log.filter((other) => other.event === "landAttack" || other.event.endsWith(":step") || other.event.endsWith(":sync"))) {
        const key = entry.event === "landAttack" ? `attack:${entry.form}` : `${entry.role}:${entry.event}`
        const center = entry.event.endsWith(":step")
            ? { x: entry.body.prevFrameX + entry.body.w / 2, y: entry.body.prevFrameY + entry.body.h / 2 }
            : { x: entry.body.cx, y: entry.body.cy }
        geometry[key] ??= { size: [entry.body.w, entry.body.h], offset: [Math.round(center.x - entry.x), Math.round(center.y - entry.y)], display: entry.display, scale: entry.scale }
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
        // Kept on its own as well: the fight can be rerun alone (GF_ONLY=combat) on a loaded host.
        writeFileSync(join(out, "helyna-previews.json"), JSON.stringify(previews, null, 2) + "\n")
    }
    if (process.env.GF_ONLY === "previews") process.exit(0)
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
