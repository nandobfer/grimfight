import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
import {kiridoCue} from '../../src/game/fx/KiridoFx'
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
