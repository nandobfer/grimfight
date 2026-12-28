# GRI-243 · Bestiário 04

Base `c96eb4d3`, com combate universal `036e947c` e comércio. **Escuta do dono pendente.** Esta entrega deixa o material disponível para a prévia. A integração depende do parecer artístico.

## Produção offline

```sh
export PATH="$HOME/.local/bin:$PATH"
export TMPDIR=/tmp/opencode
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:import bestiario-04
pnpm audio:generate bestiario-04
```

`scripts/audio-rig/rig.ts` usou `uv run --offline --no-project` com numpy 2.5.5, scipy 1.18.1, soundfile 0.14.0 e imageio-ffmpeg 0.8.2. A [receita](../../../assets-src/audio/packages/bestiario-04/forja.py) verifica as 16 amostras CC0 de Kenney e VSCO contra o piloto V1 antes da composição. Créditos e licenças em `guia.txt`. Nenhuma revisão 02/03 entrou na produção.

As camadas de gravação, ruído filtrado, ressonância, envoltória e panorama usam sementes por efeito e variante. Matrizes externas em WAV PCM 24 bits, estéreo, 44,1 kHz. O conversor do imageio-ffmpeg gerou MP3 a 160 kb/s, copiados sem recodificação. A primeira tentativa detectou divergência de comprimento decodificado em `plateWard`; foram ajustadas as durações novas de `plateWard`, `fallFlesh` e `pumpkinBlast` antes da importação final. Nenhum original de referência foi corrigido.

| Medição | Resultado |
|---|---:|
| Efeitos × variantes | 40 × 3 |
| MP3 distribuídos | 120, total de 1.277.916 bytes |
| Maior pico interpolado | −4,38 dBTP |
| Maior espera até o início acima de 0,001 de amplitude | 5,44 ms |
| Maior cauda abaixo do mesmo limiar | 234,69 ms |
| Segunda geração | 120 pares WAV/MP3 com SHA-256 reproduzido |

A importação em `/tmp/opencode/grim-audio-rdDnuq/masters` e a regeneração em `/tmp/opencode/grim-audio-o6jCki/masters` passaram pela conferência de pares e `measure.py`. Os diretórios são temporários. Consulte [medições e fontes](../../../assets-src/audio/packages/bestiario-04/conferencia.json) e [hashes](../../../assets-src/audio/packages/bestiario-04/sources.json). Os testes conferiram os 45 MP3 V1, 228 de combate universal, 87 de comércio e 120 novos pelo catálogo, inclusive a presença em `runtimePaths` da distribuição offline. Não houve abertura dos aplicativos instalados.

## Mapa de escuta

No menu **Debug → Sons**, busque a espécie ou `bestiario-04`. Compare A/B/C, repita e interrompa. Para ouvir a partida, saia da aba. Mantenha o mesmo volume de combate ao comparar com a S02.

| Espécie | Movimento e ataque | Habilidade | Morte |
|---|---|---|---|
| Skeleton | `stepBone`, garra | `boneSlam` | `crumble` |
| Armored Skeleton | `stepPlate`, espada | `plateWard`, absorção e ruptura universais | `fallPlate` |
| Skeleton Archer | `stepWood`, `boneBow` | `piercingShot`, `piercingHit` | `crumble` |
| Skeleton Assassin | `stepShade`, adaga | `shadeDash`, `shadeHit` | `crumble` |
| Skeleton Necromancer | `stepBone`, `darkBolt` | `raiseBones` | `fallSpirit` |
| Skeleton Drainer | `stepBone`, `darkBolt` | `soulLink`, `soulSip`, `soulReturn` | `fallSpirit` |
| Skeleton Pyromancer | `stepBone`, `emberBolt` | `pumpkinFuse`, `pumpkinBlast` | `fallSpirit` |
| Skeleton Cryomancer | `stepIce`, `iceCast` | `snowWarning`, `snowBlast` | `fallSpirit` |
| Zombie | `stepFlesh`, garra ou mordida | `rotBite`, cura universal | `fallFlesh` |
| Slime | `stepGel`, `gelStrike` | `gelBloom`, `gelSplit` | `fallGel` |
| Demonic | `stepAsh`, `hellBolt` | `hellVolley` | `fallAsh` |

1. Compare arqueiro, blindado e Slime sem olhar o tabuleiro. Ouça corda, placas e deformação. Compare `gelHit` e `gelCrit` com os contatos de osso, metal e carne. Compare `ashHit` com o contato orgânico da S02.
2. Na Torre, provoque a divisão por dano e por Ooze Bloom. Conte uma separação ascendente por divisão, mesmo com dois respingos. Compare cura sem divisão e dissolução descendente ao morrer.
3. Compare os quatro conjuradores em combate. Interrompa o vínculo e a Nevasca com congelamento. Confira o centro do aviso, a execução sem vítimas, o pavio e a detonação. Compare ataque simples e rajada do Demonic.
4. Em grupo, confira se ainda ouve o ataque do jogador e os alertas. Na Aventura, mude direção, distância e campo de visão. Confira a saída de combate, pausa, retomada, volume de interface e ausência de resíduos.
5. Registrar na mesa o efeito, variante, contexto e ajuste pedido. Parecer artístico: **aguardando prévia**.

