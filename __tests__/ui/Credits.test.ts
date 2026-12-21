import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { CREDITS_AI_NOTICE, CREDITS_AUTHOR, GAME_LICENSE, THIRD_PARTY_CREDITS, citedLicenses } from "../../src/ui/MainMenu/Credits/creditsContent"
import { LICENSE_TEXTS } from "../../src/ui/MainMenu/Credits/licenseTexts"

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { dependencies: Record<string, string>; license: string }

/** Declared but never imported, so it is not in the bundle (see docs/steam/ip-audit.md). */
const NOT_SHIPPED = ["@fontsource/roboto"]

/** package.json of an installed package: a direct dependency or one hoisted in pnpm's virtual store. */
const installed = (name: string) => {
    const path = [join("node_modules", name, "package.json"), join("node_modules/.pnpm/node_modules", name, "package.json")].find(existsSync)
    if (!path) throw new Error(`${name} is not installed`)
    return JSON.parse(readFileSync(path, "utf8")) as { license?: string }
}

const credited = THIRD_PARTY_CREDITS.flatMap((credit) => credit.packages.map((name) => ({ name, license: credit.license })))

describe("créditos", () => {
    it("toda dependência do jogo aparece nos créditos, exceto a que não é distribuída", () => {
        const names = credited.map((c) => c.name)
        for (const dependency of Object.keys(pkg.dependencies)) {
            if (NOT_SHIPPED.includes(dependency)) expect(names).not.toContain(dependency)
            else expect(names, dependency).toContain(dependency)
        }
        expect(new Set(names).size).toBe(names.length)
    })

    it("a licença declarada de cada pacote é a do pacote instalado", () => {
        for (const { name, license } of credited) expect(installed(name).license, name).toBe(license)
    })

    it("toda licença citada tem o texto completo", () => {
        const cited = citedLicenses()
        expect(cited.length).toBeGreaterThan(0)
        for (const id of cited) expect(LICENSE_TEXTS[id].length, id).toBeGreaterThan(400)
        expect(LICENSE_TEXTS.MIT).toContain("Permission is hereby granted")
        expect(LICENSE_TEXTS["OFL-1.1"]).toContain("SIL OPEN FONT LICENSE")
    })

    it("traz a autoria, o aviso de IA e a licença do jogo", () => {
        expect(CREDITS_AUTHOR).toBe("Fernando Burgos - nandoburgos.dev")
        expect(CREDITS_AI_NOTICE).toMatch(/inteligência artificial/)
        expect(GAME_LICENSE.name).toContain(pkg.license)
        expect(readFileSync("LICENSE", "utf8")).toContain("GNU AFFERO GENERAL PUBLIC LICENSE")
    })
})
