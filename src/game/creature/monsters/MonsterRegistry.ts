// src/game/characters/monsters/MonsterRegistry.ts
import { Game } from "../../scenes/Game"
import { Monster } from "./Monster"
import { MonsterDefinition, type MonsterClass } from "./MonsterDefinition"
import { Skeleton } from "./Skeleton"
import { Zombie } from "./Zombie"
import { Demonic } from "./Demonic"
import { StatsLike } from "../../tools/ChallengeRating"
import { ArmoredSkeleton } from "./ArmoredSkeleton"
import { SkeletonArcher } from "./SkeletonArcher"
import { SkeletonAssassin } from "./SkeletonAssassin"
import { SkeletonNecromancer } from "./SkeletonNecromancer"
import { SkeletonDrainer } from "./SkeletonDrainer"
import { SkeletonPyromancer } from "./SkeletonPyromancer"
import { SkeletonCryomancer } from "./SkeletonCryomancer"
import { Slime } from "./Slime"
import type { CreatureVisualDefinition } from "../visual/CreatureVisualDefinition"
import { CreatureVisualRegistry } from "../visual/CreatureVisualRegistry"
import { SpritesheetCreatureVisualDefinition } from "../visual/SpritesheetCreatureVisualDefinition"
import { migratedCreatureVisual, rigAtlasVisualOrDefault } from "../visual/migratedCreatureVisual"
// import { Ifrit } from "./Ifrit"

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

export class MonsterRegistry {
    private static registry: Map<string, Ctor> = new Map()
    private static normalRegistry: Map<string, Ctor> = new Map()
    private static definitionRegistry: Map<string, MonsterDefinition> = new Map()

    static register(name: string, cls: Ctor, normal = true, visual?: CreatureVisualDefinition) {
        this.registry.set(name, cls)
        if (normal) this.normalRegistry.set(name, cls)
        this.definitionRegistry.set(name, new MonsterDefinition(name, cls, normal))
        CreatureVisualRegistry.register(name, visual ?? SpritesheetCreatureVisualDefinition.monster(name))
    }

    /** Lightweight data (base stats, CR) for every registered monster, in registration order. */
    static definitions(): MonsterDefinition[] {
        return [...this.definitionRegistry.values()]
    }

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

    static preloadVisuals(scene: Phaser.Scene): void {
        CreatureVisualRegistry.preload(this.names(), scene)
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

// Rig atlas (GRI-38): atlas or legacy LPC sheet per `RIG_ATLAS_MIGRATIONS` and the debug menu choice; without
// its entry it falls back to the default LPC sheet. Summoned skeletons (Zairon, Skeleton Necromancer) use the
// same visual; the variants keep their own sheets.
MonsterRegistry.register("skeleton", Skeleton, true, rigAtlasVisualOrDefault("skeleton"))
MonsterRegistry.register("slime", Slime, true, migratedCreatureVisual("slime"))
// Rig atlases (GRI-36, GRI-46): atlas or legacy LPC sheet per `RIG_ATLAS_MIGRATIONS` and the debug menu choice.
MonsterRegistry.register("zombie", Zombie, true, migratedCreatureVisual("zombie"))
MonsterRegistry.register("demonic", Demonic, true, rigAtlasVisualOrDefault("demonic"))
// MonsterRegistry.register("ice_demonic", IceDemonic)
MonsterRegistry.register("armored_skeleton", ArmoredSkeleton, true, rigAtlasVisualOrDefault("armored_skeleton"))
MonsterRegistry.register("skeleton_archer", SkeletonArcher, true, rigAtlasVisualOrDefault("skeleton_archer"))
MonsterRegistry.register("skeleton_assassin", SkeletonAssassin, true, rigAtlasVisualOrDefault("skeleton_assassin"))
MonsterRegistry.register("skeleton_necromancer", SkeletonNecromancer, true, rigAtlasVisualOrDefault("skeleton_necromancer"))
MonsterRegistry.register("skeleton_drainer", SkeletonDrainer, true, rigAtlasVisualOrDefault("skeleton_drainer"))
MonsterRegistry.register("skeleton_pyromancer", SkeletonPyromancer, true, rigAtlasVisualOrDefault("skeleton_pyromancer"))
MonsterRegistry.register("skeleton_cryomancer", SkeletonCryomancer, true, rigAtlasVisualOrDefault("skeleton_cryomancer"))
// MonsterRegistry.register("evil_fanatic", EvilFanatic, false)
// MonsterRegistry.register("mantis", Mantis, false)
