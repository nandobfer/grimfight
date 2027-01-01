import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
import {MonsterRegistry} from '../../src/game/creature/monsters/MonsterRegistry'
import {CharacterRegistry} from '../../src/game/creature/CharacterRegistry'
import {PoisonAttack} from '../../src/game/fx/PoisonAttack'
import {RodolfoWaterSplashFx} from '../../src/game/fx/RodolfoWaterSplashFx'
import {poisonVisuals} from '../../src/game/fx/visual/EffectVisualRegistry'
import {WaterOrb} from '../../src/game/objects/Projectile/WaterOrb'
import {PoisonBubble} from '../../src/game/objects/Projectile/PoisonBubble'
import {Dot} from '../../src/game/objects/StatusEffect/Dot'
import {ItemRegistry} from '../../src/game/systems/Items/ItemRegistry'

it.each([5,6])('keeps each pair of d4 together across %i attempts',n=>{
    const {u}=duel()
    u.destinyRolls=n
    const dice=vi.spyOn(Phaser.Math,'Between')
    for(let i=0;i<n;i++)dice.mockReturnValueOnce(i%2?4:1).mockReturnValueOnce(i%2?1:4)
    expect(u.rollDestiny(4,2)).toBe(5)
    dice.mockRestore()
})

it('Prowler’s Claw lands its on-hit strike without applying Lizwan’s basic poison',()=>{
    const {scene,enemy,addPlayer,addEnemy}=duel()
    const lizwan=addPlayer(CharacterRegistry.create('lizwan',scene,'l'))
    const victim=addEnemy(MonsterRegistry.create('skeleton',scene))
    scene.isHydratingSavedRun=true
    lizwan.equipItem(ItemRegistry.create('prowlersclaw',scene))
    scene.isHydratingSavedRun=false
    vi.spyOn(lizwan,'pounceToTarget').mockImplementation((_target,land)=>{
        land?.()
        return ()=>{}
    })
    const contact=vi.spyOn(lizwan,'onHit')
    const hp=enemy.health
    lizwan.emit('kill',victim)
    expect(contact).toHaveBeenCalledWith(enemy)
    expect(enemy.health).toBeLessThan(hp)
    expect([...enemy.statusEffects].some(effect=>effect instanceof Dot)).toBe(false)
})

it.each([10,9])('Lizwan applies poison only on a confirmed hit (roll %i)',roll=>{
    const {scene,u,addEnemy,enemyTeam}=duel()
    Object.assign(enemyTeam,{activeTraits:[]})
    const lizwan=addEnemy(CharacterRegistry.create('lizwan',scene,'l'),32,0)
    lizwan.target=u
    vi.spyOn(u,'rollDestiny').mockReturnValueOnce(roll).mockReturnValue(1)
    const added=vi.fn()
    Object.assign(scene.add,{existing:added})
    const before=u.health
    lizwan.landAttack()
    const dots=[...u.statusEffects].filter(effect=>effect instanceof Dot)
    expect(dots).toHaveLength(roll===10?0:1)
    expect(added.mock.calls.some(([fx])=>fx instanceof PoisonAttack)).toBe(roll!==10)
    const direct=u.health
    scene.combatClock.advance(2000)
    for(const effect of u.statusEffects)effect.update(2000)
    if(roll===10)expect(u.health).toBe(before)
    else expect(u.health).toBeLessThan(direct)
})

for(const name of ['lucio','rodolfo'])it.each(['dodge','parry','skill'])('%s: '+name+' resolves splash once per eligible collision',mode=>{
    const {scene,u,addEnemy,overlaps,enemyTeam}=duel()
    Object.assign(enemyTeam,{activeTraits:[]})
    const owner=addEnemy(CharacterRegistry.create(name,scene,name),32,0)
    owner.target=u
    const roll=vi.spyOn(u,'rollDestiny').mockReturnValueOnce(mode==='dodge'?10:9).mockReturnValue(1)
    const added=vi.fn(),sprites=vi.spyOn(scene.add,'sprite')
    Object.assign(scene.add,{existing:added})
    if(mode!=='skill')owner.landAttack()
    else if(name==='lucio')new PoisonBubble(scene,32,0,owner,'nova').fire(u)
    else new WaterOrb(scene,32,0,owner,{damage:10}).fire(u)
    const {projectile,callback}=overlaps[0]
    callback(projectile,u)
    expect(projectile.active).toBe(false)
    expect(roll).toHaveBeenCalledTimes(mode==='skill'?0:mode==='dodge'?1:2)
    const impacts=name==='lucio'?sprites.mock.calls.filter(c=>c[2]===poisonVisuals.burst.textureKey):
        added.mock.calls.filter(([fx])=>fx instanceof RodolfoWaterSplashFx)
    expect(impacts).toHaveLength(mode==='dodge'?0:1)
})
it.each([true,false])('dodge preserves contact charges and shield, ranged=%s',ranged=>{
    const a=duel(),{u}=a,enemy=ranged?a.addEnemy(MonsterRegistry.create('skeleton_archer',a.scene),32,0):a.enemy
    enemy.target=u
    const bonus=vi.fn(()=>1),hit=vi.fn(),defense=vi.spyOn(u,'rollDestiny').mockReturnValue(10)
    enemy.pendingAttackBonuses.set('armed',bonus);enemy.on('afterAttack',hit);u.on('basic-attack-taken',hit)
    u.shield=20;const mana=u.mana
    enemy.landAttack();if(ranged){expect(defense).not.toHaveBeenCalled();a.resolveProjectiles()}
    expect(defense).toHaveBeenCalledOnce();expect(hit).not.toHaveBeenCalled();expect(bonus).not.toHaveBeenCalled()
    expect(enemy.pendingAttackBonuses.size).toBe(1);expect(u.mana).toBe(mana);expect(u.shield).toBe(20)
})
it('parries before armor and shield; secondary and area damage bypass the rolls',()=>{
    const {enemy,u}=duel();u.armor=20;u.shield=15
    vi.spyOn(enemy,'calculateDamage').mockReturnValue({value:100,crit:true})
    const roll=vi.spyOn(u,'rollDestiny').mockReturnValueOnce(9).mockReturnValueOnce(3)
    enemy.onAttackLand('cold',u);expect(u.shield).toBe(0);expect(u.health).toBeCloseTo(u.maxHealth-41)
    u.takeDamage(1,enemy,'fire');u.takeDamage(2,enemy,'poison',false,false,'Dot');u.takeDamage(3,enemy,'normal',false,true,'Area','basic-attack')
    expect(roll).toHaveBeenCalledTimes(2)
})
