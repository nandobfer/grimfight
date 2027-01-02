import '../support/serginho'
import {expect,it} from 'vitest'
import {shadowVisuals} from '../../src/game/fx/visual/EffectVisualRegistry'
import {existsSync} from 'node:fs'

it('exports and registers every shadow clip',()=>{
    expect(shadowVisuals.size).toBe(10)
    for(const name of shadowVisuals.keys())for(const ext of ['png','json'])
        expect(existsSync(`public/assets/particles/rig/serginho-${name}.${ext}`)).toBe(true)
})
