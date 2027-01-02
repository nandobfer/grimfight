import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

type CharacterContract = {
    file: string
    className: string
    registryClassName?: string
    registryName: string
    docHeading?: string
    /** Intermediate class between `Character` and this one (it must itself extend `Character`). */
    baseClass?: string
}

/** Intermediate `Character` subclasses shared by several playable classes (src/game/creature/character). */
const intermediateClasses: Record<string, string> = {
    CleaveCharacter: "CleaveCharacter.ts",
    AlternatingAttackCharacter: "AlternatingAttackCharacter.ts",
}
const characterDir = join(process.cwd(), "src/game/creature/character")

const classesDir = join(process.cwd(), "src/game/creature/classes")
const characterRegistryPath = join(process.cwd(), "src/game/creature/CharacterRegistry.ts")
const gameCreaturesContextPath = join(process.cwd(), "aicontext/game-creatures.md")

const helperFiles = new Set([
    "AbelFormulas.ts",
    "BolorSpores.ts",
    "AntonioAnts.ts",
    "BanguelaOrbs.ts",
    "CloverDarkCleave.ts",
    "DranhoChannel.ts",
    "DranhoChannelFx.ts",
    "EdnoAegis.ts",
    "FandralFlameSlash.ts",
    "FrankAttack.ts",
    "HelynaForms.ts",
    "UrielRules.ts",
    "KiridoCombat.ts",
    "IagoDice.ts",
    "LaherceVolley.ts",
    "LastRites.ts",
    "LucioPoisonBubble.ts",
    "MaricuriAlchemy.ts",
    "NalaSerpents.ts",
    "NeryssaAbility.ts",
    "RagnarosLavaRetaliation.ts",
    "RobiltonNeutronStar.ts",
    "RodolfoDestiny.ts",
    "RokmoraConstellations.ts",
    "SauloPoisonGas.ts",
    "SilviaChains.ts",
    "SoritaDice.ts",
    "VaniaCrossbow.ts",
    "YueFireRay.ts",
])

