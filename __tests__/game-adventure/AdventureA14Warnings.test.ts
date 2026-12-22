import {it,expect} from 'vitest'
import { dragonStrike } from '../../src/game/systems/MonsterAttacks/DragonStrike'
import { hit, exits } from '../../src/game/systems/MonsterAttacks/StrikeGeometry'
import { towerCommonAbilities } from '../../src/game/systems/MonsterAttacks/TowerMonsterBalance'
import { dragonStrikes } from '../../src/game/systems/MonsterAttacks/MonsterAttackPatterns'
import { bossPlan } from '../../src/game/systems/Adventure/Expedition/AdventureBossPlan'
import { generate } from '../../src/game/systems/Adventure/Dungeon/DungeonGenerator'
import {clipIce} from '../../src/game/systems/Adventure/Expedition/IceVisibility'

it('recorta o sopro junto à parede em todas as direções',()=>{
    const {radius,warning}=towerCommonAbilities.drake
    for(const sign of [-1,1]) for(const horizontal of [false,true]){
        const at=(d:number)=>horizontal?{x:sign*d,y:0}:{x:0,y:sign*d}
        const s=dragonStrike('drake',at(0),at(130),radius,warning,'Sopro de Brasas')
        const mid=at(60)
        clipIce(s,[{x:mid.x-10,y:mid.y-10,width:20,height:20}])
        expect(hit(s,at(30))).toBe(true)
        expect(hit(s,at(100))).toBe(false)
    }
})

it.each(['drake','kobold_bomber','kobold_raider'] as const)('%s fixa a posição e admite saída lateral',n=>{
    const a={x:0,y:0}, b={x:60,y:0}, {radius,warning}=towerCommonAbilities[n]
    const s=dragonStrike(n,a,b,radius,warning,n)
    a.x=b.x=-500
    expect(hit(s,b)).toBe(false)
    expect(hit(s,{x:60,y:radius})).toBe(true)
    expect(hit(s,{x:60,y:radius+1})).toBe(false)
    expect(hit(s,{x:0,y:0})).toBe(n!=='kobold_bomber'||radius>=60)
    expect(exits(s,{x:60,y:0},5).length).toBeGreaterThan(0)
})
it('permite flanquear o setor e preserva a forma na serialização',()=>{
    const attack=dragonStrikes[2], origin={x:0,y:0}
    const s={...attack,origin,angle:0,kind:2,remaining:attack.duration,points:[origin],length:0}
    expect(hit(s,{x:attack.radius,y:0})).toBe(true)
    expect(hit(JSON.parse(JSON.stringify(s)),{x:-1,y:0})).toBe(false)
})
it('sorteia o repertório local em diferentes seeds de abertura',()=>{
    const needed=new Set(['dragon-bite','elder-breath','tail-sweep','ember-rain'])
    for(let seed=0;seed<10000 && needed.size;seed++){
        const c={theme:'dragons-lair',size:'small',floor:1,seed} as const
        const p=bossPlan(c)
        if(p.monster!=='elder_dragon') continue
        if(p.attacks.some(a=>needed.has(a))){
            if(process.env.A14) console.log(seed,p.attacks,generate(c).treasure?.room)
            for(const a of p.attacks) needed.delete(a)
        }
    }
    expect(needed.size).toBe(0)
})
