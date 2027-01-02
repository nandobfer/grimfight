import {court} from '../support/serginho'
import {expect,it,vi} from 'vitest'
import {TowerBossPattern,TowerMonsterAbility} from '../../src/game/systems/MonsterAttacks/TowerMonsterAbility'
import {AdventureCompanion} from '../../src/game/systems/Adventure/Party/AdventureCompanion'
import {AdventureEncounter} from '../../src/game/systems/Adventure/AdventureEncounter'
import type {DungeonNavigation} from '../../src/game/systems/Adventure/Dungeon/DungeonNavigation'
import {ForestSpider} from '../../src/game/creature/monsters/ForestSpider'

it('emits one evade for the original web target after Assimilation without replaying the warning',()=>{
    const {scene,m,raise,enemy}=court()
    const spider=raise('forest_spider').unit
    if(!(spider instanceof ForestSpider))throw Error('Aranha ausente')
    const emit=vi.fn()
    Object.assign(scene,{audioDirector:{emit, cancelCue:vi.fn()}})
    spider.target=enemy
    spider.gainMana(spider.maxMana)
    const warning=spider.dungeon.runner.warning!
    const advance=(ms:number)=>{
        scene.combatClock.advance(ms)
        spider.update(0,ms)
    }
    advance(warning.duration/2)
    m.gainMana(m.maxMana)
    expect(spider.active).toBe(false)
    enemy.setPosition(warning.points[0].x+warning.radius+10,warning.points[0].y)
    m.army.form.end()
    expect(spider.casting).toBe(true)
    expect(emit.mock.calls.some(([cue])=>cue==='evade')).toBe(false)
    advance(warning.remaining)
    advance(1)
    expect(emit.mock.calls.filter(([cue])=>cue==='warn-forest_spider')).toHaveLength(1)
    const dodges=emit.mock.calls.filter(([cue])=>cue==='evade')
    expect(dodges).toHaveLength(1)
    expect(dodges[0][2]).toBe(spider)
    expect(dodges[0][4]).toBe(enemy)
})

it('checks the door before selecting a web target and again on impact',()=>{
    const {scene,m,raise,enemy}=court()
    const spider=raise('forest_spider').unit
    spider.setPosition(0,0)
    enemy.setPosition(32,0)
    const door={x:14,y:-20,width:4,height:40}
    const geo=[door]
    const ai=new AdventureCompanion(spider,new AdventureEncounter('test','guest'),{geo} as unknown as DungeonNavigation,1)
    ai.leader=m
    spider.control=ai
    // Exercise the spell's own checks, even when the controller authorizes a cast.
    vi.spyOn(ai,'canCast').mockReturnValue(true)
    spider.target=enemy
    spider.gainMana(spider.maxMana)
    expect(spider.mana).toBe(spider.maxMana)
    const health=enemy.health
    for(const closed of [true,false]){
        geo.length=0
        spider.gainMana(spider.maxMana)
        expect(spider.casting).toBe(true)
        if(closed)geo.push(door)
        scene.combatClock.advance(2000)
        spider.update(0,2000)
        expect(enemy.health<health).toBe(!closed)
        expect(!!enemy.webbed).toBe(!closed)
    }
})

it.each(['lich','glacial_guardian'])('%s casts its named spell without a boss rotation in either mode',species=>{
    const prepare=vi.spyOn(TowerBossPattern.prototype,'prepare')
    const take=vi.spyOn(TowerBossPattern.prototype,'take')
    const start=vi.spyOn(TowerMonsterAbility.prototype,'start')
    try{
        for(const adventure of [false,true]){
            const {m,foe,enemy}=court()
            const boss=foe(species)
            boss.boss=true
            boss.takeDamage(1e6,m,'normal')
            const u=m.army.live[0].unit
            if(adventure)Object.assign(u,{control:{canCast:()=>true}})
            u.target=enemy
            u.gainMana(u.maxMana)
            expect(u.mana).toBe(0)
            expect(start.mock.calls.at(-1)?.[0].strike.name).toBe(u.abilityName)
            start.mockClear()
        }
        expect(prepare).not.toHaveBeenCalled()
        expect(take).not.toHaveBeenCalled()
    }finally{prepare.mockRestore();take.mockRestore();start.mockRestore()}
})
it('binds the necromancer summon to the allied side until its caster dies',()=>{
    const {m,raise,enemy}=court()
    const caster=raise('skeleton_necromancer').unit
    caster.target=enemy
    caster.gainMana(caster.maxMana)
    const helper=m.team.minions.getChildren().find(u=>u.shadowSummoner===caster)
    expect(helper?.master).toBe(m)
    expect(helper?.getEnemyTeam()).toBe(enemy.team)
    caster.takeDamage(1e6,enemy,'normal')
    expect(helper?.active).toBe(false)
})

it('keeps native ranged abilities and targets the hostile group',()=>{
    const {m,raise,enemy}=court()
    const mage=raise('skeleton_cryomancer').unit
    expect(mage.getEnemyTeam()).toBe(enemy.team)
    expect(mage.attackRange).toBeGreaterThan(m.attackRange)
    mage.target=enemy
    mage.gainMana(mage.maxMana)
    expect(mage.mana).toBe(0)
    expect(mage.casting).toBe(true)
})
