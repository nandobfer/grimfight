// GRI-71 evidence: Ragnaros on her rig atlas. Adapted from the GRI-36, GRI-38 and GRI-87 scripts.
// Runs against the Vite dev server of this checkout and uses the real preview manifest, Phaser
// loaders, game registries, round flow and debug menu. Writes ragnaros-check.json and PNG captures.
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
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
    Object.defineProperty(window, "gri71Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

/** Ragnaros's Arcade body against her sprite: no offset and the 64x64 frame (offset x, offset y, source size). */
const EXPECTED_RAGNAROS_BODY = "0.00,0.00,64x64"

const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const canvasShot = async (name) => {
    // Copy the canvas right after Phaser draws it, before WebGL discards its drawing buffer.
    const data = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const game = window.gri71Game
                game.events.once("postrender", () => resolve(game.canvas.toDataURL("image/png").split(",")[1]))
            })
    )
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"))
}
const waitPreview = (zoom) =>
    page.waitForFunction((scale) => {
        const scene = window.gri71Game?.scene.getScenes(true)[0]
        return scene?.sys.settings.key.endsWith(`-${scale}`) && scene.children.list.some((object) => object.anims?.currentAnim)
    }, zoom)
const previewSprites = () =>
    page.evaluate(() =>
        window.gri71Game.scene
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
    const atlas = await (await fetch(new URL("assets/spritesheets/characters/ragnaros.json", base))).json()
    const atlasImpact = Object.fromEntries(Object.entries(atlas.clips).filter(([, clip]) => clip.impactFrame).map(([name, clip]) => [name, clip.impactFrame]))

    await page.setViewportSize({ width: 2600, height: 2000 })
    await page.goto(new URL("preview/creature-ragnaros", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    const first = await previewSprites()
    assert(first.every(({ paused, index, present }) => paused && index === 1 && present), "preview sprites not aligned and paused on frame 1")
    await canvasShot("preview-ragnaros-1x")
    await button("Próximo quadro").click()
    assert((await previewSprites()).some(({ index }) => index === 2), "stepping did not move the paused animations")
    await button("2x").click()
    await waitPreview(2)
    await button("Alinhar no início").click()
    await canvasShot("preview-ragnaros-2x")
    await button("Ir ao impacto").click()
    const frames = await previewSprites()
    const legacy = frames.filter(({ texture }) => texture.includes("legacy"))
    const rig = frames.filter(({ texture }) => texture.includes("atlas"))
    assert.equal(legacy.length, 20, "SVG legacy: 5 actions x 4 directions")
    assert.equal(rig.length, 20, "atlas: 5 actions x 4 directions")
    // ragnaros.svg lands attacking1 on its 5th frame and attacking2 on its 4th.
    const legacyImpact = { attacking1: 5, attacking2: 4 }
    const legacyOnImpact = legacy.filter(({ animation, index }) => isAttack(animation) && index === legacyImpact[/attacking[12]/.exec(animation)[0]]).length
    const atlasOnImpact = rig.filter(({ animation, index }) => {
        const match = /(attacking[12])[-_](up|left|down|right)/.exec(animation)
        return Boolean(match) && index === atlasImpact[`${match[1]}_${match[2]}`]
    }).length
    assert.equal(legacyOnImpact, 8)
    assert.equal(atlasOnImpact, 8)
    await canvasShot("preview-ragnaros-impact")

    await page.goto(new URL("preview/creature-pilotos", base).href, { waitUntil: "domcontentloaded" })
    await button("1x (escala real)").click()
    await waitPreview(1)
    await button("Alinhar no início").click()
    await canvasShot("preview-pilotos-1x")
    await button("Ir ao impacto").click()
    const pilots = await previewSprites()
    const ragnarosPilot = pilots.filter(({ texture }) => texture.endsWith("-ragnaros"))
    assert.equal(ragnarosPilot.length, 20)
    await canvasShot("preview-pilotos-impact")
    await button("2x").click()
    await waitPreview(2)
    await button("Ir ao impacto").click()
    await canvasShot("preview-pilotos-2x")
    await page.setViewportSize({ width: 1760, height: 1080 })
    return {
        ragnaros: { legacy: legacy.length, atlas: rig.length, legacyOnImpact, atlasOnImpact, atlasImpact },
        pilots: { sprites: pilots.length, ragnaros: ragnarosPilot.length, textures: [...new Set(pilots.map(({ texture }) => texture))].sort() },
    }
}

/**
 * The load measurements as rows of `docs/evidence/gri-36/load-times.json` evidence: one per visual,
 * with the SHA-256 of the files served (the atlas rows name the committed PNG and JSON they measured).
 */
async function loadRows(load) {
    const sha256 = async (path) => createHash("sha256").update(Buffer.from(await (await fetch(new URL(`assets/${path}`, base))).arrayBuffer())).digest("hex")
    const files = {
        atlas: ["spritesheets/characters/ragnaros.png", "spritesheets/characters/ragnaros.json"],
        legacy: ["spritesheets/characters/ragnaros.svg"],
    }
    const rows = []
    for (const visual of ["legacy", "atlas"]) {
        const hashes = {}
        for (const path of files[visual]) hashes[path] = await sha256(path)
        rows.push({ creature: "ragnaros", visual, medianMs: load[visual].medianMs, samples: load[visual].samples, files: hashes })
    }
    return rows
}

async function waitGame() {
    await button("Open debug menu").waitFor()
    await page.waitForFunction(() => window.gri71Game?.scene.getScene("Game")?.playerTeam?.getChildren().length > 0)
}

/** Loads each visual in a probe scene (cache-busting URLs) and measures the texture pages and the time. */
async function probeLoad() {
    return page.evaluate(async () => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.gri71Game
        const results = {}
        for (const mode of ["atlas", "legacy"]) {
            const samples = []
            let pages
            for (let sample = 0; sample < 7; sample++) {
                const prefix = `gri71-probe-${mode}-${sample}`
                const scene = game.scene.add(prefix, {}, true)
                scene.load.setPath("assets")
                const textures = new Set()
                const wrap =
                    (method) =>
                    (key, ...urls) => {
                        if (method !== "json") textures.add(`${prefix}:${key}`)
                        scene.load[method](`${prefix}:${key}`, ...urls.map((value) => (typeof value === "string" ? `${value}${value.includes("?") ? "&" : "?"}probe=${prefix}` : value)))
                    }
                const visual = migratedCreatureVisual("ragnaros", new Set(mode === "legacy" ? ["ragnaros"] : []))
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
                        if (mode === "atlas" && Object.keys(scene.cache.json.get(`${prefix}:ragnaros-atlas-data`).animations).length !== 20) {
                            reject(new Error("Unexpected atlas metadata"))
                            return
                        }
                        resolve()
                    })
                    scene.load.once("loaderror", (file) => reject(new Error(`Probe could not load ${file.key}`)))
                    scene.load.start()
                })
                for (const key of textures) game.textures.remove(key)
                scene.cache.json.remove(`${prefix}:ragnaros-atlas-data`)
                game.scene.remove(prefix)
            }
            results[mode] = { samples, medianMs: [...samples].sort((a, b) => a - b)[3], pages }
        }
        return results
    })
}

