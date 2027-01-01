import {expect,it} from 'vitest'
import {readFileSync} from 'node:fs'

it('shares all animation frames between forms',()=>{
    const frames=(id:string)=>Object.keys(JSON.parse(readFileSync(`public/assets/spritesheets/characters/${id}-rig.json`,'utf8')).frames).sort()
    const normal=frames('serginho')
    expect(frames('serginho_assimilated')).toEqual(normal)
    for(const action of ['idle','walking','attacking1','attacking2','casting'])expect(normal).toContain(`${action}_down_0`)
})
