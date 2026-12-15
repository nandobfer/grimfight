// GRI-24 load check through the normal game flow only (no /src imports), so it runs against
// the dev server and against a published preview / production build alike:
//
//   GF_URL=https://<preview>/ GF_MANIFEST=<checkout>/src/game/fx/FireTextures.ts node preview-check.mjs
//
// Opens the game, starts a new run and fails unless:
// - the three atlas pages and their JSON are served (HTTP 200) exactly once each;
// - every JSON lists exactly the frames the manifest animations play, and the PNG size
//   matches the JSON page size;
// - nothing is requested from the original frames (particles/fx1);
// - there are no page errors, failed requests or Phaser warnings about missing frames or
//   texture keys already in use;
// - in a real combat (two Megumin spawned through the debug menu, Space to fight, abilities
//   held back by keeping their mana empty), a Fireball is launched and a FireHit plays on its
//   impact: same step as that Fireball's onHit on an enemy creature, on the creature's position
//   (wall impacts never count), and every animation of the manifest
//   (fireball, fire-hit, fire-burning) exists in Phaser with exactly the expected frames, all
//   present in the loaded texture (no __MISSING frame).
//
// The Phaser.Game instance is captured without app code: production bundles do not expose a
// Phaser global, so a one-shot setter on Object.prototype catches the Game constructor when it
// assigns `removeCanvas` (a property only Phaser.Game sets). Combat is advanced with
// Game.headlessStep (logic without rendering), so it does not depend on the GPU frame rate.
import { chromium } from "playwright"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7155/"
const LABEL = process.env.GF_LABEL ?? "preview"
const OUT = process.env.GF_OUT ?? dirname(fileURLToPath(import.meta.url))
const MANIFEST = process.env.GF_MANIFEST ?? join(dirname(fileURLToPath(import.meta.url)), "../../../src/game/fx/FireTextures.ts")
mkdirSync(OUT, { recursive: true })

const { FIRE_SEQUENCE_LIST, fireFrameNames } = await import(pathToFileURL(MANIFEST).href)
const log = (...args) => console.log(new Date().toISOString(), LABEL, ...args)

const browser = await chromium.launch({ executablePath: process.env.GF_CHROME || undefined, args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage()

const problems = []
const fireResponses = []
const pending = []
page.on("pageerror", (error) => problems.push(`pageerror: ${error}`))
page.on("console", (message) => {
    const severe = message.type() === "error" || message.type() === "warning"
    if (severe && /Frame missing|already in use|Failed to process file|not found|__MISSING|texture|atlas|frame/i.test(message.text())) problems.push(`console ${message.type()}: ${message.text()}`)
})
page.on("response", (response) => {
    const url = response.url()
    if (response.status() >= 400) problems.push(`HTTP ${response.status()} ${url}`)
    if (url.includes("particles/fx1")) problems.push(`original frame requested: ${url}`)
    if (/particles\/fire\/[^/?]+\.(png|json)/.test(url)) {
        pending.push(
            response.body().then((body) => {
                const path = new globalThis.URL(url).pathname.replace(/^.*?assets\//, "")
                const entry = { path, status: response.status() }
                if (path.endsWith(".png")) entry.size = { w: body.readUInt32BE(16), h: body.readUInt32BE(20) }
                else entry.json = JSON.parse(body.toString("utf8"))
                fireResponses.push(entry)
            })
        )
    }
})

await page.addInitScript(() => {
    // React may mount the game twice in development (the first instance is destroyed): keep
    // every instance and expose the one whose canvas is still in the page.
    const games = []
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true, enumerable: true })
            if (this.textures && this.anims && this.scene) games.push(this)
        },
    })
    Object.defineProperty(window, "__gri24Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
})

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

log("open", URL)
await page.goto(URL)
await page.getByRole("button", { name: "Nova Masmorra" }).click()
await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
await page.waitForFunction(() => window.__gri24Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
await sleep(3000)
await Promise.all(pending)
const box = await page.locator("canvas").first().boundingBox()
await page.screenshot({ path: join(OUT, `preview-${LABEL}.png`), clip: box ?? undefined, timeout: 120000 })

// Fireball casters through the debug menu (normal UI path, works in production builds).
for (let copy = 0; copy < 2; copy++) {
    await page.getByRole("button", { name: "Open debug menu" }).click()
    await page.getByLabel("character").fill("megumin")
    await page.getByRole("option", { name: "megumin", exact: true }).click()
    await page.locator("form").filter({ has: page.getByLabel("character") }).getByRole("button", { name: "spawn" }).click()
    await page.keyboard.press("Escape")
    await page.mouse.click(5, 895)
    await sleep(500)
}

await page.keyboard.press("Space")
await page.waitForFunction(() => window.__gri24Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })

