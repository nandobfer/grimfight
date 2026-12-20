export const fogSize = 32
// Consecutive rows of a revealed surface often contain identical 32-bit masks.
export function packSurface(k:number,floor:Int32Array,face:Int32Array){
    const row=[k]
    for(const masks of [floor,face])for(let i=k*fogSize;i<(k+1)*fogSize;i++){
        if(row.length>1&&row[row.length-1]===masks[i])row[row.length-2]++
        else row.push(1,masks[i])
    }
    return row
}
export function validPackedSurface(row:number[],cells:number){
    if(!Array.isArray(row)||row.length%2!==1||row.length>1+4*fogSize||!Number.isInteger(row[0])||row[0]<0||row[0]>=cells)return false
    let size=0,seen=0
    for(let i=1;i<row.length;i+=2){
        const run=row[i],bits=row[i+1]
        if(!Number.isInteger(run)||run<=0||(bits|0)!==bits)return false
        size+=run;seen|=bits
    }
    return size===fogSize*2&&seen!==0
}
// Bit 0: first contribution this frame. Bit 1: new discovery.
export function mergeSurface(k: number, src: Int32Array, view: Int32Array, memory?: Int32Array) {
    let before = 0,
        seen = 0,
        added = 0
    for (let i = k * fogSize; i < (k + 1) * fogSize; i++) {
        before |= view[i]
        seen |= src[i]
        view[i] |= src[i]
        if (memory) {
            added |= src[i] & ~memory[i]
            memory[i] |= src[i]
        }
    }
    return (!before && seen ? 1 : 0) | (added ? 2 : 0)
}
export function validSurface(row: unknown, count: number): row is number[] {
    return (
        Array.isArray(row) &&
        row.length === 1 + fogSize * 2 &&
        Number.isInteger(row[0]) &&
        row[0] >= 0 &&
        row[0] < count &&
        Array.from(row).every((n) => Number.isInteger(n) && (n | 0) === n) &&
        row.slice(1).some(Boolean)
    )
}
