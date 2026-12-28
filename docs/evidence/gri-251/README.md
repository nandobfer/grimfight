# GRI-251 · Itens, artefatos e aprimoramentos em ação

Base `44f2745f`. [Catálogo](../../../src/game/systems/Audio/ArtifactAudioCatalog.ts) e [receita, créditos, hashes e medições](../../../assets-src/audio/packages/artefatos-12/).

## Escuta de aceite

1. Em **Debug → Sons**, pesquise `artefatos-12`. Compare A/B/C de Colossal Hydra, Echo Tempest e Bonus Health. Use **Ouvir fases** e **Parar**. Saia da aba para voltar ao áudio da partida.
2. Na Torre, compare um ataque sem e com Titanic Hydra contra uma fileira. O contato básico deve permanecer distinguível do corte grave de cobre. O cone inteiro deve produzir um corte por ativação.
3. Conjure com Luden’s Tempest sobre um grupo. Ouça a ruptura de vidro no alvo central e a dissipação de mana. Sem alvo válido a explosão fica muda.
4. Acompanhe o crescimento de Titan's Resolve e a ascensão do Talisman. Confira se um recálculo de atributos preserva o silêncio.
5. Escolha Bonus Health numa oferta válida. Confira o aumento de vidas e o motivo ascendente no canal Interface. Reabrir uma oferta não deve tocar a concessão.
6. Repita com música, ataques, proteções e várias cópias. Avalie a clareza do ataque, dos avisos e das passivas. Confira a direção dos sons na Aventura e a interrupção da investida de Prowler.
7. Encerre um combate com o cone ou a explosão e inicie outra rodada imediatamente. O golpe final deve soar junto ao desfecho e terminar antes da nova luta.

**Pendente:** escuta do dono na prévia para aprovar a integração. Os testes com mixer simulado não avaliam timbre, volume percebido ou sincronismo audiovisual em hardware real.

## Cobertura

A classificação é comparada aos registros ativos pelos testes. Torre e Aventura usam as mesmas regras quando a peça está disponível. Cada chave audível tem variantes próprias. As escolhas de aprimoramento pertencem à Torre.

| Chaves | Confirmação |
| --- | --- |
| `titanichydra`, `ludenstempest`, `unendingdespair` | Uma assinatura por conjunto atingido: vértice do cone, alvo original da explosão, portador do escudo rompido. |
| `lichbane`, `goldcollector`, `witsend` | Descarga de carga, execução e drenagem no contato. O retorno de Wit's End integra o mesmo som. |
| `prowlersclaw`, `clawArrival` | Arranque cancelável e contato validado, vinculados à mesma investida. |
| `talismanofascension`, `manazane`, `dawncore`, `innervatinglocket` | Ascensão, início da recuperação de mana, chegada ao piso por conjuração e cura positiva. |
| `bloodthirster`, `sterak`, `crownguard`, `protectorsvow`, `steadfastheart` | Escudo efetivamente acrescido por limiar, início ou reação. |
| `nightedge`, `titanresolve`, `thiefsgloves` | Fumaça, crescimento máximo e conjunto temporário novo. |
| `bramblevest`, `ionicspark`, `nashor`, `voidstaff` | Espinhos, retaliação a conjuração, contato mágico e transferência efetiva de mana. |
| `redbuff`, `morello`, `sunfire` | Ignição inicial; renovar e pulsar ficam silenciosos. |
| `hextechgunblade`, `dragonclaw`, `spiritvisage` | Cura positiva de aliado ou regeneração do portador. |
| `bonushealth`, `item`, `anvil`, `colossus` | Vidas, concessão do conjunto, oferta e crescimento com unidade na frente. O resgate continua na S20. |

Silêncios intencionais em `silentItems` e `silentAugments`: oito componentes, dezoito completos, seis artefatos e seis aprimoramentos. São atributos, conversões, auras, acúmulos intermediários ou efeitos cuja manifestação pertence a outro sistema. A manipulação dos itens continua na S18.

## Produção e integridade

O cache padrão do `uv` não tinha NumPy. Reutilizei o cache local abaixo, sem instalar dependências pela rede. O rig executou `uv run --offline --no-project` com NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e imageio-ffmpeg 0.8.2. O conversor veio do pacote.

```sh
export PATH="$HOME/.local/bin:$PATH" TMPDIR=/tmp/opencode UV_CACHE_DIR=/tmp/opencode/gri245-uv
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:import artefatos-12
pnpm audio:generate artefatos-12
```

