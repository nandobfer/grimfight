import { afterEach, describe, expect, it } from "vitest"
import { spawnSync } from "node:child_process"
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { airborneProblems, GROUND_TOLERANCE, groundProblems, locomotionProblems, lowestOpaqueRow, OPAQUE_ALPHA, shadowSpan, type FlyingLocomotion } from "../../scripts/creature-rig/airborne"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"

// GRI-59: the ground rule of every exported frame. A walking creature stands on its feet line; a
// flying one keeps its shadow on the feet pivot and its body at least `minClearance` above that line.

const SIZE = 64
const FEET = { x: 32, y: 56 }
const FLYING: FlyingLocomotion = { kind: "flying", minClearance: 5 }

function frame(): Uint8Array {
    return new Uint8Array(SIZE * SIZE * 4)
}

function paint(pixels: Uint8Array, x0: number, x1: number, y0: number, y1: number, alpha: number) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) pixels[(y * SIZE + x) * 4 + 3] = alpha
}

/** A body ending on `bottom` and a translucent shadow centered on `shadowX` on the feet row. */
function flyer(bottom: number, shadowX = FEET.x): Uint8Array {
    const pixels = frame()
    paint(pixels, shadowX - 8, shadowX + 7, FEET.y - 2, FEET.y + 2, Math.round(255 * 0.32))
    // The body is drawn over its shadow.
    paint(pixels, 26, 38, 20, bottom, 255)
    return pixels
}

describe("ground rule of a frame", () => {
    it("measures the body by its opaque pixels: the translucent shadow is not body", () => {
        const pixels = flyer(40)
        expect(lowestOpaqueRow(pixels, SIZE)).toBe(40)
        expect(shadowSpan(pixels, SIZE, FEET.y)).toEqual({ left: FEET.x - 8, right: FEET.x + 7 })
        expect(lowestOpaqueRow(frame(), SIZE)).toBeUndefined()
        expect(OPAQUE_ALPHA).toBeGreaterThan(Math.round(255 * 0.32))
    })

    it("accepts a flying frame whose body stays the clearance above the feet line", () => {
        expect(airborneProblems("fly_left_0", flyer(FEET.y - FLYING.minClearance), SIZE, FEET, FLYING)).toEqual([])
    })

    it("rejects a body too low to fly, naming the frame and the missing pixels", () => {
        const problems = airborneProblems("idle_down_1", flyer(FEET.y - FLYING.minClearance + 3), SIZE, FEET, FLYING)
        expect(problems).toHaveLength(1)
        expect(problems[0]).toMatch(/^idle_down_1: .*3px too low to fly/)
    })

    it("rejects a shadow that left the feet pivot or is missing", () => {
        expect(airborneProblems("idle_up_0", flyer(40, FEET.x + 4), SIZE, FEET, FLYING).join()).toMatch(/shadow is centered on x 36/)
        const noShadow = frame()
        paint(noShadow, 26, 38, 20, 40, 255)
        expect(airborneProblems("idle_up_0", noShadow, SIZE, FEET, FLYING).join()).toMatch(/no shadow on the feet row 56/)
    })

    it("keeps the feet line rule for walking creatures, and only checks flight for flying ones", () => {
        const standing = frame()
        paint(standing, 26, 38, 20, FEET.y, 255)
        expect(groundProblems("idle_down_0", standing, SIZE, FEET)).toEqual([])
        expect(locomotionProblems("idle_down_0", standing, SIZE, FEET, undefined)).toEqual([])
        expect(locomotionProblems("idle_down_0", standing, SIZE, FEET, FLYING).join()).toMatch(/too low to fly/)

        const sunk = frame()
        paint(sunk, 26, 38, 20, FEET.y + GROUND_TOLERANCE + 2, 255)
        expect(groundProblems("idle_down_0", sunk, SIZE, FEET).join()).toMatch(/2px below the feet line/)
    })

    it("Banguela is the flying creature of the catalog; the others walk", () => {
        expect(CREATURE_RIGS.filter((entry) => entry.locomotion).map((entry) => entry.name)).toEqual(["banguela"])
    })
})

// The real exporter in an isolated root (copies of scripts/ and assets-src/, links to the rest), with
// Banguela asked to fly higher than his art does: it must fail before writing anything.
const INVENTORY_PATH = "docs/evidence/gri-36/inventory.json"
let root: string | undefined

afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true })
    root = undefined
})

describe("creature atlas exporter: flight", () => {
    it("refuses a flying creature whose body comes too close to the ground, and writes nothing", { timeout: 180000 }, () => {
        root = mkdtempSync(join(tmpdir(), "gri59-airborne-"))
        cpSync(join(process.cwd(), "scripts"), join(root, "scripts"), { recursive: true })
        cpSync(join(process.cwd(), "assets-src"), join(root, "assets-src"), { recursive: true })
        for (const source of ["src", "node_modules"]) symlinkSync(join(process.cwd(), source), join(root, source), "dir")
        mkdirSync(dirname(join(root, INVENTORY_PATH)), { recursive: true })
        copyFileSync(join(process.cwd(), INVENTORY_PATH), join(root, INVENTORY_PATH))

        const skin = join(root, "assets-src/creatures/banguela/banguela.skin.ts")
        const source = readFileSync(skin, "utf8")
        const raised = source.replace(/minClearance: \d+/, "minClearance: 30")
        expect(raised).not.toBe(source)
        writeFileSync(skin, raised)

        const publicDir = join(root, "public")
        const entry = CREATURE_RIGS.find((creature) => creature.name === "banguela")!
        mkdirSync(dirname(join(publicDir, entry.legacy.path)), { recursive: true })
        copyFileSync(join(process.cwd(), "public/assets", entry.legacy.path), join(publicDir, entry.legacy.path))

        const result = spawnSync(process.execPath, ["scripts/build-creature-atlases.ts", "--only", "banguela"], {
            cwd: root,
            env: { ...process.env, CREATURE_ATLAS_PUBLIC_DIR: publicDir },
            encoding: "utf8",
        })
        const output = `${result.stdout}\n${result.stderr}`
        expect(result.status, output).not.toBe(0)
        expect(output).toMatch(/banguela: frames off the ground rule/)
        expect(output).toMatch(/idle_down_0: the body reaches row \d+, \d+px too low to fly/)
        expect(existsSync(join(publicDir, entry.texturePath))).toBe(false)
        expect(existsSync(join(publicDir, entry.atlasPath))).toBe(false)
        expect(readdirSync(dirname(join(publicDir, entry.legacy.path)))).toEqual([entry.legacy.path.split("/").pop()])
    })
})
