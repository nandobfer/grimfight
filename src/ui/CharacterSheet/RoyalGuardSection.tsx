import {Box,Typography} from '@mui/material'
import type {ShadowArmy} from '../../game/creature/classes/serginho/ShadowArmy'
import {CharacterItems} from './CharacterItems'

export function RoyalGuardSection({army}:{army:ShadowArmy}){
    const {units,count,limit,absorbed,assimilation}=army.view()
    return <Box sx={{flexDirection:'column',maxHeight:175,overflowY:'auto',pointerEvents:'auto'}}>
        <Typography variant="subtitle2">Guarda Real: {count}/{limit} · Em campo: {army.live.length} · Absorvidas: {absorbed}</Typography>
        {assimilation&&<Typography variant="caption" color="primary">{assimilation}</Typography>}
        {units.map((s,i)=><Box key={s.id} ref={(el:HTMLElement|null)=>{if(el&&s.id===army.inspected)el.scrollIntoView({block:'nearest'})}} sx={{flexDirection:'column',borderTop:1,borderColor:'divider',bgcolor:army.inspected===s.id?'action.selected':undefined}}>
            <Typography variant="caption" color="primary">#{s.order} {s.species.replaceAll('_',' ')} · {s.quality}{s.boss?' ♛ Chefe':''} · {i<count?'Guarda':'Candidata'} · {s.state}</Typography>
            <Typography variant="caption">{s.ability} · PV {Math.round(s.hp)} · AD {Math.round(s.ad)} · AP {Math.round(s.ap)}</Typography>
            {army.field.has(s.id)?<CharacterItems items={[...army.field.get(s.id)!.unit.items]}/>:<Typography variant="caption">{s.equipment.map(item=>typeof item==='string'?item:item.trait).join(', ')}</Typography>}
        </Box>)}
    </Box>
}
