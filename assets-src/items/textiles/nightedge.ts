import { at } from '../rig/hands.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import { panel, fold, hem, hood } from '../rig/textiles.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = {x:50,y:49,angle:-6}
const teeth = 'M-38 8L-21 2 -29 24 -9 11 -13 42 8 22 9 36 30 8 40 12'
export const nightedge: ItemRig = {category:'completed',parts:[
    {...pose,svg:panel(`${teeth} L28 -22 10 -12 -11 -16 -31 -10Z`, 'url(#obsidian)', 'M-18 -8L22 -12 -12 39 -2 11Z') +
        at(19,-12,0,fold(-8,44,6,8,'#a36cff','#34105e')) +
        hem(teeth,'#b571ff',4) + at(-6,-18,0,hood(19,21)) +
        panel('M-30 -13Q-6 7 33 -21L25 -4Q5 0 -2 14Z','url(#amethyst)','M-27 -11L-2 13 20 -10Q-3 3 -27 -11')},
    {...pose,svg:energyArc('M-10 38L8 17 10 27 24 6','#981aff',3)+gleam(0,5,6)},
]}
