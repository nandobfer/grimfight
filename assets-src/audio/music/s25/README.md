# S25 · Sete Mundos V3

Fonte privada: Dndicas, acervo Sete Mundos V3. `scripts/music-rig/s25.py` fixa os títulos, arquivos e SHA-256 de MP3 e WAV. O manifesto `src/game/systems/Audio/S25Blocks.json` registra procedência, duração, matriz, loop, margens e hashes dos blocos. As cinco gravações aguardam autorização individual de uso e atribuição no Grim Fight. A aprovação interna do acervo para Aquilo que Desperta não concede licença para o jogo.

Use uma pasta de saída inexistente fora do projeto. A receita comum exige o ZIP VSCO verificado; a S25 usa diretamente as matrizes prontas.

```sh
export PATH="$HOME/.local/bin:$PATH"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
export MUSIC_V3="$HOME/dndicas-maddox/acervo-dnd-105-v3"
export MUSIC_SOURCE="$HOME/grimfight-maddox/gri-260-nova-tomada"
pnpm music:generate s25
```

O Music Rig fixa as versões e usa `uv` offline. Compare o manifesto gerado antes de substituir o JSON técnico. Mantenha `music/*.mp3` e as remontagens WAV na pasta privada. Para a conferência em duas tomadas, passe suas pastas em `MUSIC_PRIVATE_S25` e `MUSIC_REPLAY_S25` ao teste `S25MusicCatalog.test.ts`.

`pnpm music:import s25` recusa o conjunto sem liberação. Após A1 e A2, registre termos e créditos por gravação, revise a compatibilidade com a licença de distribuição, atualize `licensed` no catálogo e confira o inventário e os testes de exclusão. Só as entradas liberadas participam da importação e de `musicPaths`. Não publique o acervo.
