import { it, expect, vi } from 'vitest'
import { CombatClock } from '../../src/game/systems/CombatClock'
import { AdventureBossEffects } from '../../src/game/systems/Adventure/Expedition/AdventureBossEffects'
import { lanes } from '../../src/game/systems/Adventure/Expedition/SanctuaryAttacks'
import { hit, type Strike } from '../../src/game/systems/Adventure/Expedition/AdventureStrike'
import { clipIce } from '../../src/game/systems/Adventure/Expedition/IceVisibility'
import atlas from '../../public/assets/particles/rig/boss-glacial.json'

vi.mock('phaser',()=>({default:{CANVAS:1}}))
vi.mock('../../src/game/fx/visual/EffectVisualRegistry',()=>({bossVisuals:{'frozen-cathedral':{
    get firstFrame(){return Object.keys(atlas.frames)[0]},textureKey:'fx-boss-glacial',
    atlas:()=>({names:Object.keys(atlas.frames),clip:atlas.clips.play}),
}}}))

it.each(['circles','cone','strip','lanes','regions','spikes'] as const)('%s: máscara, aviso, ruptura e descarte de cada imagem',form=>{
    const clock = new CombatClock()
    const mask={destroy:vi.fn()}
    function graphics(){
        const chain=()=>vi.fn().mockReturnThis()
        return {createGeometryMask:()=>mask, setVisible:chain(),setDepth:chain(),clear:chain(),lineStyle:chain(),fillStyle:chain(),
            arc:chain(),fillCircle:chain(),strokeCircle:chain(),fillTriangle:chain(),strokeTriangle:chain(),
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
    const shape = form==='circles'||form==='spikes'?'circles':form==='cone'?'cone':'strip'
    const warning:Strike={kind:2,shape,spikes:form==='spikes',origin,points:[shape==='strip'?{x:680,y:500}:origin],angle:0,radius:68,length:180,duration:800,remaining:800}
    if(form==='lanes')warning.lanes=lanes(warning,origin,true,true,0)
    if(form==='regions') {
        clipIce(warning,[{x:570,y:490,width:10,height:20}])
        expect(warning.regions!.length).toBeGreaterThan(1)
        expect(hit(warning,{x:610,y:500})).toBe(false)
    }
    effects.tick(0,warning,1)
    const pieces=warning.lanes?.length??warning.regions?.length??1
    expect(stencil.moveTo).toHaveBeenCalledTimes(pieces)
    if(shape!=='cone')expect(stencil.beginPath).toHaveBeenCalledOnce()
    if(shape!=='strip')expect(stencil.arc).toHaveBeenCalledWith(origin.x,origin.y,warning.radius,expect.any(Number),expect.any(Number))
    const path=stencil.moveTo.mock.calls.slice(), edges=stencil.lineTo.mock.calls.slice()
    if (warning.regions) expect(path).toEqual(warning.regions.map(([p])=>[p.x,p.y]))
    const n=images.length
    expect(n).toBeGreaterThanOrEqual(warning.lanes?.length??1)
    for(const image of images)expect(image.setFrame).toHaveBeenCalledWith(Object.keys(atlas.frames)[0])
    effects.tick(0,undefined,1)
    expect(images.every(i=>i.destroy.mock.calls.length===1)).toBe(true)
    effects.resolve({...warning,remaining:0},2)
    expect(stencil.moveTo.mock.calls).toEqual([...path,...path])
    expect(stencil.lineTo.mock.calls).toEqual([...edges,...edges])
    if(shape==='strip')expect(flash.lineTo.mock.calls).toEqual(edges)
    if(form==='spikes')expect(flash.fillTriangle).toHaveBeenCalledTimes(3)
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
