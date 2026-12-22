import { KoboldRaider } from './KoboldRaider'
import { Drake } from './Drake'
import { KoboldBomber } from './KoboldBomber'
import { ElderDragon } from './ElderDragon'
import { CelestialSentinel } from "./CelestialSentinel"
import { SolarConstruct } from "./SolarConstruct"
import { AbyssalCrawler } from "./AbyssalCrawler"
import { VoidWatcher } from "./VoidWatcher"
import { Seraph } from "./Seraph"
import { Devourer } from "./Devourer"
import { Lich } from "./Lich"
import { Archdemon } from "./Archdemon"
import { Wraith } from "./Wraith"
import { InfernalBrute } from "./InfernalBrute"
import {IceElemental} from './IceElemental'
import {GlacialGuardian} from './GlacialGuardian'
import {ForestWolf} from './ForestWolf'
import {ForestSpider} from './ForestSpider'
import {AncientEnt} from './AncientEnt'
// src/game/characters/monsters/MonsterRegistry.ts
import { Game } from "../../scenes/Game"
import { Monster } from "./Monster"
import { MonsterDefinition, type MonsterClass, type TowerRole } from "./MonsterDefinition"
import { Skeleton } from "./Skeleton"
import { Zombie } from "./Zombie"
import { Demonic } from "./Demonic"
import { StatsLike } from "../../tools/ChallengeRating"
import {SkeletonKing} from './SkeletonKing'
import { ArmoredSkeleton } from "./ArmoredSkeleton"
import { SkeletonArcher } from "./SkeletonArcher"
import { SkeletonAssassin } from "./SkeletonAssassin"
import { SkeletonNecromancer } from "./SkeletonNecromancer"
import { SkeletonDrainer } from "./SkeletonDrainer"
import { SkeletonPyromancer } from "./SkeletonPyromancer"
import { SkeletonCryomancer } from "./SkeletonCryomancer"
import { Slime } from "./Slime"
import { CreatureVisualRegistry } from "../visual/CreatureVisualRegistry"
import { exclusiveTheme } from "../../systems/Adventure/Dungeon/DungeonThemeRegistry"
import type { ArenaThemeId } from "../../systems/Arena/ArenaThemeRegistry"

const CR_1_MONSTER: Record<string, StatsLike> = {
    skeleton: {
        baseMaxHealth: 400,
        baseArmor: 0,
        baseAttackDamage: 15,
        baseAttackSpeed: 1,
        baseCritChance: 0,
        baseCritDamageMultiplier: 2,
        baseAttackRange: 1,
        baseSpeed: 30,
    },
}

type Ctor = MonsterClass

/**
 * Tower encounter catalogs. Version 1 is the catalog before the dungeon species joined the Tower
 * (kept only to rebuild a floor of an older save); version 2 adds the dungeon commons to every
 * draw and the dungeon bosses to boss floors only. Version 3 adds the infernal and funerary families,
 * version 4 the celestial and abyssal ones and version 5 the draconic one. Version 6 draws the
 * dungeon species only in the arena of their own theme (`exclusiveTheme`).
 */
export const LEGACY_ENCOUNTER_CATALOG = 1
export const ENCOUNTER_CATALOG = 6
export const ENCOUNTER_CATALOGS = [LEGACY_ENCOUNTER_CATALOG, 2, 3, 4, 5, ENCOUNTER_CATALOG] as const

export interface EncounterCatalog {
    readonly normal: readonly MonsterDefinition[]
    readonly boss: readonly MonsterDefinition[]
}

export class MonsterRegistry {
    private static registry: Map<string, Ctor> = new Map()
    private static normalRegistry: Map<string, Ctor> = new Map()
    private static definitionRegistry: Map<string, MonsterDefinition> = new Map()

    /**
     * `normal` monsters belong to the original Tower catalog; `tower` adds a dungeon species to the
     * Tower, in the arena of its theme: `common` joins every draw (and may be promoted on boss
     * floors), `boss` only boss floors.
     */
    static register(name: string, cls: Ctor, normal = true, tower?: TowerRole) {
        CreatureVisualRegistry.registerRig(name, "monster")
        this.registry.set(name, cls)
        if (normal) this.normalRegistry.set(name, cls)
        this.definitionRegistry.set(name, new MonsterDefinition(name, cls, normal, tower ?? (normal ? "common" : undefined)))
    }

    /** Lightweight data (base stats, CR) for every registered monster, in registration order. */
    static definitions(): MonsterDefinition[] {
        return [...this.definitionRegistry.values()]
    }

    /** Candidates of ordinary Tower floors across every arena, in registration order. */
    static encounterDefinitions(): MonsterDefinition[] {
        return this.definitions().filter((definition) => definition.towerRole === "common")
    }

    /** Candidates of Tower boss floors across every arena: every common plus the boss-only species. */
    static bossDefinitions(): MonsterDefinition[] {
        return this.definitions().filter((definition) => definition.towerRole !== undefined)
    }

    /** Every species that can appear in the Tower (preload). */
    static towerDefinitions(): MonsterDefinition[] {
        return this.bossDefinitions()
    }

