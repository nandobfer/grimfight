import { Creature } from "../creature/Creature"
import { MonsterRegistry } from "../creature/monsters/MonsterRegistry"
import { MagicCircleFx } from "../fx/MagicCircleFx"
import { BodyExtents, bodyExtentsOf } from "./Movement/ArenaBounds"
import {resolveSpawn} from './Movement/Spawn'
import { guardPosition, guardsRaised, permittedGuard } from './MonsterAttacks/EnemyGuards'

export interface SummonOpts {
    abilityPower: number
    attackPower: number
    maxHealth: number
    scale: number
    speed: number
    place: (unit: Creature) => {x:number;y:number} | undefined
}

export class Summon {
    static guard(master: Creature, name = 'skeleton') {
        if (!master.active || master.health <= 0 || (!master.royalShadow && (master.master || master.team !== master.scene.enemyTeam))) return
        const raised = guardsRaised.get(master) ?? 0
        const living = (master.royalShadow?.owner??master).team.minions.getChildren().filter(u => (u.shadowSummoner??u.master) === master && u.active).length
        if (!permittedGuard(master.name,name,raised,living) || !MonsterRegistry.names().includes(name)) return
        const guard = this.summon(name,master,{scale:0.65,place:u=>guardPosition(master,u)})
        if (!guard?.scene) return
        guardsRaised.set(master,raised+1)
        if(master.name==="lich")master.scene.audioDirector?.emit("lichGuard",guard,master,false,guard,
            undefined,undefined,undefined,()=>guard.active && guard.visible && master.active && master.visible)
        if (!master.control) {
            const remove = () => guard.destroy(true)
            master.once('died',remove).once('destroy',remove)
            guard.once('destroy',()=>master.off('died',remove).off('destroy',remove))
        }
        return guard
    }
    static summon(monster: string, master: Creature, opts?: Partial<SummonOpts>,resume?:{x:number;y:number}) {
        const summon = MonsterRegistry.create(monster, master.scene)
        const side=master.royalShadow?.owner??master
        summon.master = side
        side.team.minions.add(summon)
        if(side!==master){
            summon.shadowSummoner=master
            const remove=()=>summon.destroy(true)
            master.once('destroy',remove).once('died',remove)
            summon.once('destroy',()=>master.off('destroy',remove).off('died',remove))
        }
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
        const point=resume??(opts?.place ? opts.place(summon) : master.control?.destination??resolveSpawn(summon,master.randomPointAround(true)))
        if(!point) {
            if(opts?.place) summon.destroy(true)
            return
        }
        const {x,y}=point
        if(!resume)new MagicCircleFx(master.scene, x, y)
        summon.teleportTo(x, y)
        summon.updateDepth()
        summon.target = master.target
        if(master.control)master.scene.events.emit('adventure-summon',summon)
        if(!resume && master.name==="skeleton_necromancer" && summon.scene && summon.active)
            master.scene.audioDirector?.emit("raiseBones",summon,master)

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
