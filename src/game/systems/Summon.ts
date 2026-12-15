import { Creature } from "../creature/Creature"
import { MonsterRegistry } from "../creature/monsters/MonsterRegistry"
import { MagicCircleFx } from "../fx/MagicCircleFx"
import { clampInsideArena } from "./Movement/ArenaBounds"

export interface SummonOpts {
    abilityPower: number
    attackPower: number
    maxHealth: number
    scale: number
    speed: number
}

export class Summon {
    static summon(monster: string, master: Creature, opts?: Partial<SummonOpts>) {
        const summon = MonsterRegistry.create(monster, master.scene)
        summon.master = master
        master.team.minions.add(summon)
        summon.boardX = master.boardX
        summon.boardY = master.boardY

        summon.baseAbilityPower += opts?.abilityPower || 0
        summon.baseAttackDamage += opts?.attackPower || 0
        summon.baseMaxHealth += opts?.maxHealth || 0
        summon.baseScale = opts?.scale || master.baseScale
        summon.baseSpeed = opts?.speed || master.baseSpeed

        summon.reset()
        summon.applyAuras()

        // Summons collide with the arena walls: a point in front of a master standing by a
        // wall may be beyond it, so the spawn is kept inside with room for the summon's body
        // (sized after reset applied its scale).
        const around = master.randomPointAround(true)
        const { x, y } = clampInsideArena(around.x, around.y, Summon.spawnRadius(summon), master.scene.arenaBounds)
        new MagicCircleFx(master.scene, x, y)
        summon.teleportTo(x, y)
        summon.updateDepth()
        summon.target = master.target

        return summon
    }

    /** Conservative radius: the physics body may only follow the new scale on the next step. */
    static spawnRadius(summon: Creature): number {
        let radius = 0
        for (const candidate of [summon.avoidanceRadius, summon.displayWidth / 2, summon.displayHeight / 2]) {
            if (Number.isFinite(candidate) && candidate > radius) radius = candidate
        }
        return radius
    }
}
