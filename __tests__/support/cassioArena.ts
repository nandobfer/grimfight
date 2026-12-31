import { createCombatArena } from './combatArena'
import { onTestFinished } from "vitest"
import { CharacterRegistry } from '../../src/game/creature/CharacterRegistry'
import { Cassio } from '../../src/game/creature/classes/Cassio'
import { MonsterRegistry } from '../../src/game/creature/monsters/MonsterRegistry'
import { LastRitesFx } from '../../src/game/fx/LastRitesFx'
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import type { Rect } from "../../src/game/systems/Adventure/AdventureTypes"
export function setup() {
    const arena = createCombatArena()
    const {scene,addPlayer,addEnemy,frame} = arena
    const fx: LastRitesFx[] = []
    onTestFinished(()=>{ for(const effect of fx) if(effect.active) effect.destroy() })
    Object.assign(scene,{events:new Phaser.Events.EventEmitter(),perRoundFx:{add:(v:LastRitesFx)=>fx.push(v)}})
    const u = addPlayer(CharacterRegistry.create('cassio',scene,'1') as Cassio,100,100)
    const t = addEnemy(MonsterRegistry.create('skeleton',scene),250,100)
    t.maxHealth=t.health=5000
    t.moveLocked=true
    t.attackLocked=true
    const charge = () => {
        for(let i=0;i<300 && !u.ritual;i++) frame(50)
        if(!u.ritual) throw Error(`No cast: ${u.mana}/${u.maxMana}, ${u.health} HP`)
    }
    return {...arena,u,t,fx,charge}
}

export function adventure() {
    const a=setup()
    const encounter=new AdventureEncounter("room","guest")
    const walls:Rect[]=[]
    Object.defineProperty(a.scene,"usesBoard",{value:false})
    const control=new AdventureController(a.u,encounter,walls)
    a.u.control=control
    a.t.control=Object.assign(new AdventureController(a.t,encounter,walls),{encounterGroup:"pack",engaged:true})
    return {...a,control,encounter,walls}
}
