import type { FxRigDefinition, FxLayer } from "../../../scripts/fx-rig/compose.ts"

function atlas(name: string, draw: FxLayer["draw"], loop = true): FxRigDefinition {
    return {
        id: "legion-" + name,
        seed: 266,
        width: 64,
        height: 64,
        resolution: 1,
        anchor: { x: 0.5, y: 0.5 },
        orientation: "right",
        palette: { gold: "#ffbf39" },
        defs: () =>
            `<linearGradient id="spirit" x2="0" y2="1"><stop stop-color="#fff8c3"/><stop offset=".6" stop-color="#ffc238"/><stop offset="1" stop-color="#ff8912" stop-opacity=".12"/></linearGradient>`,
        clip: {
            count: 12,
            fps: 24,
            loop,
            phases: [
                ["start", 0],
                ["crest", 0.5],
            ],
        },
        layers: [{ id: "gold", draw }],
    }
}
export const legionEffects = [
    atlas(
        "guard",
        (t, random) => `<g transform="translate(0 ${Math.sin(t * 2 * Math.PI)})" stroke="#ffdf74" stroke-linejoin="round">
    <path d="M-5 -8L-12 13L-7 10L-6 18L-1 10L4 16L7 -6Z" fill="url(#spirit)" opacity=".65"/>
    <path d="M-8 7L-4 15M4 6L7 14" stroke-width="3"/>
    <path d="M-6 -6Q-1 -10 5 -6L7 6H-7Z" fill="#ae6419"/>
    <path d="M-5 -14Q-5 -21 6 -16L5 -13L-4 -12Z" fill="#ffad18" opacity="${0.88 + 0.12 * random()}"/>
    <path d="M-5 -7V-10Q-3 -17 5 -12L6 -10H0L4 -8L3 -5Z" fill="url(#spirit)"/>
    <path d="M-7 -4L-11 1L-4 2" stroke-width="3" fill="none"/>
    <rect x="0" y="-6" width="11" height="17" rx="2" fill="#984615" stroke-width="1.5"/>
    <path d="M1 -3L5 0L10 -3L8 2L6 3L7 7H4L5 3L3 2Z" fill="#fff9b2"/>
    </g>`,
    ),
    atlas(
        "spear",
        (t, random) =>
            `<path d="M-30 0H21" stroke="#febe45" stroke-width="2"/><path d="M-30 0L18 -1L16 -4L30 0L16 4L18 1Z" fill="#fff7ae"/><path d="M-25 -3L23 0L-25 3Z" fill="#fff" opacity="${0.25 - 0.15 * Math.cos(t * 2 * Math.PI) + 0.03 * random()}"/>`,
    ),
    atlas(
        "dust",
        (t, r) => {
            const opacity = t < 0.25 ? 0.65 + 1.4 * t : 1 - (t - 0.25) * 1.2
            return Array.from(
                { length: 24 },
                () =>
                    `<path transform="rotate(${360 * r()}) translate(${(4 + 20 * t) * r()} 0)" d="M0 -1L5 0L0 1Z" fill="#ffe575" opacity="${opacity}"/>`,
            ).join("")
        },
        false,
    ),
    atlas(
        "stun",
        (t, random) =>
            `<ellipse rx="14" ry="4" stroke="#ffc226" fill="none"/>` +
            [0, 1, 2]
                .map(
                    (i) =>
                        `<path transform="translate(${14 * Math.cos(2 * Math.PI * (i / 3 + t))} ${4 * Math.sin(2 * Math.PI * (i / 3 + t))})" d="M0 -5L1 -1L5 0L1 1L0 5L-1 1L-5 0L-1 -1Z" fill="#fff8a8" opacity="${0.85 + 0.15 * random()}"/>`,
                )
                .join(""),
    ),
]
