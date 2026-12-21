import { it, expect, vi } from 'vitest'
import { CombatClock } from '../../src/game/systems/CombatClock'
import { AdventureBossEffects } from '../../src/game/systems/Adventure/Expedition/AdventureBossEffects'
import { lanes } from '../../src/game/systems/Adventure/Expedition/SanctuaryAttacks'
import type { Strike } from '../../src/game/systems/Adventure/Expedition/AdventureStrike'
import atlas from '../../public/assets/particles/rig/boss-glacial.json'

vi.mock('phaser',()=>({default:{CANVAS:1}}))
vi.mock('../../src/game/fx/visual/EffectVisualRegistry',()=>({bossVisuals:{'frozen-cathedral':{
    get firstFrame(){return Object.keys(atlas.frames)[0]},textureKey:'fx-boss-glacial',
    atlas:()=>({names:Object.keys(atlas.frames),clip:atlas.clips.play}),
}}}))

it('mantém todas as faixas no mesmo caminho Canvas, reproduz a ruptura e descarta cada imagem',()=>{
    const clock = new CombatClock()
    const mask={destroy:vi.fn()}
    function graphics(){
        const chain=()=>vi.fn().mockReturnThis()
        return {createGeometryMask:()=>mask, setVisible:chain(),setDepth:chain(),clear:chain(),lineStyle:chain(),fillStyle:chain(),
            moveTo:chain(),lineTo:chain(),beginPath:chain(),closePath:chain(),fillPath:chain(),strokePath:chain(),setAlpha:chain(),destroy:vi.fn()}
    }
    const stencil=graphics(),flash=graphics()
    const images:{destroy:ReturnType<typeof vi.fn>;setFrame:ReturnType<typeof vi.fn>}[]=[]
    const scene = {game:{renderer:{type:1}},add:{graphics:vi.fn().mockReturnValueOnce(stencil).mockReturnValue(flash),image(){
        const image={setDepth:vi.fn().mockReturnThis(),setMask:vi.fn().mockReturnThis(),setDisplaySize:vi.fn().mockReturnThis(),setFrame:vi.fn(),destroy:vi.fn()}
        images.push(image)
        return image
    }}}
    const effects = new AdventureBossEffects(scene as unknown as Phaser.Scene,'frozen-cathedral')
    const origin={x:500,y:500}
    const warning:Strike={kind:2,shape:'strip',origin,points:[origin],angle:0,radius:32,length:180,duration:800,remaining:800}
    warning.lanes=lanes(warning,origin,true,true,0)
    effects.tick(0,warning,1)
    expect(stencil.beginPath).toHaveBeenCalledOnce()
    expect(stencil.moveTo).toHaveBeenCalledTimes(warning.lanes.length)
    const n=images.length
    expect(n).toBeGreaterThan(warning.lanes.length)
    effects.tick(0,undefined,1)
    expect(images.every(i=>i.destroy.mock.calls.length===1)).toBe(true)
    effects.resolve({...warning,remaining:0},2)
    effects.tick(0,undefined,2)
    expect(images).toHaveLength(n*2)
    const clip = atlas.clips.play
    const frame=Object.keys(atlas.frames)[Math.ceil(Number(clip.phases[1][1])*clip.count)]
    for(const image of images.slice(n))expect(image.setFrame).toHaveBeenCalledWith(frame)
    while(clock.nowMs<=clip.duration){
        clock.advance(16)
        effects.tick(clock.frameDeltaMs,undefined,2)
    }
    expect(images.every(i=>i.destroy.mock.calls.length===1)).toBe(true)
    effects.destroy()
    for(const resource of [stencil,flash,mask])expect(resource.destroy).toHaveBeenCalledOnce()
})