## Verificação local

Arquivos executados individualmente com `pnpm exec vitest run <caminho>`:

| Caminho | Testes aprovados |
|---|---:|
| `__tests__/game-audio/BestiaryAudio.test.ts` | 20 |
| `__tests__/game-audio/BestiaryLifecycle.test.ts` | 2 |
| `__tests__/game-audio/AdventureBestiaryAudio.test.ts` | 6 |
| `__tests__/game-audio/AudioRig.test.ts` | 6 |
| `__tests__/game-audio/PilotCombatAudio.test.ts` | 35 |
| `__tests__/game-audio/AudioLifecycle.test.ts` | 40 |
| `__tests__/deployment/analytics.test.ts` | 10 |

Os testes exercitam combatentes com Phaser simulado, Web Audio e rede locais. A verificação de prazo preserva a confirmação de morte quando o quadro da invocação se perde e o registro de visibilidade ainda é válido. A simulação de entidades adicionais parte dos índices de transporte. A escuta em dispositivos e sessões reais permanece pendente.

Suíte completa, TypeScript do projeto, build, `pnpm audio:check` e `pnpm check:assets` ficaram para validação externa. Na base examinada, `ci-cd.yml` executa Vitest em partes e `desktop.yml` inclui build e TypeScript do desktop. Não identifiquei etapas explícitas para os dois comandos de inventário ou TypeScript geral. Nenhum resultado remoto foi presumido.

Na revisão 1, foram reexecutados individualmente `AdventureBestiaryAudio`, `PilotCombatAudio` e `AudioLifecycle`. Os casos cobrem a morte na derrota com buffer pronto ou pendente, o prazo do primeiro quadro posterior ao perdido, a remoção da invocação com o mestre visível e o cancelamento independente de conjurações agrupadas.

Na revisão 2, os testes reproduziram as duas falhas antes da correção. `PilotCombatAudio` confirmou uma única voz local de derrota quando o quadro integral chegou com a morte ainda na fila. `AudioLifecycle` conferiu o panorama e o ganho pelo centro da Nevasca restante após cancelamento durante a decodificação, além do silêncio quando a vítima restante ficou oculta. Os dois arquivos passaram individualmente.

Na revisão 3, `PilotCombatAudio` reproduziu a derrota sem aviso com a fragmentação do esqueleto de Zairon ainda ativa após 150 ms e a morte do herói na fila. Após a correção, apenas a confirmação de derrota recebe prioridade de resultado. `AudioLifecycle` verificou também que uma invocação com som `death` ou `crumble` preserva a voz já iniciada do herói. Ambos os arquivos passaram individualmente.

Na abertura do PR, a `main` com as entregas S19, S03 e S21 foi integrada por merge, preservando as entradas dos dois lados. A contagem acima é a da implementação. Depois do merge passaram, entre outros: `BestiaryAudio` 20, `BestiaryLifecycle` 2, `AdventureBestiaryAudio` 6, `AudioRig` 7, `PilotCombatAudio` 37, `AudioLifecycle` 50 e `analytics` 14.

Na integração da S20, o aviso de derrota da réplica passou a ser escolhido por `terminal`, como no jogo solo: a morte recente de um herói é reaproveitada; sem ela, toca `gameOver`. O quadro final apenas protege da limpeza a voz de morte ainda tocando.

## Operação `audio / bestiario`

Com o canal habilitado e os filtros de coleta satisfeitos, pedidos sem mixer ou com contexto suspenso contam como solicitações e descartes. O encontro permanece elegível. Uma expulsão por orçamento soma um descarte à família da voz removida e mantém o início já registrado. Fim natural e parada voluntária de voz iniciada apenas liberam a vaga. Por isso, inícios e descartes podem incluir a mesma voz.

Em cada janela de deploy, dividir a soma de `audio_best_signed` pela de `audio_best_eligible`. A primeira voz específica iniciada resolve a cobertura positiva uma vez. Encontros sem assinatura são resolvidos no encerramento. A Torre usa a rodada; a Aventura associa os membros ao grupo, guardas e metades à origem e integrantes do chefe ao combate dele. Passos de patrulha sem alvo contam para atividade, sem abrir encontros. Uma invocação aliada sem alvo usa o último grupo conhecido quando disponível, aproximação que pode afetar a atribuição em lutas sobrepostas.

Dividir `audio_best_dropped` e `audio_best_grouped` por `audio_best_requests` para ler descarte e agrupamento. `audio_best_played` conta inícios efetivos. `audio_best_peak` registra o máximo simultâneo observado na janela. Ler a distribuição de `audio_best_fps` junto de `audio_best_samples`. Verificar saturação em `audioOverflow`. Sem denominador suficiente, deixar a estimativa em aberto.

O envio segue os filtros, janelas e retenção de `play_summary`. As chaves de encontro permanecem na memória da cena. Desktop, offline, bloqueadores, DNT e partidas fora da telemetria limitam a amostra. Nenhum tráfego artificial foi enviado. Logs de entrega de arquivos não comprovam reprodução nem qualidade artística.
