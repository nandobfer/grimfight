import type { Relief } from '../../../scripts/arena-rig/normals.ts'

export const lairRelief: Relief = (key,x,y,a) => {
    const edge = Math.min(x,y,1-x,1-y)
    const grain = Math.abs(Math.sin(18*x+5*y)+Math.cos(13*y-4*x))
    const ribs = key.startsWith('door') ? Math.cos(8*Math.PI*x) : grain
    return a * (Math.min(.6, edge*7) + .16*ribs)
}
