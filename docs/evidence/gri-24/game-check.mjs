// GRI-24 in-game check: loads the real game (Vite dev server) in Chromium, fails on missing
// frames / duplicated texture keys / failed requests, inventories the fire textures that are
// actually loaded, measures the live fire sprites (apparent size, origin, hitbox) and the
// performance monitor in preparation and combat, and saves screenshots.
//
//   GF_URL=http://127.0.0.1:7162/ GF_LABEL=after node docs/evidence/gri-24/game-check.mjs
//
// Works against the code before (per-image textures) and after (atlases): fire sprites are
// recognised by texture key in both layouts. Requires the `playwright` package.
import { chromium } from "playwright"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7162/"
const LABEL = process.env.GF_LABEL ?? "after"
const OUT = process.env.GF_OUT ?? dirname(fileURLToPath(import.meta.url))
const SPEED = Number(process.env.GF_SPEED ?? 1)
mkdirSync(OUT, { recursive: true })

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const log = (...args) => console.log(new Date().toISOString(), LABEL, ...args)

const browser = await chromium.launch({ channel: process.env.GF_CHANNEL || undefined, executablePath: process.env.GF_CHROME || undefined, args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-precise-memory-info"] })
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
const page = await context.newPage()

const problems = []
const otherConsoleErrors = []
page.on("pageerror", (error) => problems.push(`pageerror: ${error}`))
page.on("console", (message) => {
    const text = message.text()
    const severe = message.type() === "error" || message.type() === "warning"
    if (severe && /Frame missing|Texture key already in use|Failed to process file|not found|__MISSING|texture|atlas|frame/i.test(text)) problems.push(`console ${message.type()}: ${text}`)
    else if (message.type() === "error") otherConsoleErrors.push(text.slice(0, 200))
})
page.on("response", (response) => {
    if (response.status() >= 400) problems.push(`HTTP ${response.status()} ${response.url()}`)
})

// Capture the Phaser.Game instance when Phaser registers itself as a global (no app code change).
await page.addInitScript(() => {
    let phaser
    Object.defineProperty(window, "Phaser", {
        configurable: true,
        get: () => phaser,
        set(value) {
            phaser = value
            const boot = value?.Game?.prototype?.boot
            if (boot && !boot.__gri24) {
                value.Game.prototype.boot = function (...args) {
                    window.__gri24Game = this
                    return boot.apply(this, args)
                }
                value.Game.prototype.boot.__gri24 = true
            }
        },
    })
})

const FIRE_KEY = /^(fx-fireball|fx-firehit|fx-torch|fireball\d+|firehit\d+|fire\d+)$/

function inventoryInPage(fireKeySource) {
    const fireKey = new RegExp(fireKeySource)
    const game = window.__gri24Game
    const keys = game.textures.getTextureKeys()
    const fire = []
    let totalBytes = 0
    for (const key of keys) {
        const texture = game.textures.get(key)
        let bytes = 0
        for (const source of texture.source) bytes += (source.width || 0) * (source.height || 0) * 4
        totalBytes += bytes
        if (fireKey.test(key)) fire.push({ key, sources: texture.source.map((source) => `${source.width}x${source.height}`), frames: texture.getFrameNames().length, bytes })
    }
    const group = (pattern) => fire.filter((entry) => pattern.test(entry.key))
    const sum = (entries) => entries.reduce((total, entry) => total + entry.bytes, 0)
    const sequences = {
        fireball: group(/^(fx-fireball|fireball\d+)$/),
        fireHit: group(/^(fx-firehit|firehit\d+)$/),
        torch: group(/^(fx-torch|fire\d+)$/),
    }
    return {
        textureKeys: keys.length,
        allTexturesBytes: totalBytes,
        legacyKeys: fire.filter((entry) => /\d+$/.test(entry.key)).length,
        atlasKeys: fire.filter((entry) => entry.key.startsWith("fx-")).map((entry) => ({ key: entry.key, sources: entry.sources, frames: entry.frames })),
        sequences: Object.fromEntries(Object.entries(sequences).map(([name, entries]) => [name, { textures: entries.length, bytes: sum(entries), mib: Math.round((sum(entries) / 1048576) * 100) / 100 }])),
        fireBytes: sum(fire),
        fireMiB: Math.round((sum(fire) / 1048576) * 100) / 100,
    }
}

function liveFireSprites(fireKeySource) {
    const fireKey = new RegExp(fireKeySource)
    const scene = window.__gri24Game.scene.getScene("Game")
    const sprites = []
    const visit = (object) => {
        if (object?.list) object.list.forEach(visit)
        if (!object?.texture || !fireKey.test(object.texture.key) || !object.visible) return
        const key = object.texture.key
        const kind = /fireball/.test(key) ? "fireball" : /firehit/.test(key) ? "fireHit" : "torch"
        sprites.push({
            kind,
            animation: object.anims?.currentAnim?.key ?? null,
            animationFrames: object.anims?.currentAnim?.frames?.length ?? null,
            frameRate: object.anims?.currentAnim?.frameRate ?? null,
            displayWidth: Math.round(object.displayWidth * 100) / 100,
            displayHeight: Math.round(object.displayHeight * 100) / 100,
            originX: object.originX,
            originY: object.originY,
            body: object.body ? { width: Math.round(object.body.width * 100) / 100, height: Math.round(object.body.height * 100) / 100 } : null,
        })
    }
    scene.children.list.forEach(visit)
    return sprites
}

/** Page screenshot clipped to the canvas (element screenshots wait for a stable frame, which a slow software renderer never gives). */
async function canvasShot(path) {
    const box = await page.locator("canvas").first().boundingBox()
    await page.screenshot({ path, clip: box ?? undefined, timeout: 120000 })
}

async function monitorSnapshot() {
    return page.evaluate(() => {
        const snapshot = window.__gri24Game.scene.getScene("Game").performanceMonitor.capture()
        const value = (metric) => (metric && metric.status !== "unavailable" ? Math.round(metric.value * 100) / 100 : null)
        return {
            state: snapshot.gameState,
            speed: snapshot.gameSpeed,
            fps: value(snapshot.frame.fps),
            loopFps: value(snapshot.frame.loopFps),
            frameAvgMs: value(snapshot.frame.average),
            frameP95Ms: value(snapshot.frame.p95),
            frameP99Ms: value(snapshot.frame.p99),
            samples: snapshot.frame.samples,
            texturesRgbaMiB: snapshot.memory.textureRgbaBytes.status === "unavailable" ? null : Math.round((snapshot.memory.textureRgbaBytes.value / 1048576) * 100) / 100,
        }
    })
}

const evidence = { label: LABEL, url: URL, startedAt: new Date().toISOString(), speed: SPEED, viewport: "1280x900", deviceScaleFactor: 1 }

log("open", URL)
await page.goto(URL)
evidence.userAgent = await page.evaluate(() => navigator.userAgent)
evidence.renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl")
    const info = gl?.getExtension("WEBGL_debug_renderer_info")
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl ? "webgl (renderer hidden)" : "no webgl"
})
evidence.screenRefresh = await page.evaluate(
    () =>
        new Promise((resolve) => {
            let frames = 0
            const start = performance.now()
            const tick = () => (++frames, performance.now() - start < 2000 ? requestAnimationFrame(tick) : resolve(Math.round((frames / 2) * 10) / 10))
            requestAnimationFrame(tick)
        })
)

