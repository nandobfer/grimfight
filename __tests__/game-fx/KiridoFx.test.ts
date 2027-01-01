import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
import {isBladeSprite,kiridoCue} from '../../src/game/fx/KiridoFx'
import {kiridoVisuals} from '../../src/game/fx/visual/EffectVisualRegistry'
it('plays all six non-looping clips without moving the fighter or drawing combat RNG',()=>{
    const {u,scene,enemy}=duel(),pos=[u.x,u.y],roll=vi.spyOn(Phaser.Math,'Between')
    const add=vi.spyOn(scene.add,'sprite')
    for(const [key,v] of Object.entries(kiridoVisuals)){
        expect(v.atlas(scene.textures).clip.loop).toBe(false)
        kiridoCue(u,key as keyof typeof kiridoVisuals,enemy,key.endsWith('parry')?40:0)
        expect(add.mock.calls.some(c=>c[2]===v.textureKey)).toBe(true)
    }
    expect(roll).not.toHaveBeenCalled();roll.mockRestore()
    expect([u.x,u.y]).toEqual(pos);u.emit('died');expect(scene.events.listenerCount('postupdate')).toBe(0)
})
it('restores the actor after completion, replacement or interruption of a blade transition',()=>{
    const {u,scene}=duel()
    u.setAlpha(.8)
    const sprites=vi.spyOn(scene.add,'sprite')
    for(const end of ['animationcomplete','died','shutdown']){
        kiridoCue(u,'awakening')
        const draw=sprites.mock.results.at(-1)!.value
        expect(draw.alpha).toBe(.8)
        expect(u.alpha).toBe(0)
        kiridoCue(u,'sheathe')
        const sheathe=sprites.mock.results.at(-1)!.value
        expect(draw.active).toBe(false)
        expect(sheathe.alpha).toBe(.8)
        expect(u.alpha).toBe(0)
        if(end==='animationcomplete')sheathe.emit(end)
        else if(end==='died')u.emit(end)
        else scene.events.emit(end)
        expect(u.alpha).toBe(.8)
        expect(scene.events.listenerCount('postupdate')).toBe(0)
    }
    for(const result of sprites.mock.results)expect(isBladeSprite(result.value)).toBe(true)
})
