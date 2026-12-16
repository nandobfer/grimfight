// GRI-63 evidence: Rukia on her rig atlas. Adapted from the GRI-36, GRI-38 and GRI-87 scripts.
// Runs against the Vite dev server of this checkout and uses the real preview manifest, Phaser
// loaders, game registries, round flow and debug menu. Writes rukia-check.json and PNG captures.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "playwright"

const base = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const out = process.env.GF_OUT ?? "."
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const evidence = { browser: `Chromium ${browser.version()}`, renderer: "headless WebGL / SwiftShader", problems: [] }
const page = await browser.newPage({ viewport: { width: 1760, height: 1080 } })
page.setDefaultTimeout(180000)
page.on("pageerror", (error) => evidence.problems.push(String(error)))
page.on("response", (response) => {
    if (response.status() >= 400) evidence.problems.push(`${response.status()} ${response.url()}`)
})
page.on("console", (message) => {
    if (["warning", "error"].includes(message.type()) && /missing.*(?:frame|texture|animation)|failed to process|already in use/i.test(message.text())) {
        evidence.problems.push(message.text())
    }
})
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
            if (this.textures && this.anims && this.scene) games.push(this)
        },
    })
    Object.defineProperty(window, "gri63Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // Copy the canvas right after Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const game = window.gri63Game
                game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
            })
    )
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) =>
    page.waitForFunction((scale) => {
        const scene = window.gri63Game?.scene.getScenes(true)[0]
        return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
    }, zoom)
const previewSprites = () =>
    page.evaluate(() =>
        window.gri63Game.scene
            .getScenes(true)[0]
            .children.list.filter((object) => object.anims?.currentAnim)
            .map((sprite) => ({
                texture: sprite.texture.key,
                animation: sprite.anims.currentAnim.key,
                index: sprite.anims.currentFrame.index,
                paused: sprite.anims.isPaused,
                present: sprite.anims.currentAnim.frames.every(({ textureFrame }) => sprite.texture.has(textureFrame)),
            }))
    )
const button = (name) => page.getByRole("button", { name, exact: true })
const isAttack = (animation) => /attacking[12]/.test(animation)

async function checkPreview() {
    const atlas = await (await fetch(new URL("assets/spritesheets/characters/rukia-rig.json", base))).json()
    const atlasImpact = Object.fromEntries(Object.entries(atlas.clips).filter(([, clip]) => clip.impactFrame).map(([name, clip]) => [name, clip.impactFrame]))

    await page.setViewportSize({ width: 2600, height: 2000 })
    await page.goto(new URL("preview/creature-rukia", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present), "preview sprites not aligned and paused on frame 1")
    await canvasShot("preview-rukia-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2), "stepping did not move the paused animations")
    await button("2x").click()
    await waitPreview(2)
    await button("Alinhar no início").click()
    await canvasShot("preview-rukia-2x")
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const rig = frames.filter(({ texture }) => texture.includes("atlas"))
    assert.equal(legacy.length, 16, "LPC legacy: 4 actions x 4 directions (no casting row)")
    assert.equal(rig.length, 20, "atlas: 5 actions x 4 directions")
    const legacyOnImpact = legacy.filter(({ animation, index }) => isAttack(animation) && index === 5).length
    const atlasOnImpact = rig.filter(({ animation, index }) => {
        const match = /(attacking[12])[-_](up|left|down|right)/.exec(animation)
        return Boolean(match) && index === atlasImpact[`${match[1]}_${match[2]}`]
    }).length
    assert.equal(legacyOnImpact, 8)
    assert.equal(atlasOnImpact, 8)
    await canvasShot("preview-rukia-impact")

    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    await canvasShot("preview-pilotos-1x")
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    const rukiaPilot = pilots.filter(({ texture }) => texture.endsWith("-rukia"))
    assert.equal(rukiaPilot.length, 20)
    await canvasShot("preview-pilotos-impact")
    await button("2x").click()
    await waitPreview(2)
    await button("Ir ao impacto").click()
    await canvasShot("preview-pilotos-2x")
    await page.setViewportSize({ width: 1760, height: 1080 })
    return {
        rukia: { legacy: legacy.length, atlas: rig.length, legacyOnImpact, atlasOnImpact, atlasImpact },
        pilots: { sprites: pilots.length, rukia: rukiaPilot.length, textures: [...new Set(pilots.map(({ texture }) => texture))].sort() },
    }
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri63Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

/** Loads each visual in a probe scene (cache-busting URLs) and measures the texture pages and the time. */
async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri63Game
        const results = {}
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            let pages
            for (let sample = 0; sample < 7; sample++) {
                const prefix = `gri63-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap =
                    (method) =>
                    (key, ...urls) => {
                        if (method !== "json") textures.add(`${prefix}:${key}`)
                        scene.load[method](`${prefix}:${key}`, ...urls.map((value) => (typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value)))
                    }
                const visual = migratedCreatureVisual("rukia", new Set(mode === "legacy" ? ["rukia"] : []))
                visual.preload({ load: { atlas: wrap("atlas"), json: wrap("json"), spritesheet: wrap("spritesheet") } })
                await new Promise((resolve, reject) => {
                    const start = performance.now()
                    scene.load.once("complete", () => {
                        samples.push(Math.round(performance.now() - start))
                        pages = [...textures].map((key) => {
                            if (!game.textures.exists(key)) throw new Error(`Missing probe texture ${key}`)
                            const { width, height } = game.textures.get(key).source[0]
                            return { width, height }
                        })
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:rukia-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:rukia-atlas-data`)
                game.scene.remove(prefix)
            }
            results[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[3], pages }
        }
        return results
    })
}

