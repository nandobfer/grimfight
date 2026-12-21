import {IceElemental} from './IceElemental'
import {GlacialGuardian} from './GlacialGuardian'
import {ForestWolf} from './ForestWolf'
import {ForestSpider} from './ForestSpider'
import {AncientEnt} from './AncientEnt'
const adventureOnly=new Set(['ice_elemental', 'glacial_guardian', 'forest_wolf', 'forest_spider', 'ancient_ent', 'skeleton_king'])
// src/game/characters/monsters/MonsterRegistry.ts
import { Game } from "../../scenes/Game"
import { Monster } from "./Monster"
import { MonsterDefinition, type MonsterClass } from "./MonsterDefinition"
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

    static register(name: string, cls: Ctor, normal = true) {
        CreatureVisualRegistry.registerRig(name, "monster")
        this.registry.set(name, cls)
        if (normal) this.normalRegistry.set(name, cls)
        this.definitionRegistry.set(name, new MonsterDefinition(name, cls, normal))
    }

    /** Lightweight data (base stats, CR) for every registered monster, in registration order. */
    static definitions(): MonsterDefinition[] {
        return [...this.definitionRegistry.values()]
    }

    static towerDefinitions(){return this.definitions().filter(d=>!adventureOnly.has(d.name))}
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
MonsterRegistry.register('ice_elemental',IceElemental,false)
MonsterRegistry.register('glacial_guardian',GlacialGuardian,false)
MonsterRegistry.register('forest_wolf',ForestWolf,false)
MonsterRegistry.register('forest_spider',ForestSpider,false)
MonsterRegistry.register('ancient_ent',AncientEnt,false)
MonsterRegistry.register('skeleton_king',SkeletonKing,false)
MonsterRegistry.register("armored_skeleton", ArmoredSkeleton)
MonsterRegistry.register("skeleton_archer", SkeletonArcher)
MonsterRegistry.register("skeleton_assassin", SkeletonAssassin)
MonsterRegistry.register("skeleton_necromancer", SkeletonNecromancer)
MonsterRegistry.register("skeleton_drainer", SkeletonDrainer)
MonsterRegistry.register("skeleton_pyromancer", SkeletonPyromancer)
MonsterRegistry.register("skeleton_cryomancer", SkeletonCryomancer)
