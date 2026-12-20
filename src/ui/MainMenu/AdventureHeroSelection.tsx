import { useState } from "react"
import { Button, Stack, Typography } from "@mui/material"
import { CharacterRegistry } from "../../game/creature/CharacterRegistry"
import { pilots, training, type Pilot } from "../../game/systems/Adventure/AdventureTypes"
import { renderDescription } from "../../game/tools/TokenizedText"
import { CharacterAvatar } from "../CharacterSheet/CharacterAvatar"

const style = { maximus: "Corpo a corpo · Defesa", laherce: "À distância · Arco", megumin: "À distância · Magia" }
import { DungeonSettings } from "../Adventure/DungeonSettings"
import type { Config } from "../../game/systems/Adventure/Dungeon/DungeonGenerator"
export function AdventureHeroSelection({ start, back }: { start: (hero: Pilot, config: Config) => void; back: () => void }) {
    const [chosen, select] = useState<Pilot>("maximus")
    const kit = CharacterRegistry.definition(chosen)
    return (
        <Stack spacing={2} alignItems="center" textAlign="center" width="100%">
            <Typography variant="h5">Escolha seu herói</Typography>
            <Stack direction="row" spacing={1} width="100%">
                {pilots.map((hero) => (
                    <Button
                        key={hero}
                        aria-pressed={hero === chosen}
                        onClick={() => select(hero)}
                        variant="outlined"
                        sx={{
                            flex: 1,
                            flexDirection: "column",
                            gap: 1,
                            py: 2,
                            color: "white",
                            borderColor: hero === chosen ? "#f8be55" : "#60484c",
                            bgcolor: hero === chosen ? "#65341466" : "#130d18",
                        }}
                    >
                        <CharacterAvatar name={hero} size={88} />
                        {hero[0].toUpperCase() + hero.slice(1)} · Nv. {training.level}
                        <Typography variant="caption">{style[hero]}</Typography>
                        <Typography color="warning.light">{CharacterRegistry.definition(hero).profile.abilityName}</Typography>
                    </Button>
                ))}
            </Stack>
            <Typography component="div">{renderDescription(kit.describe(training.level))}</Typography>
            <Typography>Use WASD ou as setas para se mover. Mire com o mouse para atacar automaticamente.</Typography>
            <Typography>De perto, pressione E ou clique na porta para abrir.</Typography>
            <DungeonSettings apply={(config) => start(chosen, config)} />
            <Button onClick={back}>Voltar</Button>
        </Stack>
    )
}
