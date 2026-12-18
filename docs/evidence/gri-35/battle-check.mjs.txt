// GRI-35 evidence through the normal app flow only (no /src imports), so it runs against the dev
// server of any checkout (before = main with dranho.svg, after = this branch with the rig atlas):
//
//   GF_URL=http://127.0.0.1:7155/ GF_LABEL=after GF_OUT=<dir> node battle-check.mjs
//
// 1. /preview/creature-dranho (after only): captures the side-by-side comparison at 1x, 2x and
//    4x, pauses, steps frame by frame up to the attack impact and checks that every compared
//    animation exists with all its frames in the loaded textures.
// 2. Game: spawns Dranho through the debug menu, records his texture, frame, sprite size, origin
//    and Arcade body before combat, then fights (Space) with Game.headlessStep and records the
//    animations he plays, the channel damage ticks, the cadence of walking/casting and the impact
//    frame of both attacks.
//
// Fails on page errors, failed requests, missing frames, no walking/casting animation or no
// channel damage. The Phaser.Game instance is captured without app code (see gri-24).
import { chromium } from "playwright"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7155/"
const LABEL = process.env.GF_LABEL ?? "after"
const OUT = process.env.GF_OUT ?? dirname(fileURLToPath(import.meta.url))
const PREVIEW = process.env.GF_PREVIEW !== "0"
mkdirSync(OUT, { recursive: true })

const log = (...args) => console.log(new Date().toISOString(), LABEL, ...args)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const browser = await chromium.launch({ executablePath: process.env.GF_CHROME || undefined, args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
const problems = []
const requests = []

async function openPage() {
    const page = await context.newPage()
    page.on("pageerror", (error) => problems.push(`pageerror: ${error}`))
    page.on("console", (message) => {
        const severe = message.type() === "error" || message.type() === "warning"
        if (severe && /Frame missing|already in use|Failed to process file|not found|__MISSING|texture|atlas|frame/i.test(message.text())) problems.push(`console ${message.type()}: ${message.text()}`)
    })
    page.on("response", (response) => {
        const url = response.url()
        if (response.status() >= 400) problems.push(`HTTP ${response.status()} ${url}`)
        if (/spritesheets\/characters\/dranho\.(png|json|svg)/.test(url)) requests.push({ page: page.url(), url: new globalThis.URL(url).pathname, status: response.status() })
    })
    await page.addInitScript(() => {
        const games = []
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true, enumerable: true })
                if (this.textures && this.anims && this.scene) games.push(this)
            },
        })
        Object.defineProperty(window, "__gri35Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
    })
    return page
}

const evidence = { label: LABEL, url: URL, checkedAt: new Date().toISOString() }

