import { gravity, ribbons, infall } from "../parts/gravity.ts"
import { bloom } from "../parts/arcane.ts"
export const spiral = gravity("gravity-spiral", 120, [bloom(58), { id: "arms", draw: (t) => ribbons(t, 6, 56) }, infall(52, 50)], 16)
