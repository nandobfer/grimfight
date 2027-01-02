import {court} from '../support/serginho'
import {expect,it,vi} from 'vitest'
import {Grid} from '../../src/game/tools/Grid'
import {PlayerTeam} from '../../src/game/creature/character/PlayerTeam'
import {CharacterRegistry} from '../../src/game/creature/CharacterRegistry'
import {ItemRegistry} from '../../src/game/systems/Items/ItemRegistry'
import {cellToCenter,worldToCell} from '../../src/game/creature/character/BoardPlacement'
import {duration} from '../../src/game/creature/classes/serginho/ShadowRules'
import {Game} from '../../src/game/scenes/Game'

it('keeps the last extraction and rise playing through deferred victory and floor cleanup',()=>{
    const {scene,m,enemy,flushTimers}=court()
    const before=scene.floor
    const clips:Phaser.GameObjects.Sprite[]=[]
    const round=new Set<Phaser.GameObjects.Sprite>()
    Object.assign(scene,{
        onFloorDefeated:Game.prototype.onFloorDefeated,
        isDebugSessionActive:()=>true,buildFloor:vi.fn(),saveProgress:vi.fn(),
        perRoundFx:{add:(s:Phaser.GameObjects.Sprite)=>round.add(s),clear:()=>round.forEach(s=>s.destroy())},
    })
    Object.assign(scene.playerTeam,{grantFloorReward:vi.fn()})
    const exists=scene.textures.exists.bind(scene.textures)
    Object.assign(scene.textures,{exists:(key:string)=>/^fx-serginho-(extract|rise)$/.test(key)||exists(key)})
    const sprite=scene.add.sprite.bind(scene.add)
    Object.assign(scene.add,{sprite:(x:number,y:number,key:string,frame:string)=>{
        const s=sprite(x,y,key,frame)
        if(/^fx-serginho-(extract|rise)$/.test(key))clips.push(s)
        return s
    }})
    enemy.takeDamage(1e6,m,'normal')
    expect(clips).toHaveLength(2)
    const destroyed=vi.fn()
    for(const s of clips)s.once('destroy',destroyed)
    flushTimers()
    expect(scene.floor).toBe(before+1)
    expect(m.army.guard).toHaveLength(1)
    expect(destroyed).not.toHaveBeenCalled()
    for(const s of clips)s.emit('animationcomplete')
    expect(destroyed).toHaveBeenCalledTimes(2)
})

it.each([2,3])('drops a tavern hero on a guard with %i preparation cells',cols=>{
    const {scene,foe,m}=court()
    const victim=foe()
    victim.equipItem(ItemRegistry.create('deathblade',scene))
    victim.takeDamage(1e6,m,'normal',false,true,'basic')
    const guard=m.army.live[0].data
    m.army.finish()
    scene.state='idle'
    const g={left:0,top:0,cellW:32,cellH:32,cols,rows:2,allowedRowStart:1}
    Object.assign(scene.grid,{scene,geometry:()=>g,worldToCell:(x:number,y:number)=>worldToCell(g,x,y)})
    const team=new PlayerTeam(scene,true)
    Object.assign(scene,{playerTeam:team})
    vi.spyOn(team,'saveAndEmit').mockImplementation(()=>{})
    vi.spyOn(team.bench,'save').mockImplementation(()=>{})
    vi.spyOn(team,'maxBoardWith').mockReturnValue(2)
    m.boardX=16;m.boardY=48
    team.add(m)
    const shadow=m.army.field.get(guard.id)!.unit
    const p={x:shadow.boardX,y:shadow.boardY}
    const dto=CharacterRegistry.create('arthas',scene,'guest').getDto()
    team.bench.characters.push(dto)
    expect(Grid.prototype.planCharacterDrop.call(scene.grid,dto,p.x,p.y,true).plan.kind).not.toBe('reject')
    expect(team.settleBenchGhost(dto.id,{
        cancelled:false,overShopkeeper:()=>false,
        plan:()=>Grid.prototype.planCharacterDrop.call(scene.grid,dto,p.x,p.y,true),
        cellCenter:c=>cellToCenter(g,c),
    })).toBe('entered')
    expect(team.getById(dto.id)).toMatchObject({boardX:p.x,boardY:p.y})
    expect(team.bench.characters).toHaveLength(0)
    expect(m.army.guard[0]).toBe(guard)
    if(cols===2){
        expect(m.army.field.size).toBe(0)
        m.army.deploy(true)
    }else expect(guard.position).toEqual({col:2,row:1})
    const moved=m.army.field.get(guard.id)!.unit
    expect(moved.active).toBe(true)
    expect([...moved.items].map(i=>i.key)).toEqual(['deathblade'])
})