    /**
     * Candidates of an arena in a catalog version; an unknown version falls back to the current one.
     * Versions before 6 ignore the theme. A dungeon species without a theme is never drawn.
     */
    static encounterCatalog(theme: ArenaThemeId, version: number = ENCOUNTER_CATALOG): EncounterCatalog {
        if (version === LEGACY_ENCOUNTER_CATALOG) {
            const legacy = this.normalDefinitions()
            return { normal: legacy, boss: legacy }
        }
        if (version === 2 || version === 3 || version === 4 || version === 5) {
            const previous = (d: MonsterDefinition) =>
                (version === 5 || !['kobold_raider', 'drake', 'kobold_bomber', 'elder_dragon'].includes(d.name)) &&
                (version >= 4 || !["celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher", "seraph", "devourer"].includes(d.name)) &&
                (version >= 3 || !["infernal_brute", "wraith", "archdemon", "lich"].includes(d.name))
            return { normal: this.encounterDefinitions().filter(previous), boss: this.bossDefinitions().filter(previous) }
        }
        const local = (d: MonsterDefinition) => d.normal || exclusiveTheme(d.name) === theme
        return { normal: this.encounterDefinitions().filter(local), boss: this.bossDefinitions().filter(local) }
    }

    /** The original Tower monsters (catalog 1 and the scripted arena demo). */
    static normalDefinitions(): MonsterDefinition[] {
        return this.definitions().filter((definition) => definition.normal)
    }

    static definition(name: string): MonsterDefinition {
        const definition = this.definitionRegistry.get(name)
        if (!definition) throw new Error(`Monster not found: ${name}`)
        return definition
    }

    static invalidateChallengeRatings(): void {
        for (const definition of this.definitionRegistry.values()) definition.invalidateChallengeRating()
    }

    static preloadVisuals(scene: Phaser.Scene, adventure=true): void {
        CreatureVisualRegistry.preload(adventure?this.names():this.towerDefinitions().map(d=>d.name), scene)
    }

    static create(name: string, scene: Game): Monster {
        const C = this.registry.get(name)
        if (!C) throw new Error(`Monster not found: ${name}`)
        return new C(scene)
    }
    static names(): string[] {
        return [...this.registry.keys()]
    }

    static normalMonstersNames(): string[] {
        return [...this.normalRegistry.keys()]
    }

    static entries(): Array<{ name: string; ctor: Ctor }> {
        return [...this.registry.entries()].map(([name, ctor]) => ({ name, ctor }))
    }

    static getBaseStats(id: keyof typeof CR_1_MONSTER): StatsLike {
        // return a copy to avoid accidental mutation
        return { ...CR_1_MONSTER[id] }
    }
}


MonsterRegistry.register("skeleton", Skeleton)
MonsterRegistry.register("slime", Slime)
MonsterRegistry.register("zombie", Zombie)
MonsterRegistry.register("demonic", Demonic)
MonsterRegistry.register("ice_elemental", IceElemental, false, "common")
MonsterRegistry.register("glacial_guardian", GlacialGuardian, false, "boss")
MonsterRegistry.register("forest_wolf", ForestWolf, false, "common")
MonsterRegistry.register("forest_spider", ForestSpider, false, "common")
MonsterRegistry.register("ancient_ent", AncientEnt, false, "boss")
MonsterRegistry.register("skeleton_king", SkeletonKing, false, "boss")
MonsterRegistry.register("armored_skeleton", ArmoredSkeleton)
MonsterRegistry.register("skeleton_archer", SkeletonArcher)
MonsterRegistry.register("skeleton_assassin", SkeletonAssassin)
MonsterRegistry.register("skeleton_necromancer", SkeletonNecromancer)
MonsterRegistry.register("skeleton_drainer", SkeletonDrainer)
MonsterRegistry.register("skeleton_pyromancer", SkeletonPyromancer)
MonsterRegistry.register("skeleton_cryomancer", SkeletonCryomancer)
MonsterRegistry.register("infernal_brute", InfernalBrute, false, "common")
MonsterRegistry.register("wraith", Wraith, false, "common")
MonsterRegistry.register("archdemon", Archdemon, false, "boss")
MonsterRegistry.register("lich", Lich, false, "boss")

MonsterRegistry.register("celestial_sentinel", CelestialSentinel, false, "common")
MonsterRegistry.register("solar_construct", SolarConstruct, false, "common")
MonsterRegistry.register("abyssal_crawler", AbyssalCrawler, false, "common")
MonsterRegistry.register("void_watcher", VoidWatcher, false, "common")
MonsterRegistry.register("seraph", Seraph, false, "boss")
MonsterRegistry.register("devourer", Devourer, false, "boss")

MonsterRegistry.register('kobold_raider', KoboldRaider, false, 'common')
MonsterRegistry.register('drake', Drake, false, 'common')
MonsterRegistry.register('kobold_bomber', KoboldBomber, false, 'common')
MonsterRegistry.register('elder_dragon', ElderDragon, false, 'boss')
