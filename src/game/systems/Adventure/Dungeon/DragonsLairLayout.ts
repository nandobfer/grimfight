/** Keep the central 5x5 clear for treasure and both axes of the gate formation. */
export function rock(x:number,y:number,room:number,boss:boolean) {
    const a=Math.abs(x), b=Math.abs(y)
    if (boss) return a+b>=7 || (a===3 && b===3)
    if (Math.min(a,b)<2) return false
    const ridge=Number(x>0) ^ Number(y>0) ^ (room&1)
    return ridge ? a+b>=6 : a===3 && b===2
}

export function galleryOffset(i:number,mid:number,room:number) {
    const d=Math.abs(i-mid)
    // The two-tile neck spans [-1,0]; both tiles must overlap the bend.
    return d>=2 && d<=3+room%2 ? -1 : 0
}