13 amostras da V1, 34 efeitos × 3 variantes, 1.100.013 bytes e 48,18 s em estéreo a 44,1 kHz. Maior pico medido: −6,16 dBTP; maior amplitude de borda: 0,008168. Sem alerta de borda na saída final. Importação em `/tmp/opencode/grim-audio-h3c3hV/masters` e reprodução em `/tmp/opencode/grim-audio-RtOmBE/masters`: 102/102 pares WAV e MP3 conferidos por SHA-256. Somente os MP3 foram copiados para distribuição. As matrizes ficaram externas.

Árvore Git inicial de `public/assets/audio`: `bc7c821b62fa61cb842c5a2ef46df79bd4c344ba`. Piloto V1: `957991028fb6a35d62b27a7abce5de3d53b66c50`. Nenhuma mudança nos pacotes anteriores, incluindo ouro e raio. Os 45 MP3 do piloto conferem com o manifesto. Sem importação das revisões 02/03.

## Validação da mesa

### Revisão adversarial 1

35 testes passaram nos quatro arquivos alterados: `__tests__/game-audio/ArtifactAudio.test.ts`, `__tests__/game-audio/ArtifactAudioLifecycle.test.ts`, `__tests__/game-audio/ArtifactAudioReplication.test.ts` e `__tests__/deployment/ArtifactAudioAnalytics.test.ts`. Rede e mixer simulados; validações gerais reservadas ao GitHub Actions.

- F1: a derrota ao vivo leva a ação letal no quadro integral com o mesmo número de sequência. A réplica reproduz uma vez com o pacote antes ou depois do quadro, conserva a vítima local e a prioridade 1 e encerra a voz ao descartar a réplica. Visão bloqueada, restauração e prazo vencido impedem o início.
- F2: a absorção integral preserva apenas a defesa. Quando a ruptura também causa dano à vida, `breach` e o contato do item compartilham a ocorrência, inclusive no dano letal.
- F3: escolher Colossus sem unidade à frente fica em silêncio. O posicionamento posterior sinaliza o crescimento; hidratar e recalcular a mesma formação não repetem a voz.
- F4: a expulsão de uma voz iniciada incrementa `audio_artifact_evicted` sem somar outra ativação elegível. No teste do agregado, uma reprodução, duas ativações agrupadas, uma perda e uma expulsão resultam em quatro elegíveis.

### Implementação inicial

31 testes passaram nos seis arquivos individuais abaixo, com `pnpm exec vitest run` e caminhos explícitos:

- `__tests__/game-audio/ArtifactAudioRig.test.ts`
- `__tests__/game-audio/ArtifactAudio.test.ts`
- `__tests__/game-audio/ArtifactAudioLifecycle.test.ts`
- `__tests__/game-audio/ArtifactAudioReplication.test.ts`
- `__tests__/game-adventure/AdventureArtifactAudioResume.test.ts`
- `__tests__/deployment/ArtifactAudioAnalytics.test.ts`

O anfitrião sem mixer enviou o índice de som, ator 0 e vítima 1. A réplica aguardou o quadro 42 e rejeitou sequência repetida, falta de vítima, coordenada inválida, atraso, ocorrência inválida, alvo oculto e pacote anterior à ressincronização. O teste de saturação preservou aviso, contato de Nashor na vítima local e morte local com prioridade 1. A investida interrompida cancelou a voz pendente. As reconstruções de equipamento e a retomada com cargas gastas permaneceram silenciosas.

O contexto compartilhado continua no fluxo de entrada de `src/game/main.ts`: desbloqueio pelo gesto, entrega ao Phaser, `noAudio` se indisponível e fechamento ao destruir. Não houve execução de navegador, partida cooperativa real ou coleta em produção. O Node avisou sobre `--localstorage-file` sem caminho válido durante o Vitest.

**GitHub Actions:** suíte completa, TypeScript do projeto, build, `pnpm audio:check` e `pnpm check:assets` ficaram reservados ao CI.

## Acompanhamento

Em `play_summary`, compare janelas equivalentes antes e depois do deploy por modo, grupo e faixa `audio_artifact_fps`. Informe o número de janelas, amostras e ativações. Use a soma de `played` e `grouped` dividida pela soma de `eligible` em cada recorte com dados. Só uma voz iniciada representa o grupo. Verifique `dropped`, `suppressed`, `duplicate`, `residual` e `audioOverflow` separadamente. Não extrapole janelas saturadas. A coleta herda os filtros de produção, privacidade e retenção existentes.

## Integração com a `main` antes do PR

O merge de `1fa756e5` (S07 e S09) preservou os catálogos, as métricas e os eventos dos dois lados. A sala passou a exigir `actions-9`, pois a `main` já usava `actions-8` sem o índice de som dos equipamentos. Depois da resolução, só os seis testes da S12 rodaram no servidor. Os testes das outras entregas, o TypeScript e o build ficam para o GitHub Actions.
