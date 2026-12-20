import React, { useState } from "react"
import { Autocomplete, Box, Button, TextField } from "@mui/material"
import { ItemRegistry } from "../../game/systems/Items/ItemRegistry"

interface DebugFloorProps {
    spawn: (key: string) => void
    keys?: string[]
}

export const DebugItems: React.FC<DebugFloorProps> = (props) => {
    const [itemKey, setItemKey] = useState("")

    const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()

        if (itemKey) props.spawn(itemKey)
    }

    return (
        <form onSubmit={onSubmit}>
            <Box sx={{ gap: 1 }}>
                <Autocomplete
                    options={props.keys ?? ItemRegistry.entries()}
                    getOptionLabel={(key) => (props.keys && key ? ItemRegistry.describe(key).name : key)}
                    filterOptions={
                        props.keys
                            ? (keys, { inputValue }) =>
                                  keys.filter((k) =>
                                      normalize(
                                          k + " " + ItemRegistry.describe(k).name + (k === "archangelstaff" ? " Cajado do Arcanjo" : ""),
                                      ).includes(normalize(inputValue)),
                                  )
                            : undefined
                    }
                    renderInput={(params) => <TextField {...params} label="item" size="small" />}
                    sx={{ flex: 1 }}
                    value={itemKey || null}
                    onChange={(_, value) => setItemKey(value || "")}
                />
                <Button type="submit">spawn</Button>
            </Box>
        </form>
    )
}
const normalize = (s: string) =>
    s
        .normalize("NFD")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