await page.getByRole("button", { name: "Nova Masmorra" }).click()
await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
await page.waitForFunction(() => window.__gri24Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
await sleep(2000)

evidence.inventory = await page.evaluate(inventoryInPage, FIRE_KEY.source)
log("inventory", JSON.stringify(evidence.inventory.sequences), "legacy keys", evidence.inventory.legacyKeys)

// Fireball casters on the board so combat exercises launch and impact.
await page.evaluate(async (speed) => {
    const scene = window.__gri24Game.scene.getScene("Game")
    const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
    for (const name of ["megumin", "banguela", "megumin"]) {
        const character = CharacterRegistry.create(name, scene, `gri24-${name}-${Math.random().toString(36).slice(2)}`)
        scene.playerTeam.add(character)
    }
    scene.playerTeam.reset()
    scene.setManualGameSpeed(speed)
    scene.performanceMonitor.setEnabled(true)
}, SPEED)

await sleep(6000)
evidence.idleSprites = await page.evaluate(liveFireSprites, FIRE_KEY.source)
evidence.idleMonitor = await monitorSnapshot()
await canvasShot(join(OUT, `torches-idle-${LABEL}.png`))
log("idle", JSON.stringify(evidence.idleMonitor))

await page.evaluate(() => window.__gri24Game.scene.getScene("Game").performanceMonitor.resetFrameWindow())
await page.keyboard.press("Space")
await page.waitForFunction(() => window.__gri24Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })

// Controlled shot, identical before and after: the game loop is put to sleep, every creature
// is frozen, the target is moved to a fixed point and the other enemies off the line, and one
// real Fireball is fired from a fixed start. Arcade physics is advanced one fixed step at a
// time (World.singleStep), so the result does not depend on the frame rate. Records the path,
// the body centre relative to the sprite on every step, the creature actually hit, and the
// FireHit spawned by that impact.
evidence.controlledShot = await page.evaluate(async (shot) => {
    const game = window.__gri24Game
    const scene = game.scene.getScene("Game")
    const { Fireball } = await import("/src/game/objects/Projectile/Fireball.ts")
    if (scene.state !== "fighting") return { error: `state ${scene.state}` }
    const shooter = scene.playerTeam.getChildren().find((creature) => creature.active)
    const enemies = shooter?.getEnemyTeam().getChildren().filter((creature) => creature.active) ?? []
    const target = enemies[0]
    if (!shooter || !target) return { error: "no shooter or target" }

    game.loop.sleep()
    const place = (creature, x, y) => {
        creature.setPosition(x, y)
        creature.body?.reset(x, y)
        creature.body?.setVelocity(0, 0)
    }
    for (const creature of [...scene.playerTeam.getChildren(), ...enemies]) creature.body?.setVelocity(0, 0)
    place(target, shot.target.x, shot.target.y)
    enemies.slice(1).forEach((enemy, index) => place(enemy, shot.parking.x - index * 40, shot.parking.y))

    const fireball = new Fireball(scene, shot.start.x, shot.start.y, shooter)
    let hit = null
    let step = 0
    const originalOnHit = fireball.onHit.bind(fireball)
    fireball.onHit = (creature) => {
        hit = { targetIsExpected: creature === target, step, x: Math.round(fireball.x * 100) / 100, y: Math.round(fireball.y * 100) / 100 }
        originalOnHit(creature)
    }
    fireball.fire(target, shot.start.x, shot.start.y)

    const path = []
    let maxBodyOffset = 0
    let maxBodyOffsetX = 0
    let maxBodyOffsetY = 0
    const round = (value) => Math.round(value * 100) / 100
    for (step = 1; step <= shot.maxSteps && !hit && fireball.active; step++) {
        scene.physics.world.singleStep()
        if (!fireball.body || hit) break
        const offset = Math.hypot(fireball.body.center.x - fireball.x, fireball.body.center.y - fireball.y)
        maxBodyOffset = Math.max(maxBodyOffset, offset)
        maxBodyOffsetX = Math.max(maxBodyOffsetX, Math.abs(fireball.body.center.x - fireball.x))
        maxBodyOffsetY = Math.max(maxBodyOffsetY, Math.abs(fireball.body.center.y - fireball.y))
        if (step % 5 === 1) path.push({ step, x: round(fireball.x), y: round(fireball.y), bodyOffset: round(offset) })
    }

    const fireHits = []
    const visit = (object) => {
        if (object?.list) object.list.forEach(visit)
        if (object?.texture && /firehit|fx-firehit/.test(object.texture.key) && object.active) fireHits.push(object)
    }
    scene.children.list.forEach(visit)
    const impactFx = fireHits.map((fx) => ({ x: round(fx.x), y: round(fx.y), distanceToTarget: round(Math.hypot(fx.x - target.x, fx.y - target.y)) }))
    const result = {
        start: shot.start,
        target: { x: round(target.x), y: round(target.y), bodyWidth: round(target.body.width), bodyHeight: round(target.body.height) },
        hit,
        steps: hit?.step ?? null,
        maxBodyOffsetPx: round(maxBodyOffset),
        // Arcade Body.center uses integer half sizes (Math.floor), so a fractional hitbox sits
        // up to <1 px off the sprite centre on each axis by construction
        maxBodyOffsetXPx: round(maxBodyOffsetX),
        maxBodyOffsetYPx: round(maxBodyOffsetY),
        path,
        impactFx,
    }
    game.loop.wake()

    // one more Fireball, unchecked, only so the combat screenshots show a projectile in flight
    if (shooter.active && target.active) new Fireball(scene, shot.start.x, shot.start.y, shooter).fire(target, shot.start.x, shot.start.y)
    return result
}, { start: { x: 300, y: 560 }, target: { x: 300, y: 260 }, parking: { x: 640, y: 640 }, maxSteps: 600 })
log("controlled shot", JSON.stringify({ ...evidence.controlledShot, path: undefined }))

