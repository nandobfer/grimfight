import { Game } from "../scenes/Game"
import { RNG } from "../tools/RNG"
import { Character, CharacterDto } from "./character/Character"
import { CharacterDefinition, type CharacterClass } from "./character/CharacterDefinition"
import { hydrateOrDiscard } from "./character/CharacterHydration"
import { Archer } from "./classes/Archer"
import { Barbarian } from "./classes/Barbarian"
import { Knight } from "./classes/Maximus"
import { Lizwan } from "./classes/Lizwan"
import { Mage } from "./classes/Mage"
import { Rogue } from "./classes/Mordred"
import { Sorcerer } from "./classes/Sorcerer"
import { Statikk } from "./classes/Statikk"
import { Necromancer } from "./classes/Necromancer"
import { Helyna } from "./classes/Helyna"
import { Arthas } from "./classes/Arthas"
import { Vania } from "./classes/Vania"
import { Banguela } from "./classes/Banguela"
import { Frank } from "./classes/Frank"
import { Reno } from "./classes/Reno"
import { Dracula } from "./classes/Dracula"
import { Rukia } from "./classes/Rukia"
import { Ymir } from "./classes/Ymir"
import { Chichi } from "./classes/Chichi"
import { Lalatina } from "./classes/Lalatina"
import { Melo } from "./classes/Melo"
import { Freud } from "./classes/Freud"
import { Fandral } from "./classes/Fandral"
import { Rokmora } from "./classes/Rokmora"
import { Ragnaros } from "./classes/Ragnaros"
import { Yue } from "./classes/Yue"
import { Jacrost } from "./classes/Jacrost"
import { Melisandre } from "./classes/Melisandre"
import { Dranho } from "./classes/Dranho"
import { Robilton } from "./classes/Robilton"
import { Silvia } from "./classes/Silvia"
import { Clover } from "./classes/Clover"
import { Saulo } from "./classes/Saulo"
import { Lucio } from "./classes/Lucio"
import { Nala } from "./classes/Nala"
import { Antonio } from "./classes/Antonio"
import { Maricuri } from "./classes/Maricuri"
import { Rodolfo } from "./classes/Rodolfo"
import { Sorita } from "./classes/Sorita"
import { Iago } from "./classes/Iago"
import { Edno } from "./classes/Edno"
import type { CreatureVisualDefinition } from "./visual/CreatureVisualDefinition"
import { CreatureVisualRegistry } from "./visual/CreatureVisualRegistry"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "./visual/SpritesheetCreatureVisualDefinition"
import { migratedCreatureVisual, rigAtlasVisualOrDefault, rigAtlasVisualOrSvg, shapeshiftCharacterVisual } from "./visual/migratedCreatureVisual"
import { HELYNA_FORM_TEXTURES } from "./classes/HelynaForms"

// Create a character registry
export class CharacterRegistry {
    private static registry: Map<string, CharacterClass> = new Map()
    private static definitions: Map<string, CharacterDefinition> = new Map()

    static register(name: string, characterClass: CharacterClass, visual?: CreatureVisualDefinition) {
        this.registry.set(name, characterClass)
        this.definitions.set(name, new CharacterDefinition(name, characterClass))
        CreatureVisualRegistry.register(name, visual ?? SpritesheetCreatureVisualDefinition.character(name))
    }

    /** Whether a character name is registered (saved names of removed characters are not). */
    static has(name: string): boolean {
        return this.registry.has(name)
    }

    /** Lightweight data for a registered character: no combatant is built. */
    static definition(name: string): CharacterDefinition {
        const definition = this.definitions.get(name)
        if (!definition) {
            throw new Error(`Character class not found: ${name}`)
        }
        return definition
    }

    static randomDefinition(): CharacterDefinition {
        return this.definition(this.randomName())
    }

    static preloadVisuals(scene: Phaser.Scene): void {
        CreatureVisualRegistry.preload(this.getAllRegistered(), scene)
    }

    static create(name: string, scene: Game, id: string, boardX?: number, boardY?: number): Character {
        const CharacterClass = this.registry.get(name)
        if (!CharacterClass) {
            throw new Error(`Character class not found: ${name}`)
        }
        const character = new CharacterClass(scene, id, id, boardX, boardY)
        return character
    }

    static load(dto: CharacterDto, scene: Game) {
        // Same identity on the bench and on the board.
        const character = CharacterRegistry.create(dto.name, scene, dto.id, dto.boardX, dto.boardY)
        return hydrateOrDiscard(character, dto)
    }

