// src/game/tools/Encounter.ts
import { Game } from "../scenes/Game"
import { RNG } from "./RNG"
import { Monster } from "../creature/monsters/Monster"
import { ENCOUNTER_CATALOG, MonsterRegistry } from "../creature/monsters/MonsterRegistry"
import { ItemRegistry } from "../systems/Items/ItemRegistry"
import { saveItem } from "../systems/Items/SavedItem"
import type { SavedEncounter } from "../systems/Run/RunEncounter"
import type { ArenaThemeId } from "../systems/Arena/ArenaThemeRegistry"
import { invalidateCR } from "./ChallengeRating"
import { isBossFloor, planEncounter, type EncounterPlan, type PlannedMonster } from "./EncounterPlan"

export type Encounter = { monsters: Monster[]; isBoss: boolean; record: SavedEncounter }

export interface EncounterOptions {
    /** Monster catalog version (defaults to the current one). */
    catalog?: number
    /** A saved record of this floor: rebuilt as is, without rolling anything. */
    saved?: SavedEncounter
}

/** Drops cached challenge ratings (CR parameters and every monster definition). */
export function invalidateEncounterCRCache() {
    invalidateCR()
    MonsterRegistry.invalidateChallengeRatings()
}

export function encounterRng(floor: number, seedBase = 1337): RNG {
    return new RNG((floor * 1103515245 + seedBase) >>> 0)
}

/** Plans the floor's encounter in an arena theme from monster definitions only (nothing is built). */
export function planFloorEncounter(floor: number, theme: ArenaThemeId, seedBase = 1337, limit?: number, catalog = ENCOUNTER_CATALOG): EncounterPlan {
    return planEncounter(floor, encounterRng(floor, seedBase), MonsterRegistry.encounterCatalog(theme, catalog), limit)
}

/** Builds one planned monster, replaying the same scaling steps the plan decided. */
function instantiatePlannedMonster(scene: Game, planned: PlannedMonster): Monster {
    const monster = MonsterRegistry.create(planned.name, scene)

    if (planned.bossTargetCR !== undefined) {
        monster.makeBoss(planned.bossTargetCR)
        return monster
    }

    for (const mult of planned.scaleSteps) {
        monster.scaleStats(mult) // does not set boss flag / FX
        monster.scaleSize(mult / 2)
    }
    return monster
}

/**
 * The encounter is decided first from lightweight definitions; only the monsters that will
 * actually fight are built, and the same RNG then rolls their items. The candidates follow the
 * theme of the arena on screen; a saved record and the demo never read it.
 */
export function generateEncounter(scene: Game, floor: number, seedBase = 1337, limit?: number, demo = false, options: EncounterOptions = {}): Encounter {
    const { saved } = options
    if (saved) return rebuildEncounter(scene, saved)
    const catalog = options.catalog ?? ENCOUNTER_CATALOG
    const rng = encounterRng(floor, seedBase)
    const selected = scene.arena?.definition.capacity.enemies
    const capacity = limit ?? (Number.isSafeInteger(selected) ? selected : undefined)
    const plan = planEncounter(floor, rng, demo ? MonsterRegistry.normalDefinitions() : MonsterRegistry.encounterCatalog(scene.appearance.theme, catalog), demo ? 10 : capacity, !demo)
    const monsters = plan.monsters.map((planned) => instantiatePlannedMonster(scene, planned))

    for (const monster of monsters) {
        equipMonsterWithCRItems(monster, rng)
    }

    const record: SavedEncounter = {
        catalog,
        floor,
        seed: seedBase,
        monsters: plan.monsters.map((planned, index) => ({
            name: planned.name,
            scaleSteps: [...planned.scaleSteps],
            ...(planned.bossTargetCR === undefined ? {} : { bossTargetCR: planned.bossTargetCR }),
            items: [...monsters[index].items].map(saveItem),
        })),
    }
    const recordLimit = demo ? 10 : capacity
    if (recordLimit !== undefined) record.limit = recordLimit
    return { monsters, isBoss: plan.isBoss, record }
}

/** Builds a saved encounter: same kinds, scaling and items, with no RNG draw. */
function rebuildEncounter(scene: Game, saved: SavedEncounter): Encounter {
    const monsters = saved.monsters.map((entry) => {
        const monster = instantiatePlannedMonster(scene, { ...entry, challengeRating: 0, baseScale: 0 })
        for (const key of entry.items) monster.equipItem(ItemRegistry.create(key, scene), true)
        monster.refreshStats()
        return monster
    })
    const record: SavedEncounter = { ...saved, monsters: saved.monsters.map((monster) => ({ ...monster, scaleSteps: [...monster.scaleSteps], items: [...monster.items] })) }
    return { monsters, isBoss: isBossFloor(saved.floor) && saved.monsters.some((monster) => monster.bossTargetCR !== undefined), record }
}

/**
 * Map CR → number of COMPLETED items, with soft ramp:
 * - CR 100+ ⇒ guaranteed 3 completed items
 * - Otherwise: each of 3 slots rolls with p = CR/100
 *   (so expected items = 3 * CR/100).
 *
 */
function completedItemsForCR(cr: number, rng: RNG): number {
    if (cr >= 100) return 3
    const p = Math.max(0, Math.min(1, cr / 100))
    let items = 0
    for (let i = 0; i < 3; i++) if (rng.next() < p) items++
    return items
}

/**
 * Equip items on monter based on it's CR.
 */
function equipMonsterWithCRItems(monster: Monster, rng: RNG) {
    let targetCompleted = completedItemsForCR(monster.challengeRating, rng)

    const exclude = new Set<string>(["thiefsgloves"]) // avoid recursion-y item on AI
    let attempts = 0
    const MAX_ATTEMPTS = 20

    if (monster.boss) {
        targetCompleted += 1
    }

    while (monster.items.size < Math.min(3, targetCompleted) && attempts++ < MAX_ATTEMPTS) {
        const item = ItemRegistry.randomCompleted(monster.scene, [...exclude])
        // keep duplicates out
        if (exclude.has(item.key)) continue
        exclude.add(item.key)

        monster.equipItem(item, true)
    }
    monster.refreshStats()
}
