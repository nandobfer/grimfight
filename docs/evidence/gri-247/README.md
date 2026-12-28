# GRI-247 · Armas e técnicas físicas

## Produção

[Pacote e receita](../../../assets-src/audio/packages/tecnicas-fisicas-08/) · [instruções de regeneração](../../audio-rig.md). Astra, revisão 01. A receita verifica onze amostras de Kenney e Versilian Studios contra o piloto V1 e combina gravações CC0, síntese, ruído filtrado e reflexões estéreo.

- `PATH=$HOME/.local/bin:$PATH`, `TMPDIR=/tmp/opencode`, `UV_CACHE_DIR=/tmp/opencode/gri247-uv` (cópia local isolada de `gri246-uv`; o cache padrão estava vazio).
- `SFX_SOURCE=$HOME/grimfight-maddox/sfx-piloto`, `SFX_VSCO=$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip`.
- `pnpm audio:generate tecnicas-fisicas-08` em duas pastas independentes (`grim-tecnicas-fisicas-08-6Se8Ur` e `grim-tecnicas-fisicas-08-VhYKHM`). `uv run --offline --no-project`, NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0, imageio-ffmpeg 0.8.2. `pnpm audio:import tecnicas-fisicas-08` com `SFX_PHYSICAL` apontando para a primeira pasta. Nos comandos pnpm usei `--config.verify-deps-before-run=false` para evitar a reinstalação automática das dependências compartilhadas.
- SHA-256 idênticos nas duas gerações: `sources.json` (87 WAV e 87 MP3) `eaa4195cdce90e4fd58e6657387fe7da3d60d1a7120567b471258c84a9cbd57a`; `conferencia.json` `c08c030631d2ca0af676cc7321787ed3aa34f4ada86098781b5aad52db4187a0`.
- 29 efeitos × 3 tomadas. 1.303.116 bytes, 59,31 segundos a 44,1 kHz estéreo. MP3 copiados sem recodificação. Bancos e matrizes PCM de 24 bits externos. Os 45 MP3 do piloto continuam com os hashes da V1.
- Pico máximo −4,31 dBTP; zero amostras saturadas. Silêncios máximos de 6,24 ms no início e 20,95 ms no fim. Maior amplitude absoluta nas bordas: 0,00735. Sem alerta de borda na medição estrita.
- Os 30 loops passaram no critério do rig que compara a emenda decodificada com as diferenças entre amostras do próprio trecho. Na escuta, priorizar `frostRush` A/B/C e `silverFlight` A/C: as diferenças de amplitude na emenda foram 0,126267 / 0,086111 / 0,067155 e 0,072992 / 0,177431. As tomadas originais foram preservadas. A medição sozinha não determina se a emenda é audível.

## Validação local

Cada linha corresponde a uma execução individual de `pnpm exec vitest run <arquivo>`.

| Arquivo | Passaram | Cobertura |
| --- | ---: | --- |
| `__tests__/game-audio/PhysicalHeroAudio.test.ts` | 12 | Armas e sete técnicas, fases, restauração, interrupções, troca de alvo e saída administrativa |
| `__tests__/game-audio/PhysicalHeroAudioLifecycle.test.ts` | 5 | Movimento, pausa, volume, descarte, atraso, variantes e prioridade |
| `__tests__/game-audio/PhysicalHeroAudioReplication.test.ts` | 2 | Publicação com reprodução suspensa, vítima, sequência, visibilidade, vínculo e ressincronização |
| `__tests__/game-audio/PilotCombatAudio.test.ts` | 35 | Contatos, defesas, besta comum, prata e regressões do combate |
| `__tests__/game-audio/AudioRig.test.ts` | 8 | Hashes, duração, emendas, variantes e inventário offline |
| `__tests__/deployment/analytics.test.ts` | 13 | Agregação, exclusões, limites e fechamento |

Na réplica simulada, `rukiaCut` viajou do ator 0 à vítima 1 e recebeu prioridade 1 no receptor quando a vítima era local. O teste do mixer ocupou todas as vozes de combate antes do contato local `cleaveCut`; a voz prioritária entrou. A simulação não utiliza sessões WebRTC reais nem gera tráfego de telemetria.

Suíte completa, TypeScript do jogo, build, `pnpm audio:check` e `pnpm check:assets` ficaram fora da execução local por regra da mesa. No fluxo `ci-cd.yml` consultado, o PR roda os testes em quatro partes e Chromium; a imagem é construída na `main` fora do PR. Não encontrei etapas explícitas para o TypeScript do jogo ou as duas checagens gerais de assets. Sem push ou execução remota nesta etapa.

## Revisão 1

Execuções individuais atualizadas em `__tests__/game-audio/`: `PhysicalHeroAudio.test.ts` (16/16), `PhysicalHeroAudioLifecycle.test.ts` (6/6) e `PhysicalHeroAudioReplication.test.ts` (3/3).

Os testes específicos simulam perda de quadros por mais de quatro intervalos de estado com a conexão aberta, três orbes para duas vozes, cancelamento durante a decodificação, tentativa de contato de uma investida anterior e pausa após dano confirmado. A posição de `silverWall` acompanha `WallContact.impact` no FX, na reprodução local e na ação publicada. O cenário de Rukia avança o relógio até depois da chegada, com e sem congelamento, e observa vida, FX e áudio.

## Revisão 2 · Prata na porta fechada

`__tests__/game-audio/PhysicalHeroAudioReplication.test.ts` reproduziu a falha antes da correção: nenhuma ação publicada para a face exposta. O cenário usa `wallContact`, `DungeonGeometry` e `DungeonVisibility` nos dois sentidos da mesma porta. Para `silverWall`, a primeira obstrução pode coincidir com o fim do raio. O anfitrião publica o ponto exato e ambos os lados iniciam a voz. A face oposta continua bloqueada, assim como o contato comum na borda. Os quatro testes do arquivo passaram após a correção.

## Escuta pendente do dono antes do merge

1. Abra **Debug → Sons**, pesquise `tecnicas-fisicas-08` e compare A/B/C. Repita os loops sinalizados acima.
2. Compare o arco de Laherce, a besta de Vania e a prata. Em combate, troque de alvo e compare impacto em criatura, pedra e escudo.
3. Observe a partida e a chegada de Mordred em lados opostos. Compare com o avanço e o retorno de Rukia, inclusive após congelamento.
4. Ouça o machado de Grok antes da fúria, durante a pulsação e após recuperar vida.
5. Compare a onda de Clover atravessando o grupo até a parede com o tornado de Iago nos dois sentidos.
6. Teste Chichi nas três posições. Observe a troca de aliado, o cancelamento de um orbe e a saída do clone com outro orbe em voo.
7. Repita em grupo com música e ambiente, acelere a Torre e compare o panorama da Aventura solo e cooperativa. Confira pausa, retomada, mudança de andar e retorno ao menu.

A integração com a GRI-248 (S09) na `main`, que também usava `actions-7` com outro formato, passou o protocolo combinado para `actions-8`.

A GRI-246 (S07), integrada depois, também usava `actions-8` com outro formato. O protocolo combinado é `actions-9`.

A GRI-249 (S10), integrada depois, também usava `actions-9` com outro formato. O protocolo combinado é `actions-10`.

A GRI-255 (S14), integrada depois, mudou o formato das ações partindo de `actions-9`. O protocolo combinado é `actions-11`.

As entregas GRI-251, GRI-254 e GRI-256, integradas depois, chegaram a `actions-11` com outro formato. O protocolo combinado é `actions-12`.