const seen = new Map()
const combatShots = []
const start = Date.now()
while (Date.now() - start < 15000) {
    await sleep(300)
    const sprites = await page.evaluate(liveFireSprites, FIRE_KEY.source)
    for (const sprite of sprites) {
        const signature = JSON.stringify(sprite)
        if (!seen.has(signature)) seen.set(signature, sprite)
    }
    const hasFireball = sprites.some((sprite) => sprite.kind === "fireball")
    const hasHit = sprites.some((sprite) => sprite.kind === "fireHit")
    if ((hasFireball || hasHit) && combatShots.length < 3) {
        const path = join(OUT, `combat-${LABEL}-${combatShots.length + 1}.png`)
        await canvasShot(path)
        combatShots.push({ path: path.split("/").pop(), fireball: hasFireball, fireHit: hasHit })
    }
}
evidence.combatMonitor = await monitorSnapshot()
evidence.combatSprites = [...seen.values()]
evidence.combatShots = combatShots
evidence.kindsSeenInCombat = [...new Set(evidence.combatSprites.map((sprite) => sprite.kind))]
log("combat", JSON.stringify(evidence.combatMonitor), "kinds", evidence.kindsSeenInCombat.join(","))

const shot = evidence.controlledShot ?? {}
evidence.controlledShotOk =
    !shot.error &&
    shot.hit?.targetIsExpected === true &&
    shot.maxBodyOffsetXPx < 1 &&
    shot.maxBodyOffsetYPx < 1 &&
    shot.impactFx?.some((fx) => fx.distanceToTarget <= 1) === true

// Optional: the same controlled shot recorded on the code before the change must match.
if (process.env.GF_COMPARE_WITH) {
    const before = JSON.parse(readFileSync(process.env.GF_COMPARE_WITH, "utf8")).controlledShot
    evidence.controlledShotMatchesBefore =
        !!before && JSON.stringify(before.path) === JSON.stringify(shot.path) && before.steps === shot.steps && JSON.stringify(before.hit) === JSON.stringify(shot.hit)
}

evidence.problems = problems
evidence.otherConsoleErrors = [...new Set(otherConsoleErrors)]
evidence.ok =
    problems.length === 0 &&
    evidence.controlledShotOk &&
    evidence.controlledShotMatchesBefore !== false &&
    (LABEL === "before" || (evidence.inventory.legacyKeys === 0 && evidence.inventory.atlasKeys.length === 3)) &&
    evidence.kindsSeenInCombat.includes("fireball") &&
    evidence.kindsSeenInCombat.includes("fireHit") &&
    evidence.idleSprites.some((sprite) => sprite.kind === "torch")
writeFileSync(join(OUT, `game-${LABEL}.json`), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