/** Ragnaros x2 next to a migrated character and a legacy one, against migrated and legacy monsters. */
async function prepareBattle() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.gri71Game
        const scene = game.scene.getScene("Game")
        const players = scene.playerTeam
        const enemies = scene.enemyTeam
        for (const team of [players, enemies]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const { width, height } = scene.scale
        const add = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri71-${index}`)
            players.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.09), height * 0.62)
            unit.updateDepth()
            return unit
        }
        const ragnaros = add("ragnaros", 0)
        const textureCount = () => game.textures.getTextureKeys().filter((key) => key === "ragnaros").length
        const animationCount = () => [...game.anims.anims.keys()].filter((key) => key.startsWith("ragnaros-")).length
        const resources = [textureCount(), animationCount()]
        add("ragnaros", 1)
        if (resources.join() !== [textureCount(), animationCount()].join()) throw new Error("A second Ragnaros added resources")
        add("iago", 2)
        add("fandral", 3)
        for (const [index, name] of ["zombie", "skeleton", "slime"].entries()) {
            const unit = MonsterRegistry.create(name, scene)
            enemies.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.35 + index * 0.11), height * 0.4)
            unit.updateDepth()
        }
        window.gri71Ragnaros = ragnaros
        const source = game.textures.get("ragnaros").source[0]
        return { resources, frame: ragnaros.frame.name, texture: { width: source.width, height: source.height } }
    })
}

async function checkAttacks() {
    return page.evaluate(() => {
        const unit = window.gri71Ragnaros
        const target = unit.scene.enemyTeam.getChildren()[0]
        const land = unit.landAttack
        const variantFor = unit.getAttackingAnimation
        const before = { x: unit.body.offset.x, y: unit.body.offset.y, w: unit.body.sourceWidth, h: unit.body.sourceHeight }
        const depth = unit.depth
        const results = []
        unit.target = target
        const game = window.gri71Game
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
 * Mixed fight through the normal round flow on a fixed 60 FPS clock: the AI chooses targets and
 * attacks. Records every Ragnaros attack (impact frames, duration), every Lava Retaliation (the
 * attacker, where the cone leaves from relative to his sprite, the frame it erupts on) and the Arcade
 * body every step.
 */
async function checkMixedFight() {
    const result = await page.evaluate(() => {
        const game = window.gri71Game
        const scene = game.scene.getScene("Game")
        const unit = window.gri71Ragnaros
        const tick = 1000 / 60
        const attacks = []
        const retaliations = []
        let current
        let elapsed = 0
        const bodyRelative = new Set()
        const bodySizes = new Set()
        const land = unit.landAttack
        const drawFrame = unit.drawLavaConeFrame
        const coneFx = unit.drawLavaConeFx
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
        const onCast = () => retaliations.push({ at: Math.round(elapsed), attacker: unit.target?.name, attackerUnit: unit.target, frames: [] })
        unit.on("animationstart", onStart)
        unit.on("animationcomplete", onComplete)
        unit.on("animationstop", onStop)
        unit.on("cast", onCast)
        unit.landAttack = function (...args) {
            current?.impacts.push(this.anims.currentFrame?.index)
            return land.apply(this, args)
        }
        // Each cone graphic belongs to the eruption that created it: a frame still drawn by an earlier
        // cone never counts for a later one.
        const coneOwner = new Map()
        let unownedFrames = 0
        unit.drawLavaConeFx = function (...args) {
            const add = this.scene.add
            const graphics = add.graphics
            const owner = retaliations.at(-1)
            add.graphics = function (...graphicArgs) {
                const graphic = graphics.apply(this, graphicArgs)
                if (owner) coneOwner.set(graphic, owner)
                return graphic
            }
            try {
                return coneFx.apply(this, args)
            } finally {
                add.graphics = graphics
            }
        }
        // Every frame of the cone as the tween really draws it: the points handed to the graphic,
        // measured against the sprite (origin 0.5, 0.75) and against the attacker's direction.
        unit.drawLavaConeFrame = function (graphic, angle, progress) {
            const moves = []
            const lines = []
            const { moveTo, lineTo } = graphic
            graphic.moveTo = function (x, y) {
                moves.push({ x, y })
                return moveTo.call(this, x, y)
            }
            graphic.lineTo = function (x, y) {
                lines.push({ x, y })
                return lineTo.call(this, x, y)
            }
            try {
                return drawFrame.call(this, graphic, angle, progress)
            } finally {
                graphic.moveTo = moveTo
                graphic.lineTo = lineTo
                const last = coneOwner.get(graphic)
                const [origin] = moves
                if (!last) unownedFrames++
                else if (origin && lines.length) {
                    const center = lines.reduce((sum, point) => ({ x: sum.x + point.x / lines.length, y: sum.y + point.y / lines.length }), { x: 0, y: 0 })
                    const heading = Math.atan2(center.y - origin.y, center.x - origin.x)
                    const toward = Math.atan2(last.attackerUnit.y - origin.y, last.attackerUnit.x - origin.x)
                    const off = Math.abs(Math.atan2(Math.sin(heading - toward), Math.cos(heading - toward)))
                    last.frames.push({
                        progress: Math.round(progress * 100) / 100,
                        dx: Math.round((origin.x - this.x) * 10) / 10,
                        dy: Math.round((origin.y - this.y) * 10) / 10,
                        offDegrees: Math.round((off * 180) / Math.PI),
                        depthOverSprite: graphic.depth - this.depth,
                        frame: this.frame.name,
                    })
                }
            }
        }
        game.loop.sleep()
        let time = scene.time.now
        try {
            scene.requestStartRound()
            const completedVariants = () => new Set(attacks.filter((attack) => attack.status === "completed").map((attack) => attack.variant))
            const units = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
            const coneDrawn = () => retaliations.length >= 2 && retaliations.every((retaliation) => retaliation.frames.length >= 3)
            for (let step = 0; step < 60 * 60 && (completedVariants().size < 2 || !coneDrawn()) && scene.state === "fighting"; step++) {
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
            return {
                state: scene.state,
                elapsedMs: Math.round(elapsed),
                attacks: attacks.map(({ target, ...attack }) => ({ ...attack, target: target?.name })),
                retaliations: retaliations.map(({ attackerUnit, ...retaliation }) => retaliation),
                unownedConeFrames: unownedFrames,
                bodyRelative: [...bodyRelative],
                bodySizes: [...bodySizes],
            }
        } finally {
            unit.off("animationstart", onStart)
            unit.off("animationcomplete", onComplete)
            unit.off("animationstop", onStop)
            unit.off("cast", onCast)
            unit.landAttack = land
            unit.drawLavaConeFrame = drawFrame
            unit.drawLavaConeFx = coneFx
            game.loop.wake()
        }
    })
    await shot("battle-ragnaros")
    return result
}

async function captureHistory(mode) {
    await button("Open menu").click()
    await button("Histórico").click()
    await page.getByRole("tab", { name: /Runs/ }).click()
    const portrait = page.getByRole("dialog").locator(`img[src*="/portraits/ragnaros${mode === "atlas" ? "-rig" : ""}.webp"]`).first()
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
    await page.getByLabel("ragnaros (SVG)", { exact: true }).click()
    await Promise.all([page.waitForEvent("domcontentloaded"), button("aplicar e recarregar").click()])
    await button("Continuar").click()
    await waitGame()
}

const snapshot = () =>
    page.evaluate(() => {
        const game = window.gri71Game
        const scene = game.scene.getScene("Game")
        const source = game.textures.get("ragnaros").source[0]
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
            ragnarosTexture: `${source.width}x${source.height}`,
            legacyChoice: localStorage.getItem("legacy-creature-visuals"),
        }
    })

try {
    console.log("Preview")
    evidence.preview = await checkPreview()
    console.log("Load, combat and Lava Retaliation")
    await page.goto(base, { waitUntil: "domcontentloaded" })
    await page.evaluate(() =>
        localStorage.setItem("gamerecords", JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: "ragnaros", id: "gri71-record", level: 1, items: [] }], traits: [] }]))
    )
    await page.reload()
    await button("Nova Masmorra").click()
    await waitGame()
    evidence.load = await probeLoad()
    evidence.loadRows = await loadRows(evidence.load)
    assert.equal(evidence.load.atlas.pages.length, 1)
    assert.equal(evidence.load.legacy.pages.length, 1)
    evidence.battle = await prepareBattle()
    assert.deepEqual(evidence.battle.resources, [1, 20])
    assert.equal(evidence.battle.frame, "idle_down_0")
    evidence.attacks = await checkAttacks()
    for (const attack of evidence.attacks.results) assert.deepEqual(attack.hits, [attack.expected], `${attack.variant} hits ${attack.hits}`)
    evidence.fight = await checkMixedFight()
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
    // Lava Retaliation: it erupts at the attackers, from his chest (inside his frame, above the feet).
    assert(fight.retaliations.length >= 1, "Ragnaros never retaliated in the fight")
    assert.equal(fight.unownedConeFrames, 0, "cone frames drawn by a graphic no eruption created")
    for (const retaliation of fight.retaliations) {
        assert(retaliation.attacker, `retaliation at ${retaliation.at} ms without an attacker`)
        assert(retaliation.frames.length >= 3, `retaliation at ${retaliation.at} ms drew ${retaliation.frames.length} cone frames`)
        // Its own cone from the start of its tween, never the tail of an earlier one.
        assert(retaliation.frames[0].progress < 0.5, `retaliation at ${retaliation.at} ms starts at progress ${retaliation.frames[0].progress}`)
        for (let index = 1; index < retaliation.frames.length; index++) {
            assert(retaliation.frames[index].progress >= retaliation.frames[index - 1].progress, `retaliation at ${retaliation.at} ms: progress goes back`)
        }
        for (const frame of retaliation.frames) {
            const label = `retaliation at ${retaliation.at} ms, cone ${JSON.stringify(frame)}`
            // From his chest: inside the 64x64 frame, above the sprite origin (which sits above the feet).
            assert(Math.abs(frame.dx) <= 32 && frame.dy < 0 && frame.dy >= -48, label)
            // Toward the attacker, drawn over the sprite.
            assert(frame.offDegrees < 15, label)
            assert(frame.depthOverSprite > 0, label)
        }
    }
    // Every step of the fight: no body offset against the sprite, origin on the feet and the 64x64 body.
    assert.deepEqual(fight.bodyRelative, ["0.00,0.00,0.5,0.75"], `body moved relative to the sprite: ${JSON.stringify(fight.bodyRelative)}`)
    assert.deepEqual(fight.bodySizes, [EXPECTED_RAGNAROS_BODY.split(",")[2]])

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
    assert.equal(legacy.ragnarosTexture, "576x1280")
    assert.equal(back.ragnarosTexture, before.ragnarosTexture)
    evidence.reversal = {
        textures: { before: before.ragnarosTexture, legacy: legacy.ragnarosTexture, back: back.ragnarosTexture },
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
    writeFileSync(join(out, "ragnaros-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
process.exitCode = evidence.problems.length ? 1 : 0
