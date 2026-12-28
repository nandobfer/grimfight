# GRI-240 · Progressão e resultados

## Produção local

O pacote `progressao-20` acrescenta 21 MP3 estéreo (673.635 bytes), em sete famílias com três articulações. [Receita e créditos](../../../assets-src/audio/packages/progressao-20/guia.txt) · [SHA-256 de cada WAV e MP3](../../../assets-src/audio/packages/progressao-20/sources.json) · [Amostras, durações e picos](../../../assets-src/audio/packages/progressao-20/conferencia.json).

- `SFX_SOURCE=/home/burgos/grimfight-maddox/sfx-piloto`
- `SFX_VSCO=/home/burgos/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip`
- `SFX_MASTERS=/tmp/opencode/gri240-production/masters` na importação. Matrizes e bancos externos.
- `uv run --offline --no-project`, NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e imageio-ffmpeg 0.8.2. Threads OpenBLAS e OMP limitadas a uma. `PATH=$HOME/.local/bin:$PATH` e `TMPDIR=/tmp/opencode`.
- `pnpm --config.verify-deps-before-run=false audio:generate progressao-20` e `audio:import progressao-20` com a mesma opção: 21/21 em cada operação. A opção evita a reinstalação do diretório de dependências compartilhado. Regeneração em diretório independente com os mesmos 42 hashes e conferência das 12 amostras. Cópia direta dos MP3.
- 44,1 kHz, dois canais, matrizes PCM 24 bits. Medição de duração, sinal, silêncio e pico interpolado em 4×; maior pico registrado: −1,15 dBTP. Medição de borda dos MP3 acima do limiar em `premio-a` (0,02775) e `premio-b` (0,04448). Ambos preservados para escuta.
- V1: árvore Git `957991028fb6a35d62b27a7abce5de3d53b66c50`, manifesto `4b8f89942368e092473fab46b53c9005103a707f`. Os 45 MP3 continuam com os hashes originais, inclusive ouro e `11-relampago-c`, cuja borda já foi sinalizada na S01. A receita piloto ganhou uma guarda de execução para compartilhar o sintetizador sem gerar o piloto ao importar o módulo.

## Verificação

Execuções individuais com `pnpm --config.verify-deps-before-run=false test <arquivo>`:

| Arquivo | Testes aprovados |
|---|---:|
| `__tests__/game-audio/AudioRig.test.ts` | 3 |
| `__tests__/game-audio/ProgressionAudio.test.ts` | 3 |
| `__tests__/game-audio/TowerProgressionAudio.test.ts` | 6 |
| `__tests__/game-audio/AdventureProgressionAudio.test.ts` | 10 |
| `__tests__/game-audio/AudioLifecycle.test.ts` | 19 |
| `__tests__/deployment/analytics.test.ts` | 5 |

O teste de catálogo verifica hashes públicos, variantes e inventário offline. Os testes de cena usam simulações de Phaser, rede e Web Audio. Suíte completa, TypeScript, `pnpm audio:check`, `pnpm check:assets` e distribuição ficaram para o GitHub Actions. Não houve validação multijogador real nem escuta no servidor.

## Revisão 1

Executados individualmente `__tests__/game-audio/AudioLifecycle.test.ts` (23), `__tests__/game-audio/AdventureProgressionAudio.test.ts` (11) e `__tests__/deployment/analytics.test.ts` (5). Os 39 testes passaram.

- Pausa comum: a fonte de vitória iniciada recebe `stop`; com decodificação pendente, nenhuma fonte começa. Na derrota, `terminal` seleciona a morte humana ou `gameOver`, e o diretor preserva só essa voz em `idle` e na pausa da cena.
- Reativação por volume ou contexto com decodificação acima do limite: o primeiro pedido expira e a variante seguinte toca em uma nova ocorrência.
- Cooperativo simulado: voto e resolução do anfitrião publicam os retratos de expedição e economia. O convidado inicia as fontes de convocação, vitória, nível agrupado, conclusão e prêmio. Restaurar a batalha permite a vitória seguinte. Restaurar a vitória registra a supressão sem novas fontes.

## Aceite artístico pendente antes do merge

1. **Debug → Sons:** localizar `progressao-20`, ouvir A/B/C das sete famílias. Comparar início, nível, prêmio e conclusão; depois vitória, perda recuperável e fim. Comparar volumes com ouro, baú, morte e relâmpago V1. Ouvir em especial as extremidades de `premio-a`, `premio-b` e `11-relampago-c` e registrar qualquer clique perceptível.
2. **Em jogo:** na Torre, iniciar, vencer com loot, resgatar, fundir, perder com vidas e perder a última. Na Aventura, evoluir o grupo, cancelar uma votação, entrar no chefe, vencer, receber o prêmio e descer. Conferir o Slime ainda dividido, a retomada silenciosa da vitória e a morte final atravessando a pausa. Em coop, comparar anfitrião silenciado e convidado com som, incluindo reconexão. Repetir com combate denso, velocidades e volumes diferentes, sem música. Registrar modo, família, variante quando conhecida e se o acontecimento foi reconhecível.

Para acompanhar após publicação, comparar `play_summary` por janela de deploy, modo, composição, faixa de FPS e tamanho da amostra. Ver [definições e limites](../../../aicontext/game-audio.md). A escuta do dono é necessária mesmo quando a reprodução é registrada.
