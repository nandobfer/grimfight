import {Remulo} from "./classes/Remulo"
import { Neryssa } from "./classes/Neryssa"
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
import { Luna } from "./classes/Luna"
import { Silvano } from "./classes/Silvano"
import { Uriel } from "./classes/Uriel"
import { Helyna } from "./classes/Helyna"
import { Arthas } from "./classes/Arthas"
import { Cassio } from "./classes/Cassio"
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
import { Filomena } from "./classes/Filomena"
import { Kirido } from "./classes/Kirido"
import { Serginho } from "./classes/Serginho"
import { Godric } from "./classes/Godric"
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
import { Abel } from "./classes/Abel"
import { Bolor } from "./classes/Bolor"
import { Edno } from "./classes/Edno"
import { CreatureVisualRegistry } from "./visual/CreatureVisualRegistry"

// Create a character registry
export class CharacterRegistry {
    private static registry: Map<string, CharacterClass> = new Map()
    private static definitions: Map<string, CharacterDefinition> = new Map()

    static register(name: string, characterClass: CharacterClass) {
        CreatureVisualRegistry.registerRig(name, "character")
        this.registry.set(name, characterClass)
        this.definitions.set(name, new CharacterDefinition(name, characterClass))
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


CharacterRegistry.register("mordred", Rogue)
CharacterRegistry.register("maximus", Knight)
CharacterRegistry.register("laherce", Archer)
CharacterRegistry.register("megumin", Mage)
CharacterRegistry.register("jadis", Sorcerer)
CharacterRegistry.register("lizwan", Lizwan)
CharacterRegistry.register("zairon", Necromancer)
CharacterRegistry.register("grok", Barbarian)
CharacterRegistry.register("statikk", Statikk)
CharacterRegistry.register("luna", Luna)
CharacterRegistry.register("helyna", Helyna)
CharacterRegistry.register("arthas", Arthas)
CharacterRegistry.register("vania", Vania)
CharacterRegistry.register("banguela", Banguela)
CharacterRegistry.register("frank", Frank)
CharacterRegistry.register("reno", Reno)
CharacterRegistry.register("dracula", Dracula)
CharacterRegistry.register("rukia", Rukia)
CharacterRegistry.register("ymir", Ymir)
CharacterRegistry.register("chichi", Chichi)
CharacterRegistry.register("lalatina", Lalatina)
CharacterRegistry.register("melo", Melo)
CharacterRegistry.register("freud", Freud)
CharacterRegistry.register("fandral", Fandral)
CharacterRegistry.register("rokmora", Rokmora)
CharacterRegistry.register("ragnaros", Ragnaros)
CharacterRegistry.register("yue", Yue)
CharacterRegistry.register("jacrost", Jacrost)
CharacterRegistry.register("melisandre", Melisandre)
CharacterRegistry.register("dranho", Dranho)
CharacterRegistry.register("robilton", Robilton)
CharacterRegistry.register("silvia", Silvia)
CharacterRegistry.register("clover", Clover)
CharacterRegistry.register("saulo", Saulo)
CharacterRegistry.register("lucio", Lucio)
CharacterRegistry.register("nala", Nala)
CharacterRegistry.register("antonio", Antonio)
CharacterRegistry.register("maricuri", Maricuri)
CharacterRegistry.register("rodolfo", Rodolfo)
CharacterRegistry.register("sorita", Sorita)
CharacterRegistry.register("iago", Iago)
CharacterRegistry.register("edno", Edno)
CharacterRegistry.register("abel", Abel)
CharacterRegistry.register("silvano", Silvano)
CharacterRegistry.register("uriel", Uriel)
CharacterRegistry.register("bolor", Bolor)
CharacterRegistry.register("neryssa", Neryssa)
CharacterRegistry.register("godric", Godric)
CharacterRegistry.register("cassio", Cassio)

CharacterRegistry.register("kirido", Kirido)
CharacterRegistry.register("remulo", Remulo)
CharacterRegistry.register("serginho", Serginho)
CharacterRegistry.register("filomena", Filomena)
