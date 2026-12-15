import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { CREATURE_PROFILE_KEYS } from "../../src/game/creature/CreatureProfile"

const root = process.cwd()
const creatureDir = join(root, "src/game/creature")

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) return sourceFiles(path)
        return entry.name.endsWith(".ts") ? [path] : []
    })
}

const creatureSubclassFiles = [join(creatureDir, "classes"), join(creatureDir, "monsters")]
    .flatMap(sourceFiles)
    .concat([join(creatureDir, "character/Character.ts"), join(creatureDir, "Creature.ts")])
    .filter((file) => /export class \w+ extends \w+/.test(readFileSync(file, "utf8")))

/** Class-body lines of the exported creature class (not helper classes or interfaces in the file). */
function creatureClassBody(source: string): string[] {
    const lines = source.split("\n")
    const start = lines.findIndex((line) => /^export class \w+ extends \w+/.test(line))
    const end = lines.findIndex((line, index) => index > start && /^}/.test(line))
    return lines.slice(start + 1, end)
}

describe("creature data contracts", () => {
    it("declares base attributes and ability names only in the static profile", () => {
        const field = new RegExp(`^\\s+(?:override )?(?:public |private |protected )?(?:readonly )?(${CREATURE_PROFILE_KEYS.join("|")})\\b(?:\\s*:[^=,]+)?\\s*=(?!=)`)
        const offenders = creatureSubclassFiles.flatMap((file) =>
            creatureClassBody(readFileSync(file, "utf8"))
                .filter((line) => field.test(line))
                .map((line) => `${relative(root, file)}: ${line.trim()}`)
        )

        expect(offenders).toEqual([])
        expect(creatureSubclassFiles.length).toBeGreaterThan(40)
    })

    it("registers creature animations only through the shared library", () => {
        const offenders = sourceFiles(creatureDir)
            .filter((file) => !file.endsWith("CreatureAnimationLibrary.ts"))
            .filter((file) => /anims\.create\(/.test(readFileSync(file, "utf8")))
            .map((file) => relative(root, file))

        expect(offenders).toEqual([])
    })

    it("never mutates a shared creature animation: per-play speed goes through the play config", () => {
        const mutation = /\b(?:anim|animation|currentAnim)\??\.(?:frameRate|repeat|duration|msPerFrame|yoyo)\s*=(?!=)/
        const offenders = sourceFiles(creatureDir)
            .filter((file) => mutation.test(readFileSync(file, "utf8")))
            .map((file) => relative(root, file))

        expect(offenders).toEqual([])
    })

    it("store and bench merges read definitions instead of building characters", () => {
        const store = readFileSync(join(creatureDir, "character/CharacterStore.ts"), "utf8")
        const shuffle = store.slice(store.indexOf("shuffle(free = true)"), store.indexOf("save() {"))
        const bench = readFileSync(join(creatureDir, "character/Bench.ts"), "utf8")

        expect(shuffle).toContain("CharacterRegistry.randomDefinition()")
        expect(shuffle).not.toContain("CharacterRegistry.random(")
        expect(shuffle).not.toContain(".destroy(")
        expect(bench).not.toContain("CharacterRegistry.create(")
    })
})
