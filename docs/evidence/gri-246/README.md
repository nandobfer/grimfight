# GRI-246 · Veneno, alquimia e criaturas

Base `8f5536a3`, com S02 `036e947c`. Pacote autoral `veneno-alquimia-07`: 22 famílias, três articulações por família. A V1, ouro, relâmpago, combate universal e música permanecem intactos. Não foram usadas as revisões 02 ou 03.

## Produção

`PATH=$HOME/.local/bin:$PATH`, `TMPDIR=/tmp/opencode`, `UV_CACHE_DIR=/tmp/opencode/gri246-uv` (cópia de cache local), `SFX_SOURCE=$HOME/grimfight-maddox/sfx-piloto`, `SFX_VSCO=$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip`. `uv run --offline --no-project` com NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e imageio-ffmpeg 0.8.2. Conversor do ImageIO. O pnpm usou `--config.verify-deps-before-run=false` para preservar as dependências locais.

`pnpm audio:generate veneno-alquimia-07` produziu 66/66 em cada pasta externa `/tmp/opencode/grim-veneno-alquimia-07-{NNz6Mu,76emi9}`. `SFX_POISON` apontou para a primeira em `pnpm audio:import veneno-alquimia-07` (66/66). Os dois manifestos coincidiram nas duas gerações:

| Arquivo | SHA-256 |
|---|---|
| [Pares WAV/MP3](../../../assets-src/audio/packages/veneno-alquimia-07/sources.json) | `641f616049cfb75aa845e21e7ea4b8867df0f5ebb47033676410bbfd223d3271` |
| [Amostras CC0, sementes, duração, tamanho, dBTP, silêncio e emendas](../../../assets-src/audio/packages/veneno-alquimia-07/conferencia.json) | `c0605b15dace6e407d7f94fb31b668348b46c57555c0b877775c78b6ddb3cf06` |

O primeiro ensaio de `venom` e `flaskBurst` encontrou diferenças de comprimento após decodificação. A duração das duas receitas novas foi revista antes da exportação final. Os pares finais passaram na medição estrita de estéreo, 44,1 kHz, matriz PCM 24 bits, duração, extremos, pico e continuidade dos loops. Nenhum alerta de borda no pacote final. [Créditos](../../../assets-src/audio/packages/veneno-alquimia-07/guia.txt).

## Escuta do dono · pendente antes do merge

1. Em **Debug → Sons**, procure o pacote e use **Comparar**. Alterne `venom` e `catalysis` (líquido curto e reação aguda); compare `bubbleShot` com `novaCast` e `bubblePop`.
2. Em Maricuri, identifique o arremesso, a reação no chão e o vidro rompendo, primeiro no pequeno e depois no grande. Na Aventura, feche uma porta durante o voo e confira a ruptura no pouso corrigido.
3. Repita A, B e C individualmente. De olhos fechados, contraste ar grave (`trailGas`), bolhas finas (`acidGas`), película (`novaFlow`), escamas (`snakeFlow`) e patas (`swarm`). Ouça a emenda em cada repetição.
4. Na Torre, combine os seis heróis, acelere, pause e retome. Procure salvas, eclosões e Novas reconhecíveis com contatos esparsos e escute alertas e mortes por cima das massas. Observe o fim do gás após a morte de Saulo e a retomada do enxame na reanimação de Antonio.
5. Na Aventura, acompanhe um aliado e ajuste o volume de combate. Compare direção e distância, ocultação e retorno após salvar. Registre problemas por herói, fase e variante.

## Validação e leitura posterior

Prova de agrupamento: ao remover da expiração a consulta aos membros em voo, o cenário de mordida seguida por absorção iniciou duas vozes e falhou. Com a consulta restaurada, o contato comum continua representado pela primeira voz. O teste de salvas também verifica a remoção de ouvintes após o fim da rodada.

Testes individuais em `__tests__/game-audio/`: `PoisonAudioCatalog`, `PoisonAbilityAudio`, `PoisonAudioLayers`, `AdventurePoisonAudio`, `PilotCombatAudio`, `AudioRig`; em `__tests__/deployment/`: `PoisonAudioAnalytics`. A arena compara venenos e dano da Nova com e sem áudio. O teste de contato tardio mantém a identidade entre mordida e absorção; o pool cheio cede espaço à vítima local (prioridade 1). A réplica simulada recebe o índice da vítima mesmo com o anfitrião mudo. Suíte completa, TypeScript, `audio:check` geral e `check:assets` ficam para CI. Escuta e partidas reais não foram executadas no servidor.

Em `play_summary`, use `Σ audio_poison_played / Σ audio_poison_eligible` quando houver denominador, por período de deploy, modo, solo/cooperativo, faixa de FPS e tamanho de amostra. `grouped` conta contatos representados em conjunto; `dropped` conta recusas e expulsões por capacidade. `samples` e `fps` da família acompanham intervalos com atividade medida, até 12 amostras de cinco segundos ativos por janela. Excedentes vão para `audioOverflow`. Não inferir composição individual de heróis desses agregados. Desktop, sessões incompletas, offline, DNT e bloqueadores limitam a análise. A retenção segue a fonte existente. Início técnico de voz não confirma audibilidade nem aprovação artística.
