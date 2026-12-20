import { useRef, type ReactNode } from "react"
import { Box, ClickAwayListener, IconButton, Paper, Popper, Portal, Tooltip, Typography } from "@mui/material"
import FocusTrap from "@mui/material/Unstable_TrapFocus"
import { Code } from "@mui/icons-material"
import { debugMenuVersionLabel } from "./debugMenuVersion"

export function DebugMenuPanel({
    open,
    show,
    close,
    children,
    modal = false,
}: {
    open: boolean
    show: () => void
    close: () => void
    children: ReactNode
    modal?: boolean
}) {
    const anchor = useRef<HTMLButtonElement>(null)
    return (
        <ClickAwayListener
            onClickAway={() => {
                if (open) close()
            }}
        >
            <Box sx={{ pointerEvents: "auto" }}>
                <Tooltip title="Debug menu" placement="auto">
                    <IconButton ref={anchor} color="inherit" onClick={show} sx={{ alignSelf: "end" }} size="small" aria-label="Open debug menu">
                        <Code fontSize="small" />
                    </IconButton>
                </Tooltip>
                {modal && open && (
                    <Portal>
                        <Box
                            onClick={close}
                            sx={{
                                position: "fixed",
                                inset: 0,
                                zIndex: (theme) => theme.zIndex.drawer,
                                touchAction: "none",
                                pointerEvents: "auto",
                            }}
                        />
                    </Portal>
                )}
                <Popper
                    open={open}
                    anchorEl={anchor.current}
                    placement="auto"
                    sx={{ pointerEvents: "auto", zIndex: (theme) => theme.zIndex.drawer + 1 }}
                >
                    <FocusTrap open={modal && open}>
                        <Paper
                            role={modal ? "dialog" : undefined}
                            aria-modal={modal || undefined}
                            aria-label={modal ? "Debug menu" : undefined}
                            tabIndex={modal ? -1 : undefined}
                            sx={{
                                display: "flex",
                                flexDirection: "column",
                                maxHeight: "85dvh",
                                overflowY: "auto",
                                gap: 1,
                                padding: 1,
                                width: { xs: 260, sm: 300 },
                            }}
                        >
                            {children}
                            <Typography variant="caption" color="text.secondary" sx={{ alignSelf: "center" }}>
                                {debugMenuVersionLabel}
                            </Typography>
                        </Paper>
                    </FocusTrap>
                </Popper>
            </Box>
        </ClickAwayListener>
    )
}
