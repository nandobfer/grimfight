import { ButtonBase, Typography } from "@mui/material"
import { versionRuntimeAsset } from "../../game/creature/visual/runtimeAssetUrl"
import { previewPath } from "../../game/systems/Arena/ArenaCanvas"
import type { ArenaSizeId } from "../../game/systems/Arena/ArenaDefinition"
import type { ArenaTheme } from "../../game/systems/Arena/ArenaTheme"

export function ArenaCard({ theme, size, play }: { theme: ArenaTheme; size: ArenaSizeId; play: () => void }) {
    return <ButtonBase onClick={play} sx={{ flexDirection:"column", border: "1px solid #624436", borderRadius:2,
        bgcolor:"#09070b", color:"#ffebca", transition:"border-color .15s", "&:hover":{borderColor:"#ffce74", bgcolor:"#291713"} }}>
        <img alt="" src={versionRuntimeAsset(`/assets/${previewPath(theme.id, size)}`)}
            style={{ width:"100%", height:"clamp(125px, 22dvh, 232px)", objectFit:"contain", borderRadius:8 }} />
        <Typography component="span" sx={{ fontSize:{xs:13,sm:15}, fontWeight:600, py:0.75, px:0.5 }}>{theme.label}</Typography>
    </ButtonBase>
}
