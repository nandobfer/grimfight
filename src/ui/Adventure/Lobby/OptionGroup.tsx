import { Box, ButtonBase, type SxProps, type Theme } from "@mui/material"
import type { ReactNode } from "react"
import { useRovingFocus } from "./useRovingFocus"

export type Option<T extends string> = { id: T; label: ReactNode; disabled?: boolean }

export const optionSx = (selected: boolean) => ({
    minHeight: 44,
    px: 1.5,
    borderRadius: 1.5,
    border: "1px solid",
    borderColor: selected ? "#f8be55" : "#60484c",
    bgcolor: selected ? "#65341466" : "#130d18",
    color: selected ? "#ffe3ad" : "#f3e5d8",
    fontWeight: selected ? 700 : 500,
    fontSize: 14,
    transition: "border-color .15s, background-color .15s",
    "&:hover": { borderColor: "#ffce74" },
    "&.Mui-focusVisible": { outline: "2px solid #ffce74", outlineOffset: 2 },
    "&.Mui-disabled": { opacity: 0.5 },
})

/** Pressed-button group (sizes, dungeons, filters) with a single keyboard entry point. */
export function OptionGroup<T extends string>({
    label,
    options,
    value,
    onChange,
    sx,
    itemSx,
}: {
    label: string
    options: readonly Option<T>[]
    value: T
    onChange: (id: T) => void
    sx?: SxProps<Theme>
    itemSx?: Partial<ReturnType<typeof optionSx>> & Record<string, unknown>
}) {
    const roving = useRovingFocus(options.map((o) => ({ selected: o.id === value, disabled: !!o.disabled })))
    return (
        <Box role="group" aria-label={label} sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", ...sx }}>
            {options.map((o, i) => (
                <ButtonBase
                    key={o.id}
                    {...roving(i)}
                    aria-pressed={o.id === value}
                    disabled={o.disabled}
                    onClick={() => onChange(o.id)}
                    sx={{ ...optionSx(o.id === value), ...itemSx }}
                >
                    {o.label}
                </ButtonBase>
            ))}
        </Box>
    )
}
