import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { CREDITS_AI_NOTICE, CREDITS_AUTHOR, GAME_LICENSE, THIRD_PARTY_CREDITS, citedLicenses, licenseBlocks } from "../../src/ui/MainMenu/Credits/creditsContent"
import { CreditsBody } from "../../src/ui/MainMenu/Credits/CreditsDialog"
import { LICENSE_TEXTS } from "../../src/ui/MainMenu/Credits/licenseTexts"

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { dependencies: Record<string, string>; license: string }

/** Declared but never imported, so it is not in the bundle (see docs/steam/ip-audit.md). */
const NOT_SHIPPED = ["@fontsource/roboto"]

/** Folder of an installed package: a direct dependency or one hoisted in pnpm's virtual store. */
const folder = (name: string) => {
    const dir = [join("node_modules", name), join("node_modules/.pnpm/node_modules", name)].find((d) => existsSync(join(d, "package.json")))
    if (!dir) throw new Error(`${name} is not installed`)
    return dir
}
const installed = (name: string) => JSON.parse(readFileSync(join(folder(name), "package.json"), "utf8")) as { license?: string }
/** The license file the package publishes, if any. */
const licenseFile = (name: string) => {
    const file = readdirSync(folder(name)).find((f) => /^licen[cs]e/i.test(f))
    return file && readFileSync(join(folder(name), file), "utf8")
}
const words = (text: string) => text.replace(/\s+/g, " ").trim()
/** Same terms regardless of quote style (decimal.js-light publishes the MIT text with single quotes). */
const sameQuotes = (text: string) => text.replace(/'/g, '"')
/** Terms of a standard license text without its title and copyright lines. */
const terms = (text: string) => sameQuotes(words(text.split("\n").filter((l) => !/copyright|^(MIT|ISC|BSD 3-Clause) License$|all rights reserved/i.test(l)).join("\n")))
const text = (markup: string) => markup.replace(/<style[^>]*>.*?<\/style>|<[^>]+>/gs, " ").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")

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

    it("cada aviso reproduz o copyright e os termos publicados pelo pacote instalado", () => {
        for (const credit of THIRD_PARTY_CREDITS) {
            for (const name of credit.packages) {
                const published = licenseFile(name)
                if (!published) continue // victory-vendor publishes no license file; its package.json is checked above
                if (credit.text) expect(words(credit.text), name).toBe(words(published))
                else {
                    for (const line of credit.copyright.split(/;\s*|\. (?=Forked)/)) expect(words(published), `${name}: ${line}`).toContain(words(line.replace(/^Fonte Poppins\. /, "")))
                    const standard = credit.license === "MIT AND ISC" ? undefined : LICENSE_TEXTS[credit.license]
                    if (standard) expect(terms(published), `${name} publica termos diferentes de ${credit.license}`).toContain(terms(standard).slice(0, 400))
                }
            }
        }
    })

    it("a janela mostra autoria, aviso de IA, cada aviso de terceiros e o texto de cada licença", () => {
        const shown = words(text(renderToStaticMarkup(createElement(CreditsBody))))
        expect(shown).toContain(CREDITS_AUTHOR)
        expect(shown).toContain(CREDITS_AI_NOTICE)
        expect(shown).toContain(GAME_LICENSE.source)
        for (const credit of THIRD_PARTY_CREDITS) expect(shown).toContain(words(credit.copyright))
        for (const block of licenseBlocks()) expect(shown).toContain(words(block.text))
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
