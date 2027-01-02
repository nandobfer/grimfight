import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
import {composition} from '../../src/game/systems/Adventure/Party/AdventureTraits'
import {AdventureController} from '../../src/game/systems/Adventure/AdventureController'
import {AdventureEncounter} from '../../src/game/systems/Adventure/AdventureEncounter'
import {characterDetails} from '../../src/game/systems/Adventure/AdventureCharacterPresentation'
it('activates only Swift and Destiny and updates the published character sheet',()=>{
    const {u}=duel(),traits=composition(['kirido','iago','sorita','rodolfo','edno','vania','serginho','filomena']).filter(t=>t.comp.includes('kirido'))
    expect(traits.map(t=>t.name).sort()).toEqual(['Destiny','Swift'])
    const destiny=traits.find(t=>t.name==='Destiny')!
    const normal=characterDetails(u)
    destiny.applyModifier(u);expect(characterDetails(u).destinyRolls).toBe(7)
    expect(characterDetails(u).description).not.toBe(normal.description)
    destiny.cleanup(u);expect(characterDetails(u).description).toBe(normal.description)
})
it('checks line of sight again between the two impacts',()=>{
    const {u,tick,enemy}=duel(),encounter=new AdventureEncounter('arena','p1')
    encounter.submit({encounterId:'arena',playerId:'p1',sequence:1,moveX:0,moveY:0,aimX:1,aimY:0})
    const walls:{x:number;y:number;width:number;height:number}[]=[]
    const control=new AdventureController(u,encounter,walls)
    u.control=control
    control.prepare({x:-100,y:-100,width:200,height:200},'kirido',true)
    expect(control.validFollowUp(enemy)).toBe(true)
    const hit=vi.spyOn(enemy,'takeDamage')
    u.restoreDual(3000);u.startAttack();tick(5);expect(hit).toHaveBeenCalledOnce()
    walls.push({x:14,y:-30,width:4,height:60});tick(7)
    expect(hit).toHaveBeenCalledOnce()
})
