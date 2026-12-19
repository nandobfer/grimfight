import { arcane, bloom } from "../parts/arcane.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

export const arcaneMote: FxRigDefinition = {
    ...arcane("arcane-mote", 10, 1433, "#a988ff"),
    layers: [
        bloom(4),
        {
            id: "star",
            rotation: [
                [0, 0],
                [1, 90],
            ],
            draw: (_, random) =>
                `<path transform="rotate(${random() * 90})" fill="#fff" d="M0 -3 1 -1 3 0 1 1 0 3 -1 1 -3 0 -1 -1Z"/>`,
        },
    ],
}