/** Rukia x2 next to a migrated character and a legacy one, against migrated and legacy monsters. */
async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri63Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri63-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const rukia = add("rukia", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "rukia").length
        const animationCount = () => [...game.anims.anims.keys()].filter((key) => key.startsWith("rukia-")).length
        const resources = [textureCount(), animationCount()]
        add("rukia", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Rukia added resources")
        add("iago", 2)
        add("fandral", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
            unit.updateDepth()
        }
        window.gri63Rukia = rukia
        const source = game.textures.get("rukia").source[0]
        return { resources, frame: rukia.frame.name, texture: { width: source.width, height: source.height } }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri63Rukia
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri63Game
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const variant of ["attacking1", "attacking2"]) {
                const hits = []
                unit.getAttackingAnimation = () => variant
                unit.landAttack = () => hits.push(unit.anims.currentFrame.index)
                const start = time
                unit.startAttack()
                let end = time
                for (let tick = 0; tick < 600 && unit.attacking; tick++) {
                    time += 1000 / 60
                    game.headlessStep(time, 1000 / 60)
                    end = time
                    const { x, y } = unit.body.offset
                    if (x !== before.x || y !== before.y || unit.body.sourceWidth !== before.w || unit.body.sourceHeight !== before.h || unit.width !== 64 || unit.height !== 64 || unit.originX !== 0.5 || unit.originY !== 0.75 || unit.depth !== depth) {
                        throw new Error(`Geometry changed during ${variant}`)
                    }
                }
                results.push({ variant, hits, expected: unit.getAttackAnimationImpactFrame(variant), durationMs: Math.round(end - start), expectedMs: Math.round(1000 / unit.getAttackingSpeed()) })
            }
        } finally {
            unit.getAttackingAnimation = variantFor
            unit.landAttack = land
            game.loop.wake()
        }
        return { before, depth, results }
    })
}

/**
 * Frozen Blades on real frames (the tween chain advances with the game loop), in the round the mixed
 * fight started, so every unit keeps updating (depth on its grid row included) and nobody dies:
 * Rukia dashes to five enemies and strikes on each arrival. Every frame of the cast records the texture, the frame size,
 * the origin, the Arcade body relative to the sprite and the depth against the grid row.
 */
