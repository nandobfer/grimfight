# GRI-241 · Escuta D1 — Grimfight, revisão 1

Base: S01, PR #547, `83de5649`. D1 aprovada pelo dono: “Aprovar revisão 1”. A autorização
de licenciamento e importação (D3) foi registrada no plano aprovado v2.

Partitura original de Astra, 60 compassos. O violoncelo anuncia o motivo
que passa à trompa em 0:19,61. A perseguição em 7/8 (1:02,67) dá lugar ao
oboé e à harpa (1:19,38). Retomada orquestral em 1:58,91 e coda em 2:30,33.
O retorno usa a exposição, preservando a introdução para a primeira entrada.

Produção privada com o motor instrumental Sete Mundos V3 em leitura, síntese
e 169 amostras VSCO 2 CE (Versilian Studios, `VSCO-2-CE-master/LICENSE`,
CC0 1.0 Universal). SHA-256 de `vsco.zip`:
`aa94aaf77fadd5f893654eab905ac3df218c3037a6a2ab6f1b587d4d573bea38`.
Partitura, banco, matrizes, lista de amostras com hashes e cópias de escuta
permanecem fora do Git. Nenhuma música do acervo foi importada.

| Arquivo privado | Quadros estéreo a 44,1 kHz | LUFS-I | dBTP | SHA-256 |
|---|---:|---:|---:|---|
| grimfight.wav (PCM 24 bits) | 7471211 | -18,5 | -5,7 | `126412649dc3e625c3c778eee993cd03cc82ccbaef666ac2627020e7a601b17f` |
| tema.mp3 | 8000411 | -18,4 | -5,6 | `3c37365fb6dbca1f8ca3cc6db579c6d8b03f28ee28343bac93a20ad06d7cb29d` |
| emenda.mp3 | 970200 | -19,8 | -7,9 | `ccadcf1121c3ffce32eccb9b546b988128eb496a4bd8d0bbe50aea98c078a3f8` |

Os MP3 de escuta (256 kbps) incluem 12 s após a volta ao quadro 864733,
com fade apenas no fim da demonstração. Ouvir a emenda em 2:49,42 na
cópia integral ou em 0:10 no recorte. Conferir o fraseado, o contraste
entre seções e se a retomada funciona em repetição.

Conferência executada offline com Python 3.14.4:

```sh
PATH=$HOME/.local/bin:$PATH OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 \
uv run --offline --no-project --with numpy==2.5.5 --with scipy==1.18.1 \
  --with soundfile==0.14.0 --with imageio-ffmpeg==0.8.2 \
  python -B scripts/music-rig/measure.py "$TAKE_DIR"
```

`TAKE_DIR` contém os três arquivos e o relatório de renderização `take.json`.
O renderizador mediu intensidade e pico com `ebur128` do imageio-ffmpeg.
O verificador confirmou os hashes, formato, duração, sinal finito, ausência
de blocos inteiros silenciosos e margem de pico interpolado a 4×. O salto
linear de 0,00208 na emenda da matriz ficou abaixo do percentil 99,9 das
diferenças locais.

## D2 · escuta em jogo pendente

Matrizes e 39 blocos regenerados offline byte a byte pelo [Music Rig](../../music-rig.md),
sem depender do acervo de melodias. Saídas importadas da pasta privada
`~/grimfight-maddox/gri-241-r1`, repetição independente em `gri-241-replay`.
As medições abaixo usam o sinal dos MP3 estéreo de 192 kbps após remoção das margens.

| r1 | segundos | bytes | LUFS-I | dBTP | salto máximo interno / retorno |
|---|---:|---:|---:|---:|---:|
| Grimfight | 169,415 | 4394558 | -18,7 | -5,7 | 0,02029 / 0,00647 |
| The Gathering | 122,512 | 3169224 | -18,8 | -5,7 | 0,03376 / 0,07017 |

Sem saturação ou janela muda de 100 ms. No retorno de The Gathering, o salto
supera o percentil 99,9 local (0,05852); os passos vizinhos também são
acentuados. Preservada a gravação para conferir por ouvido em 2:02,51.

Na prévia ouvir menu → Jogar → arena → personagens → lobby → menu, repetir
com convite, ajustar o volume, interromper o foco e retornar da partida.
Comparar os loops em Debug → Sons, confirmar equilíbrio, passagem entre
faixas e ausência de estalo. Sem navegador local, escuta, decodificação Web
Audio efetiva e teste da distribuição instalada ficam pendentes.

## Validação local

Após integrar S02 e S18 (`c96eb4d3`), `pnpm music:check` confirmou os
39 MP3. O manifesto de execução fica sob `src/`, pois o contexto Docker
exclui `assets-src/`. `pnpm test` passou em 76 casos nos arquivos abaixo
(usado `--config.verify-deps-before-run=false` para reaproveitar dependências):

- `__tests__/game-audio/MusicPlayer.test.ts`
- `__tests__/game-audio/MusicCatalog.test.ts`
- `__tests__/game-audio/MusicDirector.test.ts`
- `__tests__/game-audio/AudioSession.test.ts`
- `__tests__/game-audio/AudioLifecycle.test.ts`
- `__tests__/game-audio/AudioRig.test.ts`
- `__tests__/pwa/Worker.test.ts`
- `__tests__/pwa/MusicPackage.test.ts`
- `__tests__/deployment/analytics.test.ts`
- `__tests__/desktop/ContentUpdate.test.ts`

Suíte completa, TypeScript, build e inventários público e `dist` reservados
ao GitHub Actions. D2 ainda é condição para integração definitiva.

## Revisão 1 · F1–F6

Reexportação offline a partir dos WAV de `~/grimfight-maddox/gri-241-replay`,
com saída em `f3/music`. Só `grimfight-03.mp3` e `grimfight-04.mp3` mudaram.
O retorno continua no quadro 864733; o corte seguinte passou ao quadro
1049766. A nova janela é de 4,196 s. Tamanho total e medições da tabela
permaneceram iguais. `pnpm music:check` verificou 39 blocos.

`pnpm test` passou em 17 casos nesses quatro arquivos:

- `__tests__/game-audio/MusicDirector.test.ts`: retomada após falha durante a faixa.
- `__tests__/game-audio/MusicPlayer.test.ts`: primeira passagem e retorno a 4 Mbit/s
  com 150 ms adicionais simulados por bloco, troca de loop e cancelamento pendente.
- `__tests__/pwa/Worker.test.ts`: duas versões compartilhando cota, recusa de gravação,
  pedido duplicado com pausa e atribuição das falhas em duas janelas simuladas.
- `__tests__/pwa/MusicPackage.test.ts`: estado compartilhado e métrica exclusiva da origem.
