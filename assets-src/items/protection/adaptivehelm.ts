import { helmetLamella, helmetShell, visor } from '../rig/headgear.ts'
import { mechanicalPlate } from '../rig/firearms.ts'
import { at } from '../rig/hands.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x:50, y:50, angle:-12 }
export const adaptivehelm: ItemRig = { category:'completed', parts:[
    {...pose, svg:helmetShell(23,26,39,7,'steel') +
        mechanicalPlate('M-12 9L38 9 27 41 8 25 -26 22Z','obsidian',[]) +
        `<path fill="#ab83ff" d="M6 14L36 9 28 37 24 19 15 21Z"/>` +
        at(-6,-6,0,visor(48,17,2,'#9a00ff')) +
        at(39,-6,0,helmetLamella(54,13,21,'amethyst')) +
        at(9,-7,0,helmetLamella(45,12,19,'steel')) +
        at(4,9,0,helmetLamella(46,10,16,'amethyst')) +
        at(0,23,0,helmetLamella(38,9,9,'obsidian')) +
        mechanicalPlate('M-8 -17L12 -10 3 26 -10 32 -4 9 -16 -2Z','amethyst',[[-3,-4]])},
    {...pose,svg:energyArc('M12 1L37 -1 31 6','#bc28ff',5) + gleam(13,-15,6)},
] }