it.each([false,true])('casts between consecutive attacks without new kills (previous guard: %s)',guard=>{
    const {m,scene,enemy,raise,playAnimation,lastPlay,roll}=court()
    const id=guard?raise().data.id:undefined
    m.army.finish()
    scene.state='idle'
    Object.assign(scene.grid,{geometry:()=>({left:0,top:0,cellW:32,cellH:32,cols:3,rows:2,allowedRowStart:1})})
    m.boardX=48;m.boardY=48
    scene.playerTeam.reset()
    m.army.deploy(true)
    scene.state='fighting'
    const s=id?m.army.field.get(id):undefined
    if(guard)expect(s?.unit.active).toBe(true)
    if(s){
        s.unit.teleportTo(75,65)
        s.unit.health=7
    }
    m.teleportTo(0,0)
    m.target=enemy
    let casts=0
    m.on('cast',()=>casts++)
    m.mana=m.maxMana-m.manaPerAttack
    m.update(0,0)
    expect(m.attacking).toBe(true)
    playAnimation(m)
    expect(m.mana).toBe(m.maxMana)
    expect(casts).toBe(0)
    m.update(1,0)
    expect(casts).toBe(1)
    expect(m.mana).toBe(0)
    expect(lastPlay(m)).toContain('casting')
    expect(m.army.live).toHaveLength(0)
    expect(m.army.field.size).toBe(Number(guard))
    if(s)expect(s.absorbed).toBe(true)
    const clip=lastPlay(m)
    m.target=undefined
    m.update(2,0)
    expect(lastPlay(m)).toBe(clip)
    expect(roll).toHaveBeenCalledTimes(Number(guard))
    playAnimation(m)
    m.target=enemy
    m.landAttack()
    enemy.target=m
    enemy.landAttack()
    expect(m.mana).toBe(0)
    m.teleportTo(230,120)
    scene.combatClock.advance(duration)
    m.update(duration,16)
    expect(m.army.form.bonus).toBeUndefined()
    expect(m.mana).toBe(0)
    expect(casts).toBe(1)
    if(s){
        expect(m.army.live).toEqual([s])
        expect([s.unit.x,s.unit.y,s.unit.health]).toEqual([75,65,7])
    }
    m.onHit(enemy)
    expect(m.mana).toBe(m.manaPerAttack)
})
it('keeps mana through preparation and never starts a cast from a lethal hit',()=>{
    const {m,scene,enemy}=court()
    scene.state='idle'
    m.gainMana(m.maxMana)
    expect(m.mana).toBe(m.maxMana)
    expect(m.army.form.occurrence).toBe(0)
    scene.state='fighting'
    m.mana=m.maxMana-m.manaOnHit
    m.takeDamage(1e6,enemy,'normal')
    expect(m.active).toBe(false)
    expect(m.castAbility()).toBe(false)
    expect(m.casting).toBe(false)
    expect(m.army.form.occurrence).toBe(0)
})

it('records the last kill before the team is reset',()=>{
    const {m,enemy}=court()
    enemy.takeDamage(1e7,m,'normal')
    expect(m.army.candidates).toHaveLength(1)
    m.army.finish()
    expect(m.army.guard).toHaveLength(1)
    expect(m.army.field.size).toBe(0)
})