    static getAllRegistered(): string[] {
        return Array.from(this.registry.keys())
    }

    static randomName() {
        return RNG.pick(this.getAllRegistered())
    }

    static random(scene: Game) {
        const name = this.randomName()
        const character = this.create(name, scene, RNG.uuid())
        return character
    }
}

// Rig atlas (GRI-47, GRI-48), replacing the LPC sheet: atlas or legacy visual per `RIG_ATLAS_MIGRATIONS` and the
// debug menu choice. Without its RIG_ATLAS_MIGRATIONS entry, each falls back to the default LPC character sheet.
CharacterRegistry.register("mordred", Rogue, rigAtlasVisualOrDefault("mordred"))
CharacterRegistry.register("maximus", Knight, rigAtlasVisualOrDefault("maximus"))
CharacterRegistry.register("laherce", Archer, rigAtlasVisualOrDefault("laherce"))
// Rig atlas (GRI-50): atlas or legacy LPC sheet per `RIG_ATLAS_MIGRATIONS` and the debug menu
// choice; without its entry, the default LPC sheet.
CharacterRegistry.register("megumin", Mage, rigAtlasVisualOrDefault("megumin"))
// Without her RIG_ATLAS_MIGRATIONS entry she falls back to the default LPC sheet.
CharacterRegistry.register("jadis", Sorcerer, rigAtlasVisualOrDefault("jadis"))
CharacterRegistry.register("lizwan", Lizwan, rigAtlasVisualOrDefault("lizwan"))
CharacterRegistry.register("zairon", Necromancer, rigAtlasVisualOrDefault("zairon"))
CharacterRegistry.register("grok", Barbarian, rigAtlasVisualOrDefault("grok"))
CharacterRegistry.register("statikk", Statikk, migratedCreatureVisual("statikk"))
// Rig atlas (GRI-56): Helyna and her two forms from one choice; without the entry, the full LPC visual.
CharacterRegistry.register("helyna", Helyna, shapeshiftCharacterVisual("helyna", HELYNA_FORM_TEXTURES))
CharacterRegistry.register("arthas", Arthas, migratedCreatureVisual("arthas"))
// Rig atlas (GRI-58), or the legacy LPC sheet per the debug menu choice; without its entry in
// `RIG_ATLAS_MIGRATIONS` Vania is back on the LPC sheet for good.
CharacterRegistry.register("vania", Vania, rigAtlasVisualOrDefault("vania"))
// Rig atlas (GRI-59), or the legacy LPC sheet; without its entry Banguela is back on it for good.
CharacterRegistry.register("banguela", Banguela, rigAtlasVisualOrDefault("banguela"))
// Rig atlas (GRI-60): atlas or legacy LPC sheet per `RIG_ATLAS_MIGRATIONS` and the debug menu choice; without
// its entry it falls back to the default LPC sheet.
CharacterRegistry.register("frank", Frank, rigAtlasVisualOrDefault("frank"))
// Rig atlas (GRI-61), same fallback as Dracula: without the entry the default LPC sheet is registered.
CharacterRegistry.register("reno", Reno, rigAtlasVisualOrDefault("reno"))
// Rig atlas (GRI-62): atlas or legacy LPC sheet per `RIG_ATLAS_MIGRATIONS` and the debug menu choice; without
// the entry, `rigAtlasVisualOrDefault` returns undefined and the default LPC sheet is registered.
CharacterRegistry.register("dracula", Dracula, rigAtlasVisualOrDefault("dracula"))
// Rig atlas (GRI-63): atlas or legacy LPC sheet per `RIG_ATLAS_MIGRATIONS` and the debug menu choice; without
// the entry the registry installs the default LPC sheet again, so removing it reverts Rukia for good.
CharacterRegistry.register("rukia", Rukia, rigAtlasVisualOrDefault("rukia"))
// Rig atlas (GRI-64); removing its `RIG_ATLAS_MIGRATIONS` entry falls back to the default LPC sheet.
CharacterRegistry.register("ymir", Ymir, rigAtlasVisualOrDefault("ymir"))
// Rig atlas (GRI-65); removing its `RIG_ATLAS_MIGRATIONS` entry falls back to the default LPC sheet.
CharacterRegistry.register("chichi", Chichi, rigAtlasVisualOrDefault("chichi"))
CharacterRegistry.register("lalatina", Lalatina, migratedCreatureVisual("lalatina"))
// Rig atlas (GRI-67); removing its `RIG_ATLAS_MIGRATIONS` entry falls back to the default LPC sheet.
CharacterRegistry.register("melo", Melo, rigAtlasVisualOrDefault("melo"))
CharacterRegistry.register("freud", Freud, migratedCreatureVisual("freud"))
// Rig atlas (GRI-69), or its SVG sheet per the debug menu choice; without its `RIG_ATLAS_MIGRATIONS`
// entry, `rigAtlasVisualOrSvg` registers the SVG sheet again (reverted for good).
CharacterRegistry.register("fandral", Fandral, rigAtlasVisualOrSvg("fandral"))
// Rig atlas (GRI-70), or its SVG sheet per the debug menu choice; without its `RIG_ATLAS_MIGRATIONS`
// entry, `rigAtlasVisualOrSvg` registers the SVG sheet again (reverted for good).
CharacterRegistry.register("rokmora", Rokmora, rigAtlasVisualOrSvg("rokmora"))
// Same for Ragnaros (GRI-71).
CharacterRegistry.register("ragnaros", Ragnaros, rigAtlasVisualOrSvg("ragnaros"))
// Rig atlas (GRI-72), or her SVG sheet per the debug menu choice; without her `RIG_ATLAS_MIGRATIONS`
// entry, `rigAtlasVisualOrSvg` registers the SVG sheet again (reverted for good).
CharacterRegistry.register("yue", Yue, rigAtlasVisualOrSvg("yue"))
// Rig atlas (GRI-73), or its SVG sheet per the debug menu choice; without its `RIG_ATLAS_MIGRATIONS`
// entry, `rigAtlasVisualOrSvg` registers the SVG sheet again (reverted for good).
CharacterRegistry.register("jacrost", Jacrost, rigAtlasVisualOrSvg("jacrost"))
CharacterRegistry.register("melisandre", Melisandre, rigAtlasVisualOrSvg("melisandre"))
// Rig atlas pilots (GRI-35/GRI-36): atlas or legacy visual per `RIG_ATLAS_MIGRATIONS` and the debug menu choice.
CharacterRegistry.register("dranho", Dranho, migratedCreatureVisual("dranho"))
// Rig atlas (GRI-75), or his SVG sheet per the debug menu choice; without his `RIG_ATLAS_MIGRATIONS`
// entry, `rigAtlasVisualOrSvg` registers the SVG sheet again (reverted for good).
CharacterRegistry.register("robilton", Robilton, rigAtlasVisualOrSvg("robilton"))
// Rig atlas (GRI-76), or her SVG sheet per the debug menu choice; without her `RIG_ATLAS_MIGRATIONS`
// entry, `rigAtlasVisualOrSvg` registers the SVG sheet again (reverted for good).
CharacterRegistry.register("silvia", Silvia, rigAtlasVisualOrSvg("silvia"))
// Rig atlas (GRI-77), or his SVG sheet per the debug menu choice; without his `RIG_ATLAS_MIGRATIONS`
// entry, `rigAtlasVisualOrSvg` registers the SVG sheet again (reverted for good).
CharacterRegistry.register("clover", Clover, rigAtlasVisualOrSvg("clover"))
CharacterRegistry.register("saulo", Saulo, rigAtlasVisualOrSvg("saulo"))
// Rig atlas (GRI-79), or his SVG sheet per the debug menu choice; without his `RIG_ATLAS_MIGRATIONS`
// entry, `rigAtlasVisualOrSvg` registers the SVG sheet again (reverted for good).
CharacterRegistry.register("lucio", Lucio, rigAtlasVisualOrSvg("lucio"))
// Rig atlas (GRI-80), or her SVG sheet per the debug menu choice; without her `RIG_ATLAS_MIGRATIONS`
// entry, `rigAtlasVisualOrSvg` registers the SVG sheet again (reverted for good).
CharacterRegistry.register("nala", Nala, rigAtlasVisualOrSvg("nala"))
CharacterRegistry.register("antonio", Antonio, SvgSpritesheetCreatureVisualDefinition.character("antonio"))
CharacterRegistry.register("maricuri", Maricuri, SvgSpritesheetCreatureVisualDefinition.character("maricuri"))
CharacterRegistry.register("rodolfo", Rodolfo, SvgSpritesheetCreatureVisualDefinition.character("rodolfo"))
CharacterRegistry.register("sorita", Sorita, SvgSpritesheetCreatureVisualDefinition.character("sorita"))
CharacterRegistry.register("iago", Iago, migratedCreatureVisual("iago"))
CharacterRegistry.register("edno", Edno, SvgSpritesheetCreatureVisualDefinition.character("edno"))
