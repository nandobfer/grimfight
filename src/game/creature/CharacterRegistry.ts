import { Game } from "../scenes/Game"
import { RNG } from "../tools/RNG"
import { Character, CharacterDto } from "./character/Character"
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

// Create a character registry
export class CharacterRegistry {
    private static registry: Map<
        string,
        new (scene: Game, name: string, id: string, boardX?: number, boardY?: number, dataOnly?: boolean) => Character
    > = new Map()

    static register(name: string, characterClass: new (scene: Game, name: string, id: string) => Character, visual?: CreatureVisualDefinition) {
        this.registry.set(name, characterClass)
        CreatureVisualRegistry.register(name, visual ?? SpritesheetCreatureVisualDefinition.character(name))
    }

    static preloadVisuals(scene: Phaser.Scene): void {
        CreatureVisualRegistry.preload(this.getAllRegistered(), scene)
    }

    static create(name: string, scene: Game, id: string, boardX?: number, boardY?: number, dataOnly?: boolean): Character {
        const CharacterClass = this.registry.get(name)
        if (!CharacterClass) {
            throw new Error(`Character class not found: ${name}`)
        }
        const character = new CharacterClass(scene, id, id, boardX, boardY, dataOnly)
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

    static random(scene: Game, dataOnly?: boolean) {
        const name = this.randomName()
        const character = this.create(name, scene, RNG.uuid(), undefined, undefined, dataOnly)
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
CharacterRegistry.register("fandral", Fandral, SvgSpritesheetCreatureVisualDefinition.character("fandral"))
CharacterRegistry.register("rokmora", Rokmora, SvgSpritesheetCreatureVisualDefinition.character("rokmora"))
CharacterRegistry.register("ragnaros", Ragnaros, SvgSpritesheetCreatureVisualDefinition.character("ragnaros"))
CharacterRegistry.register("yue", Yue, SvgSpritesheetCreatureVisualDefinition.character("yue"))
CharacterRegistry.register("jacrost", Jacrost, SvgSpritesheetCreatureVisualDefinition.character("jacrost"))
CharacterRegistry.register("melisandre", Melisandre, SvgSpritesheetCreatureVisualDefinition.character("melisandre"))
CharacterRegistry.register("dranho", Dranho, SvgSpritesheetCreatureVisualDefinition.character("dranho"))
CharacterRegistry.register("robilton", Robilton, SvgSpritesheetCreatureVisualDefinition.character("robilton"))
CharacterRegistry.register("silvia", Silvia, SvgSpritesheetCreatureVisualDefinition.character("silvia"))
CharacterRegistry.register("clover", Clover, SvgSpritesheetCreatureVisualDefinition.character("clover"))
CharacterRegistry.register("saulo", Saulo, SvgSpritesheetCreatureVisualDefinition.character("saulo"))
CharacterRegistry.register("lucio", Lucio, SvgSpritesheetCreatureVisualDefinition.character("lucio"))
CharacterRegistry.register("nala", Nala, SvgSpritesheetCreatureVisualDefinition.character("nala"))
CharacterRegistry.register("antonio", Antonio, SvgSpritesheetCreatureVisualDefinition.character("antonio"))
CharacterRegistry.register("maricuri", Maricuri, SvgSpritesheetCreatureVisualDefinition.character("maricuri"))
CharacterRegistry.register("rodolfo", Rodolfo, SvgSpritesheetCreatureVisualDefinition.character("rodolfo"))
CharacterRegistry.register("sorita", Sorita, SvgSpritesheetCreatureVisualDefinition.character("sorita"))
CharacterRegistry.register("iago", Iago, SvgSpritesheetCreatureVisualDefinition.character("iago"))
CharacterRegistry.register("edno", Edno, SvgSpritesheetCreatureVisualDefinition.character("edno"))
