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
//   texture keys already in use.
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

log("open", URL)
await page.goto(URL)
await page.getByRole("button", { name: "Nova Masmorra" }).click()
await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
await new Promise((resolve) => setTimeout(resolve, 5000))
await Promise.all(pending)
const box = await page.locator("canvas").first().boundingBox()
await page.screenshot({ path: join(OUT, `preview-${LABEL}.png`), clip: box ?? undefined, timeout: 120000 })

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

const evidence = { label: LABEL, url: URL, checkedAt: new Date().toISOString(), userAgent: await page.evaluate(() => navigator.userAgent), pages, problems, ok: problems.length === 0 }
writeFileSync(join(OUT, `preview-${LABEL}.json`), `${JSON.stringify(evidence, null, 2)}\n`)
log("pages", JSON.stringify(pages))
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
