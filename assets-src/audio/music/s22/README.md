# S22 · Fontes para escuta privada

As partituras `before-the-battle.py`, `the-endless-tower.py`, `ascension.py` e `the-last-breath.py` são originais de Astra. O motor lê VSCO 2 CE (CC0) e usa síntese. `scripts/music-rig/tower.py` verifica o catálogo `library.json` do Sete Mundos V3, os tamanhos e SHA-256 dos MP3 entregues e os SHA-256 das matrizes `masters/` antes da exportação.

| Obra | Arquivo em `entrega/` | Bytes | SHA-256 da matriz WAV |
|---|---|---:|---|
| Aço e Sangue | `v3-12-aco-e-sangue.mp3` | 9096610 | `4ac9319f62e8e32c1e7a97e4695a585f7e689e8aaaca44135619b5f87955a277` |
| Até o Último Homem | `v3-13-ate-o-ultimo-homem.mp3` | 9064852 | `88606f81f3fc1f3c64f7d49b973a26f3ef1e4b8e95c7bf8f0dd32f305d0768a9` |

O exportador lê os WAVs estéreo de 44,1 kHz e codifica blocos MP3 de 192 kbit/s com margens de decodificação. Os MP3 de referência permanecem intactos. O jogo usa apenas os blocos. [Reprodução offline e limites de distribuição](../../../../docs/evidence/gri-252/README.md).