const characterContracts: CharacterContract[] = [
    { file: "Abel.ts", className: "Abel", registryName: "abel" },
    { file: "Bolor.ts", className: "Bolor", registryName: "bolor" },
    { file: "Antonio.ts", className: "Antonio", registryName: "antonio" },
    { file: "Archer.ts", className: "Archer", registryName: "laherce" },
    { file: "Arthas.ts", className: "Arthas", registryName: "arthas", baseClass: "AlternatingAttackCharacter" },
    { file: "Banguela.ts", className: "Banguela", registryName: "banguela", baseClass: "AlternatingAttackCharacter" },
    { file: "Barbarian.ts", className: "Barbarian", registryName: "grok" },
    { file: "Cassio.ts", className: "Cassio", registryName: "cassio", docHeading: "Cássio · Últimos Ritos" },
    { file: "Chichi.ts", className: "Chichi", registryName: "chichi" },
    { file: "Clover.ts", className: "Clover", registryName: "clover" },
    { file: "Dracula.ts", className: "Dracula", registryName: "dracula" },
    { file: "Dranho.ts", className: "Dranho", registryName: "dranho" },
    { file: "Edno.ts", className: "Edno", registryName: "edno" },
    { file: "Helyna.ts", className: "Helyna", registryName: "helyna", baseClass: "CleaveCharacter" },
    { file: "Uriel.ts", className: "Uriel", registryName: "uriel", baseClass: "CleaveCharacter" },
    { file: "Iago.ts", className: "Iago", registryName: "iago" },
    { file: "Fandral.ts", className: "Fandral", registryName: "fandral" },
    { file: "Frank.ts", className: "Frank", registryName: "frank" },
    { file: "Freud.ts", className: "Freud", registryName: "freud", baseClass: "AlternatingAttackCharacter" },
    { file: "Kirido.ts", className: "Kirido", registryName: "kirido" },
    { file: "Filomena.ts", className: "Filomena", registryName: "filomena" },
    { file: "Godric.ts", className: "Godric", registryName: "godric" },
    { file: "Jacrost.ts", className: "Jacrost", registryName: "jacrost" },
    { file: "Lalatina.ts", className: "Lalatina", registryName: "lalatina", baseClass: "AlternatingAttackCharacter" },
    { file: "Lizwan.ts", className: "Lizwan", registryName: "lizwan" },
    { file: "Lucio.ts", className: "Lucio", registryName: "lucio" },
    { file: "Mage.ts", className: "Mage", registryName: "megumin", baseClass: "AlternatingAttackCharacter" },
    { file: "Maricuri.ts", className: "Maricuri", registryName: "maricuri" },
    { file: "Melisandre.ts", className: "Melisandre", registryName: "melisandre" },
    { file: "Maximus.ts", className: "Knight", registryName: "maximus", docHeading: "Knight" },
    { file: "Luna.ts", className: "Luna", registryName: "luna", baseClass: "AlternatingAttackCharacter" },
    { file: "Melo.ts", className: "Melo", registryName: "melo", baseClass: "AlternatingAttackCharacter" },
    { file: "Mordred.ts", className: "Rogue", registryName: "mordred", docHeading: "Rogue" },
    { file: "Nala.ts", className: "Nala", registryName: "nala" },
    { file: "Necromancer.ts", className: "Necromancer", registryName: "zairon" },
    { file: "Neryssa.ts", className: "Neryssa", registryName: "neryssa", baseClass: "AlternatingAttackCharacter" },
    { file: "Reno.ts", className: "Reno", registryName: "reno" },
    { file: "Remulo.ts", className: "Remulo", registryName: "remulo" },
    { file: "Rokmora.ts", className: "Rokmora", registryName: "rokmora" },
    { file: "Ragnaros.ts", className: "Ragnaros", registryName: "ragnaros" },
    { file: "Rukia.ts", className: "Rukia", registryName: "rukia" },
    { file: "Robilton.ts", className: "Robilton", registryName: "robilton" },
    { file: "Rodolfo.ts", className: "Rodolfo", registryName: "rodolfo" },
    { file: "Saulo.ts", className: "Saulo", registryName: "saulo" },
    { file: "Silvia.ts", className: "Silvia", registryName: "silvia" },
    { file: "Silvano.ts", className: "Silvano", registryName: "silvano" },
    { file: "Serginho.ts", className: "Serginho", registryName: "serginho" },
    { file: "Sorita.ts", className: "Sorita", registryName: "sorita" },
    { file: "Sorcerer.ts", className: "Sorcerer", registryName: "jadis" },
    { file: "Statikk.ts", className: "Statikk", registryName: "statikk", baseClass: "AlternatingAttackCharacter" },
    { file: "Vania.ts", className: "Vania", registryName: "vania" },
    { file: "Ymir.ts", className: "Ymir", registryName: "ymir" },
    { file: "Yue.ts", className: "Yue", registryName: "yue" },
]

function readClassSource(file: string) {
    return readFileSync(join(classesDir, file), "utf8")
}

describe("playable character class contracts", () => {
    it("tracks every concrete playable character class file", () => {
        const concreteClassFiles = readdirSync(classesDir)
            .filter((file) => file.endsWith(".ts") && !helperFiles.has(file))
            .sort()

        expect(characterContracts.map((contract) => contract.file).sort()).toEqual(concreteClassFiles)
    })

    it.each(characterContracts)("$className extends Character, names its ability, and calls Character with its registry key", (contract) => {
        const source = readClassSource(contract.file)

        const base = contract.baseClass ?? "Character"
        expect(source).toMatch(new RegExp(`export class ${contract.className} extends ${base}\\b`))
        if (contract.baseClass) {
            const baseSource = readFileSync(join(characterDir, intermediateClasses[contract.baseClass]), "utf8")
            expect(baseSource).toMatch(new RegExp(`export abstract class ${contract.baseClass} extends Character\\b`))
        }
        expect(source).toMatch(/abilityName\??\s*(?::[^=]+)?=/)
        expect(source).toMatch(new RegExp(`super\\(scene,\\s*(["'])${contract.registryName}\\1,\\s*id\\s*[,)]`))
    })

    it.each(characterContracts)("$className is registered in CharacterRegistry", (contract) => {
        const registrySource = readFileSync(characterRegistryPath, "utf8")
        const registryClassName = contract.registryClassName ?? contract.className

        expect(registrySource).toMatch(new RegExp(`CharacterRegistry\\.register\\("${contract.registryName}",\\s*${registryClassName}(?:,|\\))`))
    })
})

