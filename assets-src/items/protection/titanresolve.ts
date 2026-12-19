import { crest, helmetShell, visor } from '../rig/headgear.ts'
import { mechanicalPlate } from '../rig/firearms.ts'
import { at } from '../rig/hands.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x:49, y:50, angle:6 }
export const titanresolve: ItemRig = { category:'completed', parts:[
    {...pose, svg:helmetShell(31,25,32,9,'steel') +
        mechanicalPlate('M-33 -21Q-27 -52 2 -41L17 -28 7 -17Q-6 -35 -33 -21Z','ruby',[]) +
        at(0,-15,0,crest(27,11,-13,'gold')) +
        mechanicalPlate('M-29 -2 L-7 5 15 12 32 4 30 33 15 41 -22 28Z','steel',[[-19,15]]) +
        `<path fill="#101124" d="M15 12L32 4 30 33 15 41Z M-9 12L-4 15 -3 30 -8 27Z M1 16L6 19 8 34 3 31Z"/>` +
        mechanicalPlate('M-34 -12L9 -6 34 -14 35 -5 14 5 -29 -3Z','gold',[]) +
        at(-16,-3,0,visor(31,11,7,'#ff5400')) + at(15,4,0,visor(19,10,-10,'#ff4600')) +
        mechanicalPlate('M3 -22L15 -29 19 5 14 21 9 2Z','silver',[])},
    {...pose, svg:energyArc('M-12 1L9 6 M19 7L30 0','#ff4700',6) + gleam(-20,-14,7)},
] }