const sequencesInPage = FIRE_SEQUENCE_LIST.map((sequence) => ({ key: sequence.key, animationKey: sequence.animationKey, frames: fireFrameNames(sequence) }))
const combat = await page.evaluate((sequences) => {
    const game = window.__gri24Game
    const scene = game.scene.getScene("Game")
    const seen = Object.fromEntries(sequences.map((sequence) => [sequence.key, 0]))
    const fireballs = new WeakSet() // Fireball sprites whose onHit is already observed
    const knownHits = new WeakSet()
    const creatureHits = [] // onHit of a Fireball with a creature of the enemy team, this step
    const correlatedImpacts = []
    const uncorrelatedFireHits = []
    const collect = () => {
        const objects = []
        const visit = (object) => {
            if (object?.list) object.list.forEach(visit)
            if (object?.active && object.texture && object.texture.key in seen && object.anims?.isPlaying) objects.push(object)
        }
        scene.children.list.forEach(visit)
        return objects
    }
    // Every Fireball seen in flight gets its own onHit observed (instance wrapper around the
    // class method). Projectile.onHit only runs for an overlapped creature; wall impacts go
    // through onHitWall and are never counted. A FireHit counts only when it appears in the
    // same step as a Fireball onHit on an enemy creature, on that creature's position.
    const observeFireball = (fireball) => {
        if (fireballs.has(fireball)) return
        fireballs.add(fireball)
        const onHit = fireball.onHit
        fireball.onHit = function (target) {
            const isEnemyCreature = !!target && scene.enemyTeam.getChildren().includes(target)
            creatureHits.push({ step: steps, isEnemyCreature, x: target?.x, y: target?.y })
            return onHit.call(this, target)
        }
    }
    // Only basic attacks while sampling: Megumin's ability also deals fire damage (and spawns a
    // FireHit) without a projectile, so mana is kept empty.
    const drainMana = () => scene.playerTeam.getChildren().forEach((creature) => (creature.mana = 0))
    game.loop.sleep()
    let time = performance.now()
    let steps = 0
    const delta = 1000 / 60
    const maxSteps = 60 * 120
    try {
        while (steps < maxSteps && scene.state === "fighting" && correlatedImpacts.length === 0) {
            drainMana()
            time += delta
            steps += 1
            game.headlessStep(time, delta)

            const objects = collect()
            for (const object of objects) seen[object.texture.key] += 1
            const hitsThisStep = creatureHits.filter((hit) => hit.step === steps && hit.isEnemyCreature)
            for (const object of objects) {
                if (object.texture.key === "fx-fireball") observeFireball(object)
                if (object.texture.key !== "fx-firehit" || knownHits.has(object)) continue
                knownHits.add(object)
                const source = hitsThisStep.find((hit) => Math.hypot(hit.x - object.x, hit.y - object.y) <= 1)
                const entry = { step: steps, x: Math.round(object.x), y: Math.round(object.y) }
                if (source) correlatedImpacts.push({ ...entry, struckCreature: { x: Math.round(source.x), y: Math.round(source.y) } })
                else uncorrelatedFireHits.push(entry)
            }
        }
    } finally {
        game.loop.wake()
    }

    const animations = sequences.map((sequence) => {
        const animation = game.anims.get(sequence.animationKey)
        const texture = game.textures.exists(sequence.key) ? game.textures.get(sequence.key) : null
        const frames = animation?.frames ?? []
        return {
            animation: sequence.animationKey,
            exists: !!animation,
            frames: frames.length,
            expectedFrames: sequence.frames.length,
            allFromAtlas: frames.every((frame) => frame.textureKey === sequence.key),
            namesMatch: frames.length === sequence.frames.length && frames.every((frame, index) => frame.textureFrame === sequence.frames[index]),
            allPresentInTexture: !!texture && frames.every((frame) => texture.has(frame.textureFrame) && frame.frame?.name === frame.textureFrame),
        }
    })
    return { steps, gameSeconds: Math.round((steps * delta) / 100) / 10, state: scene.state, spritesSeen: seen, fireballImpacts: correlatedImpacts, fireballCreatureHits: creatureHits.length, uncorrelatedFireHits, animations }
}, sequencesInPage)
await sleep(1500)
await page.screenshot({ path: join(OUT, `preview-${LABEL}-combat.png`), clip: box ?? undefined, timeout: 120000 })

if (!combat.spritesSeen["fx-fireball"]) problems.push("no Fireball was launched in combat")
if (!combat.fireballImpacts.length) problems.push("no FireHit played on the impact of a Fireball in combat")
for (const animation of combat.animations) {
    if (!animation.exists || !animation.allFromAtlas || !animation.namesMatch || !animation.allPresentInTexture) {
        problems.push(`animation ${animation.animation}: ${JSON.stringify(animation)}`)
    }
}
log("combat", JSON.stringify(combat))

const pages = FIRE_SEQUENCE_LIST.map((sequence) => {
    const png = fireResponses.filter((entry) => entry.path === sequence.texturePath)
    const json = fireResponses.filter((entry) => entry.path === sequence.atlasPath)
    const atlas = json[0]?.json
    const expected = fireFrameNames(sequence)
    const frames = atlas ? Object.keys(atlas.frames) : []
    const result = {
        texture: sequence.key,
        png: sequence.texturePath,
        json: sequence.atlasPath,
        pngRequests: png.length,
        jsonRequests: json.length,
        page: png[0]?.size ? `${png[0].size.w}x${png[0].size.h}` : null,
        pageMatchesJson: !!atlas && !!png[0]?.size && atlas.meta.size.w === png[0].size.w && atlas.meta.size.h === png[0].size.h,
        expectedFrames: expected.length,
        frames: frames.length,
        framesMatch: frames.length === expected.length && expected.every((name) => frames.includes(name)),
    }
    if (result.pngRequests !== 1 || result.jsonRequests !== 1) problems.push(`${sequence.key}: expected one PNG and one JSON request, got ${result.pngRequests}/${result.jsonRequests}`)
    if (!result.pageMatchesJson) problems.push(`${sequence.key}: PNG size does not match the JSON page size`)
    if (!result.framesMatch) problems.push(`${sequence.key}: atlas frames differ from the manifest animation`)
    return result
})

const evidence = { label: LABEL, url: URL, checkedAt: new Date().toISOString(), userAgent: await page.evaluate(() => navigator.userAgent), pages, combat, problems, ok: problems.length === 0 }
writeFileSync(join(OUT, `preview-${LABEL}.json`), `${JSON.stringify(evidence, null, 2)}\n`)
log("pages", JSON.stringify(pages))
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
