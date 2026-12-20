import type { ItemRig } from "../rig/types.ts"

export const healthpotion: ItemRig = {
    category: "completed",
    parts: [
        {
            svg: `
<defs>
 <radialGradient id="ruby" cx="32%" cy="24%" r="78%"><stop stop-color="#ff9481"/><stop offset=".38" stop-color="#ff173e"/><stop offset=".8" stop-color="#b80032"/><stop offset="1" stop-color="#520025"/></radialGradient>
 <linearGradient id="brass"><stop stop-color="#733320"/><stop offset=".25" stop-color="#ffffbe"/><stop offset=".58" stop-color="#ed9a3e"/><stop offset="1" stop-color="#7a341e"/></linearGradient>
</defs>
<path fill="#b56a39" stroke="#301328" stroke-width="3" d="M38 14Q50 10 62 14L59 30H41Z"/>
<path fill="#ffd593" d="M39 14Q49 10 61 14Q53 18 39 14"/>
<path fill="#52325b" stroke="#e9e2ff" stroke-width="3" d="M40 26H60V36C92 47 86 87 50 87S8 47 40 36Z"/>
<path fill="url(#ruby)" stroke="#ff7c92" stroke-width="2" d="M25 51C37 44 58 58 75 50C85 91 14 93 25 51Z"/>
<path fill="url(#brass)" stroke="#482131" stroke-width="2" d="M34 23Q50 19 66 23V32Q50 36 34 32Z"/>
<path fill="#ffffec" d="M46 51H54V60H63V68H54V77H46V68H37V60H46Z"/>
<path fill="none" stroke="#fff" stroke-linecap="round" stroke-width="4" d="M29 48Q33 43 40 41M26 57L26 59"/>
<path fill="none" stroke="#ffbfc9" stroke-linecap="round" stroke-width="2" d="M71 69Q67 77 59 79"/>`,
        },
    ],
}