async function checkFrozenBlades() {
    await page.evaluate(() => {
        const unit = window.gri63Rukia
        const scene = unit.scene
        if (scene.state !== "fighting") throw new Error(`Frozen Blades check needs a running round, got ${scene.state}`)
        const enemies = scene.enemyTeam.getChildren()
        const units = [...scene.playerTeam.getChildren(), ...enemies]
        unit.target = enemies[0]
        const record = { samples: [], dashes: [], hits: [], animationsBefore: [...window.gri63Game.anims.anims.keys()].length, done: false }
        window.gri63Blades = record
        const restore = []
        for (const enemy of enemies) {
            const original = enemy.takeDamage
            enemy.takeDamage = function (...args) {
                if (args[1] === unit && args[5] === unit.abilityName) record.hits.push({ enemy: enemy.name, type: args[2], at: [Math.round(unit.x), Math.round(unit.y)] })
                return original.apply(this, args)
            }
            restore.push(() => (enemy.takeDamage = original))
        }
        const onMove = (_creature, x, y) => {
            if (typeof x === "number") record.dashes.push([Math.round(x), Math.round(y)])
        }
        unit.on("move", onMove)
        const start = performance.now()
        const onUpdate = () => {
            for (const creature of units) if (creature.active) creature.health = creature.maxHealth
            const scale = unit.scaleX
            const row = scene.grid.worldToCell(unit.x, unit.y)?.row
            record.samples.push({
                casting: unit.casting,
                texture: unit.texture.key,
                frame: unit.frame.name,
                size: `${unit.width}x${unit.height}`,
                origin: `${unit.originX},${unit.originY}`,
                body: `${(Math.round((unit.body.x - (unit.x - unit.displayOriginX * scale)) * 100) / 100 + 0).toFixed(2)},${(Math.round((unit.body.y - (unit.y - unit.displayOriginY * scale)) * 100) / 100 + 0).toFixed(2)},${unit.body.sourceWidth}x${unit.body.sourceHeight}`,
                row: row ?? null,
                depth: unit.depth,
                x: Math.round(unit.x),
                y: Math.round(unit.y),
            })
            const moving = scene.tweens.getTweensOf(unit).length > 0
            if (!unit.casting && !moving && performance.now() - start > 200) {
                scene.events.off("postupdate", onUpdate)
                unit.off("move", onMove)
                for (const undo of restore) undo()
                record.animationsAfter = [...window.gri63Game.anims.anims.keys()].length
                record.done = true
            }
        }
        scene.events.on("postupdate", onUpdate)
        unit.castAbility()
    })
    // Mid-dash capture, then wait for the end of the chain.
    await page.waitForFunction(() => window.gri63Blades.dashes.length >= 2)
    await shot("frozen-blades")
    await page.waitForFunction(() => window.gri63Blades.done, null, { timeout: 30000 })
    const record = await page.evaluate(() => window.gri63Blades)
    const summary = {
        dashes: record.dashes.length,
        hits: record.hits.length,
        hitTypes: [...new Set(record.hits.map(({ type }) => type))].sort(),
        samples: record.samples.length,
        textures: [...new Set(record.samples.map(({ texture }) => texture))],
        sizes: [...new Set(record.samples.map(({ size }) => size))],
        origins: [...new Set(record.samples.map(({ origin }) => origin))],
        bodies: [...new Set(record.samples.map(({ body }) => body))],
        // The tween moves the sprite after the creature's own update set its depth, so a frame may
        // still show the row of the previous frame (the same for every visual); never anything else.
        depthOnRow: record.samples.filter(({ row, depth }) => row === null || depth === row).length,
        depthOnPreviousRow: record.samples.filter(({ row, depth }, index) => row !== null && depth !== row && depth === record.samples[index - 1]?.row).length,
        depthElsewhere: record.samples.filter(({ row, depth }, index) => row !== null && depth !== row && depth !== record.samples[index - 1]?.row).length,
        depthElsewhereSamples: record.samples
            .map((sample, index) => ({ ...sample, previousRow: record.samples[index - 1]?.row, index }))
            .filter(({ row, depth, previousRow }) => row !== null && depth !== row && depth !== previousRow),
        positions: new Set(record.samples.map(({ x, y }) => `${x},${y}`)).size,
        animationsBefore: record.animationsBefore,
        animationsAfter: record.animationsAfter,
    }
    evidence.frozenBlades = summary
    // Five striking dashes, then the dash back next to the original target (also a `move`).
    assert.equal(summary.dashes, 6, "Frozen Blades dashes five times and returns")
    assert.equal(summary.hits, 10, "each of the five dashes deals its physical and its cold hit")
    assert.deepEqual(summary.hitTypes, ["cold", "normal"])
    assert.deepEqual(summary.textures, ["rukia"])
    assert.deepEqual(summary.sizes, ["64x64"])
    assert.deepEqual(summary.origins, ["0.5,0.75"])
    assert.equal(summary.bodies.length, 1, `body moved relative to the sprite: ${summary.bodies}`)
    assert.equal(summary.depthElsewhere, 0, "depth left the grid row during the dashes")
    assert(summary.positions > summary.dashes, "the dashes did not move the sprite")
    assert.equal(summary.animationsAfter, summary.animationsBefore)
    return summary
}

