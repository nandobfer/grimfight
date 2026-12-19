import { cheeks, glimmer, serpent } from '../parts/nala-serpent.ts'

export const serpentHead = serpent('head', [
    { id: 'cheeks', draw: cheeks },
    { id: 'crown', draw: (t, _, p) => `
        <path d="M-6 0 L-2 -3 L6 0 L-2 3Z" fill="${p.deep}"/>
        <path d="M-5 0 L-2 -2 L5 0 L-2 2Z" fill="${p.acid}" opacity="${glimmer(t)}"/>
        <path d="M-3 0 L-1 -1 L2 0 L-1 1Z" fill="${p.glint}"/>` },
])
