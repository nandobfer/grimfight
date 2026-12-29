# S26 · tomada privada r1

Partituras Astra: `../throne-of-damnation.py` (procissão, cordas graves e interlúdio de madeiras), `../lord-of-hell.py` (chamada do Trono em marcha irregular e resposta de cordas) e `../the-fallen-angel.py` (sexta descendente, harpa, celesta, veredito e retorno). O motor Sete Mundos usa VSCO 2 CE e síntese. As outras três matrizes vêm do acervo local do dono. [Hashes e medições](../../../../docs/evidence/gri-261/README.md).

Para reproduzir em diretório novo, fora do repositório, com cache offline completo:

```sh
export PATH="$HOME/.local/bin:$PATH"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
export MUSIC_V3="$HOME/dndicas-maddox/acervo-dnd-105-v3"
export MUSIC_SOURCE="$HOME/grimfight-maddox/gri-261-replay"
pnpm music:generate s26
```

Compare o `S26Blocks.json` da tomada ao de `src/game/systems/Audio/`. Para nova revisão, copie somente o manifesto gerado após conferir medições e hashes. Guarde WAV, banco, MP3 e material de conferência na pasta privada. A geração usa o `uv` offline e o conversor de `imageio-ffmpeg`. A autorização de distribuição e a avaliação artística são individuais.