describe("playable character aicontext", () => {
    it.each(characterContracts)("documents $className without relying on balance numbers", (contract) => {
        const context = readFileSync(gameCreaturesContextPath, "utf8")
        const heading = contract.docHeading ?? contract.className

        expect(context).toContain(`### ${heading}`)
    })

    it("keeps game creature context free of numeric balance contracts", () => {
        const context = readFileSync(gameCreaturesContextPath, "utf8")

        expect(context).not.toMatch(/[0-9]/)
        expect(context).not.toContain("%")
    })
})

describe("playable character pure behavior", () => {
    it("keeps non-Phaser helper behavior colocated with the owning character classes", () => {
        const renoSource = readClassSource("Reno.ts")
        const necromancerSource = readClassSource("Necromancer.ts")
        const druidSource = readClassSource("Helyna.ts")
        const frankSource = readClassSource("Frank.ts")

        expect(renoSource).toContain("scaleAdFromAs()")
        expect(renoSource).toContain("getAsMultiplier()")
        expect(necromancerSource).toContain("createLinearMapping")
        expect(druidSource).toContain("getAnimationTextureName")
        expect(frankSource).toContain("drainLife(target")
    })

    it.each(["Frank.ts", "Freud.ts", "Reno.ts"])("keeps passive no-mana character %s mana locked after stat refresh", (file) => {
        const source = readClassSource(file)

        expect(source).toMatch(/override refreshStats\(\): void \{[\s\S]*super\.refreshStats\(\)[\s\S]*this\.manaLocked = true[\s\S]*\}/)
    })

    it("keeps Lizwan's passive damage chart name separate from his catalytic cast source", () => {
        const source = readClassSource("Lizwan.ts")

        expect(source).toContain('abilityName: "Deadly Poison"')
        expect(source).toContain('private readonly catalyticPoisonSource = "Veneno Catalisador"')
        expect(source).toMatch(/this\.target\.takeDamage\(damage, this, "poison", false, true, this\.catalyticPoisonSource\)/)
    })

    it("credits Antonio's antling poison to his ability source", () => {
        const source = readClassSource("Antonio.ts")

        expect(source).toContain('abilityName: "Enxame Devorador"')
        expect(source).toMatch(/takeDamage\(value, this\.owner, "poison", crit, true, this\.owner\.abilityName\)/)
    })

    it("gives Lalatina starting mana through gainMana after refresh", () => {
        const source = readClassSource("Lalatina.ts")

        expect(source).toContain("this.gainMana(this.maxMana * 0.65)")
        expect(source).not.toContain("this.mana *= this.maxMana * 0.65")
    })

    it("gives Melisandre starting mana through gainMana after refresh", () => {
        const source = readClassSource("Melisandre.ts")

        expect(source).toContain("this.gainMana(this.maxMana * 0.5)")
        expect(source).not.toContain("this.mana *= this.maxMana * 0.5")
    })

    it("keeps Yue cast-triggered traits aligned with the randomly picked fire ray target", () => {
        const source = readClassSource("Yue.ts")

        expect(source).toMatch(/const target = this\.pickFireRayTarget\(\)[\s\S]*this\.target = target[\s\S]*this\.drawFireRay\(target/)
    })

    it("passes Silver Bolt's actual victim through Vania's on-hit flow", () => {
        const source = readClassSource("Vania.ts")

        expect(source).toMatch(/arrow\.onHit = \(target\) => \{[\s\S]*target\.takeDamage\([\s\S]*this\.onHit\(target\)[\s\S]*arrow\.destroy\(\)/)
    })

    it("keeps Fandral pounce casts from reentering or refund-looping without a valid target", () => {
        const source = readClassSource("Fandral.ts")

        expect(source).toContain("override castAbility(multiplier = 1): boolean")
        expect(source).toContain("if (this.casting) return false")
        expect(source).toMatch(/const target = this\.getValidFlameSlashTarget\(\)[\s\S]*if \(!target\) \{[\s\S]*this\.target = undefined[\s\S]*return false[\s\S]*\}/)
        expect(source).toContain("private failFlameSlashCast()")
        expect(source).not.toContain("this.gainMana(this.maxMana)")
    })
})
