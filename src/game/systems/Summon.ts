import { Creature } from "../creature/Creature"
import { MonsterRegistry } from "../creature/monsters/MonsterRegistry"
import { MagicCircleFx } from "../fx/MagicCircleFx"
import { BodyExtents, bodyExtentsOf } from "./Movement/ArenaBounds"
import {resolveSpawn} from './Movement/Spawn'

export interface SummonOpts {
    abilityPower: number
    attackPower: number
    maxHealth: number
    scale: number
    speed: number
}

export class Summon {
    static summon(monster: string, master: Creature, opts?: Partial<SummonOpts>,resume?:{x:number;y:number}) {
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
        // wall may be beyond it, so the spawn keeps the summon's whole body inside, measured
        // from its origin (not its center) at the scale reset applied.
        const point=resume??master.control?.destination??resolveSpawn(summon,master.randomPointAround(true))
        if(!point) return
        const {x,y}=point
        if(!resume)new MagicCircleFx(master.scene, x, y)
        summon.teleportTo(x, y)
        summon.updateDepth()
        summon.target = master.target
        if(master.control)master.scene.events.emit('adventure-summon',summon)

        return summon
    }

    /**
     * Where the summon's body will reach around its position at its current scale. Read from
     * the sprite's scale, origin and the body's source size and offset, because the body
     * itself only follows a new scale on the next physics step.
     */
    static bodyExtents(summon: Creature): BodyExtents {
        return bodyExtentsOf(summon)
    }
}
