import { CharacterRegistry } from "../../creature/CharacterRegistry"
import { cellToCenter } from "../../creature/character/BoardPlacement"
import type { ArenaGeometry } from "./ArenaGeometry"
import { encounterRng } from "../../tools/Encounter"
import { planEncounter } from "../../tools/EncounterPlan"
import { MonsterRegistry } from "../../creature/monsters/MonsterRegistry"

export function arenaDemo(arena: ArenaGeometry) {
    const roster = ["arthas", "grok", "lalatina", "mordred", "fandral", "helyna", "vania", "reno", "statikk", "megumin", "ymir", "zairon"]
    const offer = (name: string) => CharacterRegistry.definition(name).offerDto(`demo-${name}`, 1)
    const characters = roster.map((name, i) => {
        const col = Math.floor(arena.grid.cols / 2) + ((i % 3) - 1) * 2
        const { x, y } = cellToCenter(arena.grid, { col, row: arena.grid.allowedRowStart + Math.floor(i / 3) })
        return { ...offer(name), boardX: x, boardY: y, items: i === 0 ? ["vest"] : i === 9 ? ["tear"] : [] }
    })
    const floor = 11,
        seed = 1
    const definitions = MonsterRegistry.normalDefinitions()
    // This seeded draft sheds its lowest CR member during the planner's final correction.
    const plan = planEncounter(floor, encounterRng(floor, seed), definitions, 10, false)
    if (plan.isBoss || plan.monsters.length !== 9) throw new Error("Encontro de demonstração indisponível")
    return {
        seed,
        characters,
        bench: ["jadis", "frank"].map(offer),
        store: ["lizwan", "banguela", "rukia", "dracula", "vania"].map((name) => ({ character: { ...offer(name), id: `shop-${name}` }, cost: 1, sold: false })),
        progress: {
            floor,
            playerGold: 50,
            playerLives: 10,
            playerAugments: [],
            enemyAugments: [],
            availableItems: ["rod", "sword", "tear", "bow"],
            claimedItemChoiceFloors: [],
        },
    }
}