if (PREVIEW) {
    const page = await openPage()
    log("preview")
    await page.goto(new globalThis.URL("/preview/creature-dranho", URL).href)
    await page.waitForFunction(() => window.__gri35Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    await sleep(1500)

    const shots = []
    for (const zoom of ["1x (escala real)", "2x", "4x"]) {
        await page.getByRole("button", { name: zoom, exact: true }).click()
        await page.waitForFunction(() => window.__gri35Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 60000 })
        await sleep(1200)
        const file = `preview-compare-${zoom.split(" ")[0]}.png`
        await page.locator("canvas").first().screenshot({ path: join(OUT, file), timeout: 120000 })
        shots.push(file)
    }

    // Back to 2x, pause and step to the first attack impact of the atlas (frame by frame).
    await page.getByRole("button", { name: "2x", exact: true }).click()
    await page.waitForFunction(() => window.__gri35Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(800)
    await page.getByRole("button", { name: "Pausar" }).click()
    const stepped = []
    for (let step = 0; step < 12; step++) {
        const state = await page.evaluate(() => {
            const scene = window.__gri35Game.scene.getScenes(true)[0]
            const sprites = scene.children.list.filter((object) => object.type === "Sprite")
            const atlas = sprites.find((sprite) => sprite.anims.currentAnim?.key.endsWith("-attacking1-down") && sprite.texture.key.includes("atlas"))
            return { frame: atlas?.anims.currentFrame?.index, total: atlas?.anims.getTotalFrames(), paused: atlas?.anims.isPaused }
        })
        stepped.push(state)
        if (step === 4) await page.locator("canvas").first().screenshot({ path: join(OUT, "preview-compare-stepped.png"), timeout: 120000 })
        await page.getByRole("button", { name: "Próximo quadro" }).click()
        await sleep(150)
    }
    shots.push("preview-compare-stepped.png")

    // Pair navigation in real Phaser: realign, step back from the first frame, jump to the impact.
    const pairFrames = () =>
        page.evaluate(() => {
            const scene = window.__gri35Game.scene.getScenes(true)[0]
            const sprites = scene.children.list.filter((object) => object.type === "Sprite")
            const frameOf = (kind, action) => sprites.find((sprite) => sprite.texture.key.includes(kind) && sprite.anims.currentAnim?.key.endsWith(`-${action}-down`))?.anims.currentFrame?.index
            return Object.fromEntries(["attacking1", "attacking2", "walking"].map((action) => [action, { svg: frameOf("svg", action), atlas: frameOf("atlas", action) }]))
        })
    await page.getByRole("button", { name: "Alinhar no início" }).click()
    await sleep(150)
    const aligned = await pairFrames()
    await page.getByRole("button", { name: "Quadro anterior" }).click()
    await sleep(150)
    const backFromFirst = await pairFrames()
    await page.getByRole("button", { name: "Ir ao impacto" }).click()
    await sleep(150)
    const atImpact = await pairFrames()
    await page.locator("canvas").first().screenshot({ path: join(OUT, "preview-compare-impact.png"), timeout: 120000 })
    shots.push("preview-compare-impact.png")
    const navigation = { aligned, backFromFirst, atImpact }
    for (const action of ["attacking1", "attacking2", "walking"]) {
        if (aligned[action].svg !== 1 || aligned[action].atlas !== 1) problems.push(`preview: ${action} not realigned on frame 1 (${JSON.stringify(aligned[action])})`)
        if (backFromFirst[action].svg === 2 || backFromFirst[action].atlas === 2) problems.push(`preview: ${action} stepped forward when going back from frame 1`)
    }
    if (backFromFirst.attacking1.svg !== 8 || backFromFirst.attacking1.atlas !== 8) problems.push(`preview: attacking1 back from 1/8 did not wrap to 8/8 (${JSON.stringify(backFromFirst.attacking1)})`)
    if (atImpact.attacking1.svg !== 5 || atImpact.attacking1.atlas !== 5 || atImpact.attacking2.svg !== 4 || atImpact.attacking2.atlas !== 4) problems.push(`preview: impacts not shown together (${JSON.stringify(atImpact)})`)

    const animations = await page.evaluate(() => {
        const game = window.__gri35Game
        const scene = game.scene.getScenes(true)[0]
        const sprites = scene.children.list.filter((object) => object.type === "Sprite")
        return sprites.map((sprite) => {
            const animation = sprite.anims.currentAnim
            const texture = sprite.texture
            return {
                key: animation?.key,
                texture: texture.key,
                frames: animation?.frames.length ?? 0,
                allPresent: !!animation && animation.frames.every((frame) => texture.has(frame.textureFrame)),
                origin: { x: sprite.originX, y: sprite.originY },
            }
        })
    })
    const atlasAnimations = animations.filter((entry) => entry.texture.includes("atlas"))
    const svgAnimations = animations.filter((entry) => entry.texture.includes("svg"))
    if (atlasAnimations.length !== 20 || svgAnimations.length !== 20) problems.push(`preview: expected 20 + 20 compared animations, got ${svgAnimations.length} + ${atlasAnimations.length}`)
    for (const entry of animations) if (!entry.allPresent || !entry.frames) problems.push(`preview: ${entry.key} has missing frames`)
    const steppedFrames = stepped.map((state) => state.frame)
    if (new Set(steppedFrames).size < 2 || stepped.some((state) => !state.paused)) problems.push(`preview: frame stepping did not advance a paused animation (${JSON.stringify(stepped)})`)

    evidence.preview = { shots, stepped, navigation, animations: { svg: svgAnimations.length, atlas: atlasAnimations.length }, sample: animations.slice(0, 4) }
    await page.close()
}

// Game: Dranho in a real fight.
{
    const page = await openPage()
    log("game")
    await page.goto(URL)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
    await page.waitForFunction(() => window.__gri35Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(2000)

    await page.getByRole("button", { name: "Open debug menu" }).click()
    await page.getByLabel("character").fill("dranho")
    await page.getByRole("option", { name: "dranho", exact: true }).click()
    await page.locator("form").filter({ has: page.getByLabel("character") }).getByRole("button", { name: "spawn" }).click()
    await page.keyboard.press("Escape")
    await page.mouse.click(5, 995)
    await sleep(800)

    const before = await page.evaluate(() => {
        const game = window.__gri35Game
        const scene = game.scene.getScene("Game")
        const dranho = scene.playerTeam.getChildren().find((creature) => creature.name === "dranho")
        if (!dranho) return null
        const texture = game.textures.get(dranho.texture.key)
        const cadence = {}
        for (const action of ["idle", "walking", "attacking1", "attacking2", "casting"]) {
            const animation = game.anims.get(`dranho-${action}-down`)
            cadence[action] = animation ? { frames: animation.frames.length, frameRate: animation.frameRate, cycleMs: Math.round(animation.duration) } : null
        }
        const impacts = {}
        for (const action of ["attacking1", "attacking2"]) {
            const frames = game.anims.get(`dranho-${action}-down`)?.frames.length ?? 0
            const impact = dranho.getAttackAnimationImpactFrame(action)
            impacts[action] = { impactFrame: impact, frames, fraction: frames ? (impact - 1) / frames : null }
        }
        return {
            texture: dranho.texture.key,
            textureFrames: texture.frameTotal,
            sourceImage: texture.source[0] ? { w: texture.source[0].width, h: texture.source[0].height } : null,
            frame: dranho.frame.name,
            size: { w: dranho.width, h: dranho.height },
            origin: { x: dranho.originX, y: dranho.originY },
            body: { w: dranho.body.width, h: dranho.body.height, offsetX: dranho.body.offset.x, offsetY: dranho.body.offset.y },
            cadence,
            impacts,
        }
    })
    if (!before) problems.push("game: Dranho was not spawned on the board")
    log("before combat", JSON.stringify(before))

    // Controlled attack scenario: Dranho's passive never attacks, so both clips are played here
    // through the game's own attack path (Creature.startAttack -> onAnimationFrame -> landAttack),
    // at his real attack speed, with the game advanced step by step. The passive is untouched;
    // only the attack variant is chosen and landAttack is observed on this instance.
    const attacks = await page.evaluate(() => {
        const game = window.__gri35Game
        const scene = game.scene.getScene("Game")
        const dranho = scene.playerTeam.getChildren().find((creature) => creature.name === "dranho")
        const enemy = scene.enemyTeam.getChildren().find((creature) => creature.active)
        if (!dranho || !enemy) return { error: "no Dranho or enemy" }
        const original = { getAttackingAnimation: dranho.getAttackingAnimation, landAttack: dranho.landAttack, target: dranho.target }
        const delta = 1000 / 60
        const results = []
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const variant of ["attacking1", "attacking2"]) {
                let elapsed = 0
                let landed = null
                let lands = 0
                dranho.getAttackingAnimation = () => variant
                dranho.landAttack = function () {
                    lands += 1
                    landed ??= { ms: Math.round(elapsed), frame: this.anims.currentFrame?.index, frames: this.anims.getTotalFrames(), key: this.anims.currentAnim?.key }
                }
                dranho.target = enemy
                dranho.attacking = false
                dranho.startAttack()
                const started = dranho.attacking
                while (dranho.attacking && elapsed < 10000) {
                    time += delta
                    elapsed += delta
                    game.headlessStep(time, delta)
                }
                const attackSpeed = dranho.getAttackingSpeed()
                const configuredImpact = dranho.getAttackAnimationImpactFrame(variant)
                const expectedMs = 1000 / attackSpeed
                results.push({
                    variant,
                    started,
                    attackSpeed: Math.round(attackSpeed * 1000) / 1000,
                    configuredImpact,
                    landed,
                    lands,
                    durationMs: Math.round(elapsed),
                    expectedMs: Math.round(expectedMs),
                    landedFraction: landed ? Math.round((landed.ms / elapsed) * 1000) / 1000 : null,
                })
            }
        } finally {
            game.loop.wake()
            dranho.getAttackingAnimation = original.getAttackingAnimation
            dranho.landAttack = original.landAttack
            dranho.target = original.target
            dranho.attacking = false
            dranho.idle?.()
        }
        return results
    })
    log("attacks", JSON.stringify(attacks))
    const tick = 1000 / 60
    for (const attack of Array.isArray(attacks) ? attacks : []) {
        if (!attack.started || !attack.landed || attack.lands !== 1) problems.push(`attack ${attack.variant}: the impact callback did not fire exactly once (${JSON.stringify(attack)})`)
        else {
            if (attack.landed.frame !== attack.configuredImpact) problems.push(`attack ${attack.variant}: callback fired on frame ${attack.landed.frame}, configured ${attack.configuredImpact}`)
            if (!attack.landed.key?.startsWith(`dranho-${attack.variant}-`)) problems.push(`attack ${attack.variant}: callback fired during ${attack.landed.key}`)
            if (Math.abs(attack.durationMs - attack.expectedMs) > 2 * tick) problems.push(`attack ${attack.variant}: lasted ${attack.durationMs} ms, expected ${attack.expectedMs} ms`)
        }
    }
    if (!Array.isArray(attacks)) problems.push(`attacks: ${attacks.error}`)

    await page.keyboard.press("Space")
    await page.waitForFunction(() => window.__gri35Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })

    const combat = await page.evaluate(() => {
        const game = window.__gri35Game
        const scene = game.scene.getScene("Game")
        const dranho = scene.playerTeam.getChildren().find((creature) => creature.name === "dranho")
        const played = {}
        let channelTicks = 0
        const dealChannelDamage = dranho.dealChannelDamage
        dranho.dealChannelDamage = function (target) {
            channelTicks += 1
            return dealChannelDamage.call(this, target)
        }
        const bodies = new Set()
        // Dranho channels from far away (long range): start him at the bottom edge of the arena
        // so the fight also shows him walking into range.
        const corner = { x: scene.scale.width / 2, y: scene.scale.height - 60 }
        dranho.body.reset(corner.x, corner.y)
        dranho.markMovedOutsidePhysics?.()
        game.loop.sleep()
        let time = performance.now()
        let steps = 0
        const delta = 1000 / 60
        try {
            while (steps < 60 * 30 && scene.state === "fighting" && dranho.active) {
                time += delta
                steps += 1
                game.headlessStep(time, delta)
                const key = dranho.anims.currentAnim?.key
                if (key) played[key] = (played[key] ?? 0) + 1
                bodies.add(`${dranho.body.width}x${dranho.body.height}@${dranho.body.offset.x},${dranho.body.offset.y}`)
                if (channelTicks > 3 && Object.keys(played).some((name) => name.includes("walking"))) break
            }
        } finally {
            game.loop.wake()
        }
        const ended = { state: scene.state, dranhoActive: dranho.active, dranhoHealth: Math.round(dranho.health), enemiesAlive: scene.enemyTeam.getChildren().filter((enemy) => enemy.active).length }
        return { steps, gameSeconds: Math.round((steps * delta) / 100) / 10, played, channelTicks, bodies: [...bodies], frame: dranho.frame.name, ended }
    })
    await sleep(1000)
    await page.locator("canvas").first().screenshot({ path: join(OUT, `game-${LABEL}-combat.png`), timeout: 120000 })
    log("combat", JSON.stringify(combat))

    if (!Object.keys(combat.played).some((key) => key.startsWith("dranho-walking-"))) problems.push("game: Dranho never walked")
    if (!Object.keys(combat.played).some((key) => key.startsWith("dranho-casting-"))) problems.push("game: Dranho never channeled (casting)")
    if (combat.channelTicks === 0) problems.push("game: the channel dealt no damage")
    if (combat.bodies.length !== 1) problems.push(`game: the body changed during combat ${JSON.stringify(combat.bodies)}`)

    evidence.game = { before, attacks, combat }
    await page.close()
}

evidence.requests = requests
evidence.problems = problems
evidence.ok = problems.length === 0
writeFileSync(join(OUT, `battle-${LABEL}.json`), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
