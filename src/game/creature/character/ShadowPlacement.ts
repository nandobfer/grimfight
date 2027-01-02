import {cellKey,confirmedCell,occupiedCells,playerCellOrder,type BoardGeometry,type PlacementUnit} from './BoardPlacement'
import type {RoyalShadow} from '../classes/serginho/RoyalGuard'

export function shadowPlacement(g:BoardGeometry,units:PlacementUnit[],owner:PlacementUnit,guard:RoyalShadow[]){
    const center=confirmedCell(g,owner.boardX,owner.boardY)
    if(!center)return
    const occupied=occupiedCells(g,units)
    const distance=(c:typeof center)=>(center.row-c.row)**2+(center.col-c.col)**2
    const cells=new Map(playerCellOrder(g).filter(c=>!occupied.has(cellKey(c))).sort((a,b)=>distance(a)-distance(b)).map(c=>[cellKey(c),c]))
    for(const s of guard) if(s.position&&!cells.delete(cellKey(s.position)))s.position=undefined
    const free=cells.values()
    for(const s of guard) s.position??=free.next().value
}
