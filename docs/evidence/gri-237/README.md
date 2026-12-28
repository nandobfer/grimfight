# GRI-237 · Combate universal 01

## Produção e distribuição

Receita e [fontes CC0](../../../assets-src/audio/packages/combate-universal-01/guia.txt) em `assets-src/audio/packages/combate-universal-01`. Produção por `pnpm audio:generate combate-universal-01` e `pnpm audio:import combate-universal-01`, com `SFX_SOURCE=~/grimfight-maddox/sfx-piloto`, `SFX_VSCO=~/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip` e `uv` em `~/.local/bin`. Ambiente offline: numpy 2.5.5, scipy 1.18.1, soundfile 0.14.0 e imageio-ffmpeg 0.8.2. Matrizes WAV PCM 24 bits externas ao repositório.

| Inventário | Medição |
|---|---:|
| Preparações / execuções novas | 13 / 11 |
| Contatos normais / críticos | 20 / 20 |
| Defesa, controle, recuperação, ruptura e morte | 12 |
| Novos efeitos / MP3 | 76 / 228 |
| Bytes adicionais de MP3 | 2.078.838 |
| Piloto V1 preservado / total distribuído | 45 / 273 MP3 |
| Duração | 0,18 a 0,95 s |
| Pico interpolado 4× | −6,12 a −4,08 dBTP |
| Início / silêncio final máximos, limiar 0,001 | 5,17 / 229,12 ms |

`measure.py` conferiu as matrizes, canais, frequência (estéreo, 44,1 kHz), duração, sinal, pico e hashes das gravações na produção. A receita verifica os extremos do MP3 e grava as medições individuais em `conferencia.json`. As novas respostas começam no marcador zero; são efeitos de reprodução única. Espada e arco reaproveitam execuções V1. `AudioRig.test.ts` leu os hashes dos dois manifestos, as durações declaradas, tamanhos e URLs versionadas, sem colisões entre arquivos.

## Cobertura e validação local

`CombatAudioProfiles` cobre os dois registros e as formas de Helyna. Saulo e Dranho ficam sem ataque básico convencional. As combinações de corte, perfuração, pancada e magia usam corpo, metal, osso, madeira ou pedra. Os grupos de área e de salva transportam uma ocorrência. O convidado valida vítima, sequência, posição e identificadores de invocação. Um contato no herói recebe prioridade 1 e desloca uma voz comum sob saturação. Na derrota a última morte é promovida a resultado; a transição para idle e a pausa da cena preservam a voz.

Arquivos executados individualmente com `pnpm exec vitest run`:

| Arquivo | Casos aprovados |
|---|---:|
| `__tests__/game-audio/AudioRig.test.ts` | 2 |
| `__tests__/game-audio/PilotCombatAudio.test.ts` | 19 |
| `__tests__/game-audio/AudioLifecycle.test.ts` | 17 |
| `__tests__/deployment/analytics.test.ts` | 6 |

Os testes usam arena controlada, Web Audio simulado e mensagens de réplica locais. A conferência geral de distribuição (`audio:check`, `check:assets`), tipos, suíte completa e build ficam para CI. Sem sessão real de navegador ou multiplayer nesta etapa.

## Revisão adversarial 1

Arquivos reexecutados individualmente: `__tests__/game-audio/PilotCombatAudio.test.ts` (27), `__tests__/game-audio/AudioLifecycle.test.ts` (18) e `__tests__/deployment/analytics.test.ts` (8).

- A réplica aguarda a confirmação da vítima no quadro de visão. A morte de invocação é testada antes e depois da remoção e sem apresentação anterior. O evento terminal exige a mesma invocação e o mesmo mestre nos campos de origem e vítima.
- A salva real de Laherce contra corpo, osso e escudo consome vida e escudo independentemente. Com crítico e absorção na mesma resolução, o diretor inicia uma soltura e uma voz de contato. No mixer simulado, um contato no herói local supera o crítico e a absorção em outros alvos com prioridade 1.
- Banguela preserva dano normal e som de fogo; a absorção substitui o fogo. Edno intercepta a flecha, figura como defensor do evento e deixa o aliado ileso.
- Com quatro contatos já registrados, 70.000 adicionais produzem 4.469 excedentes em lote único ou dividido. O excesso satura em 65.535.

## Revisão adversarial 2

`__tests__/game-audio/PilotCombatAudio.test.ts` (30 testes) e `__tests__/game-audio/AudioLifecycle.test.ts` (19 testes) passaram individualmente.

- Na salva de Laherce, as colisões em passos separados por 160 ms preservaram o dano e iniciaram uma soltura e um contato. No mixer simulado, outro contato comum aos 800 ms, após o fim da voz, continuou agrupado. O acerto posterior no herói iniciou uma voz de prioridade 1.
- A réplica recebeu os quadros 2 e 3 antes da morte sem sprite referente ao quadro 2. Tocou uma vez; duplicata, atraso superior a 200 ms e evento anterior à ressincronização ficaram em silêncio.
- Pelo receptor de pacotes de `AdventureReplication`, o esqueleto de Zairon recrutado produziu um contato com o mestre e a vítima esperados. Removido o vínculo da formação, o novo contato ficou em silêncio.

## Escuta na prévia · pendente de aprovação do dono

1. Em **Debug → Sons**, buscar `combate-universal-01`, comparar A/B/C e repetir. Fechar a aba para ouvir a batalha.
2. Na Torre, comparar espada, machado, adaga e martelo contra corpo, armadura, esqueleto, Ent e pedra. Verificar se o contato coincide com a perda de vida e o número exibido.
3. Ouvir Laherce, Vania, Frank e as formas de Helyna. Conferir a soltura, o voo, o contato, o virote de prata e um ataque interrompido.
4. Comparar bloqueio, absorção total e parcial, crítico, cura direta, periódica e roubo de vida. Observar a saída de uma área anunciada e o fim de teia, raiz e gelo.
5. Repetir com salva, área e combate acelerado. Observar clareza dos avisos e resposta do herói em meio aos grupos.
6. Na Aventura, aproximar, afastar e perder visão da fonte. Conferir direção, invocações e contato no convidado com o anfitrião silenciado.
7. Ouvir morte, divisão de Slime, retorno à vida e derrota. Verificar se o resultado termina uma vez e se a próxima rodada começa em silêncio.

Registrar o parecer sobre timbre, peso, duração, volume e clareza antes de integrar.
