import { expect, it, vi } from 'vitest'
import type { Creature } from '../../src/game/creature/Creature'
import { AdventureEncounter } from '../../src/game/systems/Adventure/AdventureEncounter'
import { DungeonLayout } from '../../src/game/systems/Adventure/Dungeon/DungeonGenerator'
import { DungeonNavigation } from '../../src/game/systems/Adventure/Dungeon/DungeonNavigation'
import { DungeonGeometry } from '../../src/game/systems/Adventure/Dungeon/DungeonGeometry'
import { dungeons } from '../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry'
import { AdventureBoss, hit } from '../../src/game/systems/Adventure/Expedition/AdventureBoss'
import { patterns } from '../../src/game/systems/Adventure/Expedition/SanctuaryAttacks'

for (const theme of ['frozen-cathedral','forgotten-forest'] as const) {
    const pattern = patterns[theme]
    for(const [index,attack] of pattern.entries())it(`${attack.name}: aviso salvo, impacto único e interrupção`,()=>{
        const map = new DungeonLayout(16,16,1)
        map.carve(1,1,14,14)
        const nav = new DungeonNavigation(new DungeonGeometry(map))
        const unit = {name:dungeons[theme].boss,scene:{floor:1},x:512,y:512,health:25,maxHealth:100,active:true,
            abilityPower:10,attackDamage:10,getAnimation:()=>undefined,animator:{keyFor:()=>''},calculateDamage:()=>({value:5}),
            setTint:vi.fn(),stopMoving:vi.fn(),idle:vi.fn(),frozen:false}
        const target = {x:536,y:512,active:true,health:100,speed:150,width:32,height:32,originX:.5,originY:.5,canBeTargeted:true,takeDamage:vi.fn()}
        const control = vi.fn()
        const create = ()=>{
            const b=new AdventureBoss(unit as unknown as Creature,new AdventureEncounter('king','host'),[],pattern,nav,control)
            b.center={x:512,y:512}
            return b
        }
        const targets=[target as unknown as Creature]
        const caster=create()
        caster.resume({index,enraged:false,cooldown:0,strike:undefined})
        caster.tick(1,targets)
        expect(caster.enraged).toBe(true)
        expect(caster.strike?.name).toBe(attack.name)
        caster.tick(attack.duration/2,targets)
        const saved=JSON.parse(JSON.stringify(caster.snapshot()))
        const restored=create()
        restored.resume(saved)
        expect(restored.strike).toEqual(caster.strike)
        const s=restored.strike!
        expect(hit(s,target)).toBe(true)
        restored.tick(s.remaining,targets)
        expect(target.takeDamage).toHaveBeenCalledOnce()
        expect(control).toHaveBeenCalledTimes(Number(attack.shape==='circles'))
        const after=create()
        after.resume(restored.snapshot())
        after.tick(1,targets)
        unit.frozen=true
        caster.tick(attack.duration,targets)
        expect(caster.strike).toBeUndefined()
        expect(target.takeDamage).toHaveBeenCalledOnce()
    })
}