/**
 * Mixed fight through the normal round flow on a fixed 60 FPS clock: the AI chooses targets, attacks
 * and casts. Records every Rukia attack (impact frames, duration) and the Arcade body every step.
 */
async function checkMixedFight() {
    const result = await page.evaluate(() => {
        const game = window.gri63Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri63Rukia
        const tick = 1000 / 60
        const attacks = []
        let current
        let elapsed = 0
        let casts = 0
        const bodyRelative = new Set()
        const bodySizes = new Set()
        const land = unit.landAttack
        const cast = unit.castAbility
        const finish = (status, extra = {}) => {
            if (!current) return
            attacks.push({
                ...current,
                status,
                durationMs: Math.round(elapsed - current.start),
                ...(status === "interrupted" ? { legitimate: !current.target?.active || scene.state !== "fighting" || unit.casting || unit.frozen } : {}),
                ...extra,
            })
            current = undefined
        }
        const onStart = (animation) => {
            if (current && animation.key !== current.key) finish("interrupted", { by: animation.key })
            if (!/-attacking/.test(animation.key)) return
            const variant = animation.key.split("-")[1]
            current = { key: animation.key, variant, start: elapsed, impacts: [], configuredImpact: unit.getAttackAnimationImpactFrame(variant), expectedMs: Math.round(1000 / unit.getAttackingSpeed()), target: unit.target }
        }
        const onComplete = (animation) => {
            if (current && animation.key === current.key) finish("completed")
        }
        const onStop = (animation) => {
            if (current && animation.key === current.key) finish("interrupted", { by: "stop" })
        }
        unit.on("animationstart", onStart)
        unit.on("animationcomplete", onComplete)
        unit.on("animationstop", onStop)
        unit.landAttack = function (...args) {
            current?.impacts.push(this.anims.currentFrame?.index)
            return land.apply(this, args)
        }
        unit.castAbility = function (...args) {
            casts += 1
            return cast.apply(this, args)
        }
        game.loop.sleep()
        let time = scene.time.now
        try {
            scene.requestStartRound()
            unit.mana = unit.maxMana * 0.9
            const completedVariants = () => new Set(attacks.filter((attack) => attack.status === "completed").map((attack) => attack.variant))
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            for (let step = 0; step < 60 * 60 && (completedVariants().size < 2 || casts < 1) && scene.state === "fighting"; step++) {
                for (const creature of units) if (creature.active) creature.health = creature.maxHealth
                time += tick
                elapsed += tick
                game.headlessStep(time, tick)
                if (!unit.active || !unit.body) break
                const scale = unit.scaleX
                bodyRelative.add(`${(Math.round((unit.body.x - (unit.x - unit.displayOriginX * scale)) * 100) / 100 + 0).toFixed(2)},${(Math.round((unit.body.y - (unit.y - unit.displayOriginY * scale)) * 100) / 100 + 0).toFixed(2)},${unit.originX},${unit.originY}`)
                bodySizes.add(`${unit.body.sourceWidth}x${unit.body.sourceHeight}`)
            }
            finish("open")
            return { state: scene.state, elapsedMs: Math.round(elapsed), attacks: attacks.map(({ target, ...attack }) => ({ ...attack, target: target?.name })), casts, bodyRelative: [...bodyRelative], bodySizes: [...bodySizes] }
        } finally {
            unit.off("animationstart", onStart)
            unit.off("animationcomplete", onComplete)
            unit.off("animationstop", onStop)
            unit.landAttack = land
            unit.castAbility = cast
            game.loop.wake()
        }
    })
    await shot("battle-rukia")
    return result
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/rukia${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
    await portrait.waitFor()
    await portrait.evaluate((img) => img.decode())
    const result = await portrait.evaluate((img) => ({ src: img.getAttribute("src").split("?")[0], width: img.width }))
    await page.getByRole("dialog").screenshot({ path: join(out, `history-${mode}.png`) })
    await button("Fechar histórico").click()
    await button("Fechar Menu").click()
    return result
}

async function switchVisual() {
    await button("Open debug menu").click()
    await page.getByLabel("rukia (LPC)", { exact: true }).click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

const snapshot = () =>
    page.evaluate(() => {
        const game = window.gri63Game
        const scene = game.scene.getScene("Game")
        const source = game.textures.get("rukia").source[0]
        return {
            team: scene.playerTeam
                .getChildren()
                .map((unit) => unit.getDto())
                .sort((a, b) => a.id.localeCompare(b.id)),
            floor: scene.floor,
            gold: scene.playerGold,
            lives: scene.playerLives,
            bench: localStorage.getItem("bench"),
            store: localStorage.getItem("store"),
            rukiaTexture: `${source.width}x${source.height}`,
            legacyChoice: localStorage.getItem("legacy-creature-visuals"),
        }
    })

try {
    console.log("Preview")
    evidence.preview = await checkPreview()
    console.log("Load, combat and Frozen Blades")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() =>
        localStorage.setItem("gamerecords", JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: "rukia", id: "gri63-record", level: 1, items: [] }], traits: [] }]))
    )
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    evidence.load = await probeLoad()
    assert.equal(evidence.load.atlas.pages.length, 1)
    assert.equal(evidence.load.legacy.pages.length, 1)
    evidence.battle = await prepareBattle()
    assert.deepEqual(evidence.battle.resources, [1, 20])
    assert.equal(evidence.battle.frame, "idle_down_0")
    evidence.attacks = await checkAttacks()
    for (const attack of evidence.attacks.results) assert.deepEqual(attack.hits, [attack.expected], `${attack.variant} hits ${attack.hits}`)
    evidence.fight = await checkMixedFight()
    evidence.frozenBlades = await checkFrozenBlades()
    const { fight } = evidence
    for (const variant of ["attacking1", "attacking2"]) {
        assert(fight.attacks.some((attack) => attack.variant === variant && attack.status === "completed"), `no completed ${variant} in the fight`)
    }
    for (const attack of fight.attacks) {
        if (attack.status === "completed") {
            assert.deepEqual(attack.impacts, [attack.configuredImpact], `${attack.key}: impacts ${attack.impacts}`)
        } else if (attack.status === "interrupted") {
            assert(attack.impacts.length <= 1, `${attack.key}: impacts ${attack.impacts}`)
            if (attack.impacts.length === 0) assert(attack.legitimate, `${attack.key} interrupted before its impact by ${attack.by}`)
        }
    }
    fight.summary = Object.fromEntries(
        ["attacking1", "attacking2"].map((variant) => {
            const of = fight.attacks.filter((attack) => attack.variant === variant)
            return [variant, { completed: of.filter((attack) => attack.status === "completed").length, interrupted: of.filter((attack) => attack.status === "interrupted").length }]
        })
    )
    delete fight.attacks
    assert(fight.casts >= 1, "Rukia did not cast Frozen Blades in the fight")
    assert.equal(fight.bodyRelative.length, 1, `body moved relative to the sprite: ${JSON.stringify(fight.bodyRelative)}`)
    assert.deepEqual(fight.bodySizes, ["64x64"])

    console.log("Reversal")
    await page.reload()
    await button("Continuar").click()
    await waitGame()
    await prepareBattle()
    evidence.portrait = { atlas: await captureHistory("atlas") }
    const before = await snapshot()
    await shot("reversal-atlas")
    await switchVisual()
    const legacy = await snapshot()
    await shot("reversal-legacy")
    evidence.portrait.legacy = await captureHistory("legacy")
    await switchVisual()
    const back = await snapshot()
    for (const after of [legacy, back]) {
        assert.deepEqual(after.team, before.team)
        for (const key of ["floor", "gold", "lives", "bench", "store"]) assert.equal(after[key], before[key], key)
    }
    assert.equal(legacy.rukiaTexture, "832x3456")
    assert.equal(back.rukiaTexture, before.rukiaTexture)
    evidence.reversal = {
        textures: { before: before.rukiaTexture, legacy: legacy.rukiaTexture, back: back.rukiaTexture },
        legacyChoice: { legacy: legacy.legacyChoice, back: back.legacyChoice },
        sameTeam: true,
        sameFloorGoldLives: [before.floor, before.gold, before.lives],
        sameBenchAndStore: true,
    }
    assert.deepEqual(evidence.problems, [])
} catch (error) {
    evidence.problems.push(error.stack ?? String(error))
    await shot("failure").catch(() => undefined)
    console.error(error)
} finally {
    writeFileSync(join(out, "rukia-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
