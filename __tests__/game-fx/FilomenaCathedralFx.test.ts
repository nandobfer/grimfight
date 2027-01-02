import {expect,it,vi} from "vitest"
import {nest} from "../support/filomena"
import {FilomenaCathedralFx} from "../../src/game/fx/FilomenaCathedralFx"
import {forms} from "../../src/game/creature/classes/filomena/FilomenaRules"
import * as quality from "../../src/game/systems/Graphics/SceneGraphics"
import {GRAPHICS_PROFILES} from "../../src/game/systems/Graphics/GraphicsQuality"

function layer(){
    return {clear:vi.fn().mockReturnThis(),setDepth:vi.fn().mockReturnThis(),lineStyle:vi.fn().mockReturnThis(),
        lineBetween:vi.fn().mockReturnThis(),strokePoints:vi.fn().mockReturnThis(),setAlpha:vi.fn(),
        fillStyle:vi.fn().mockReturnThis(),fillCircle:vi.fn(),destroy:vi.fn()}
}
it("tece até os cantos, mantém o piso ancorado, reduz reflexos e dissolve",()=>{
    const {scene,u}=nest()
    scene.arenaBounds={left:-40,top:-50,right:640,bottom:380}
    const layers:ReturnType<typeof layer>[]=[]
    Object.assign(scene.add,{graphics:()=>{const g=layer();layers.push(g);return g}})
    const rng=vi.spyOn(Math,"random")
    const fx=new FilomenaCathedralFx(scene,{x:u.x,y:u.y})
    const [warp,weft,shine]=layers,duration=forms[3].web
    fx.draw(duration,true)
    expect(weft.strokePoints).not.toHaveBeenCalled()
    fx.draw(duration-600,true)
    expect(warp.lineBetween.mock.calls.some(c=>c[2]===640&&c[3]===380)).toBe(true)
    expect(weft.strokePoints).toHaveBeenCalled()
    warp.clear.mockClear()
    weft.clear.mockClear()
    shine.fillCircle.mockClear()
    u.x+=100
    fx.draw(duration-700,true)
    expect(warp.clear).not.toHaveBeenCalled()
    expect(weft.clear).not.toHaveBeenCalled()
    const high=shine.fillCircle.mock.calls.length
    shine.fillCircle.mockClear()
    vi.spyOn(quality,"graphicsProfileOf").mockReturnValue(GRAPHICS_PROFILES.low)
    fx.draw(duration-800,true)
    expect(shine.fillCircle.mock.calls.length).toBeLessThan(high)
    expect(shine.fillCircle).toHaveBeenCalled()
    fx.draw(50,true)
    expect(weft.setAlpha).toHaveBeenLastCalledWith(0)
    fx.draw(0,true)
    expect(warp.setAlpha).toHaveBeenLastCalledWith(0)
    expect(rng).not.toHaveBeenCalled()
    fx.destroy()
    for(const g of layers)expect(g.destroy).toHaveBeenCalledOnce()
    expect(layers).toHaveLength(3)
})
