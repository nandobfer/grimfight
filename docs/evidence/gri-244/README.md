# GRI-244 · Gelo e eletricidade

## Inventário e reprodução

Base inicial `f4e520f3`, atualizada com a S03 em `f6ba01a9`. `gelo-eletricidade-05`: 25 efeitos, três variantes por efeito, 75 MP3, 1.128.633 bytes. Os 45 arquivos do piloto V1 permanecem intactos. O catálogo alimenta `audioPaths`, inclusive o inventário offline. Sem alteração dos limites de 16 vozes, 12 de combate e 24 MiB de cache.

Executados `pnpm audio:import gelo-eletricidade-05` e `pnpm audio:generate gelo-eletricidade-05` com `SFX_SOURCE=$HOME/grimfight-maddox/sfx-piloto`, `SFX_VSCO=$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip`, `PATH=$HOME/.local/bin:$PATH` e `TMPDIR=/tmp/opencode`. O rig usa `uv run --offline --no-project`, numpy 2.5.5, scipy 1.18.1, soundfile 0.14.0 e o conversor de imageio-ffmpeg 0.8.2. Matrizes externas. Regeneração: 75/75 pares WAV e MP3 com os [SHA-256 esperados](../../../assets-src/audio/packages/gelo-eletricidade-05/sources.json).

[Medições por arquivo](../../../assets-src/audio/packages/gelo-eletricidade-05/conferencia.json): pico máximo −4 dBTP, emenda máxima 0,004984, até 222 amostras de entrada e 1.099 de cauda a 44,1 kHz. Na autoria, o primeiro rascunho de `shard-a` começou em −0,01238 no canal esquerdo (`/tmp/opencode/grim-audio-gJIXz8/masters`, temporário). A receita final inclui uma entrada gradual. Os rascunhos com divergência de duração MP3 foram descartados da distribuição. Conferir o ataque do disparo e as emendas em repetição na prévia. [Créditos e licenças](../../../assets-src/audio/packages/gelo-eletricidade-05/guia.txt).

## Escuta e critérios para o dono

Em Debug → Sons, buscar o pacote, ouvir A/B/C e comparar as sequências. A sequência demonstra as fases em ordem; o combate define as sobreposições, durações e posições. Usar **Parar**, fechar a aba e experimentar na Torre:

| Herói | O que ouvir em combate |
|---|---|
| Jadis | Cajado, disparo, estilhaço, abertura e vento no centro de cada tempestade. Reconjurar e matar a conjuradora; cada vento segue até seu próprio fim. Pulsos sem nova abertura. |
| Statikk | Espada, uma descarga V1 no primeiro contato válido e estalos menores nos próximos. Repetir eliminando o alvo inicial. |
| Reno | Comparar arco comum, carga, congelamento durante a carga, retomada e lança atravessando alvos. Conferir defesa e parede. |
| Arthas | Corte duplo com preparação cancelável, golpe amplo, pilares e drenagem apenas quando recupera vida. |
| Ymir | Compressão e expansão centrada na soltura, mesmo interrompendo a pose. Escudo pessoal após congelamento efetivo. |
| Jacrost | Bola de neve abafada, vento harmônico e fechamento dos escudos no impacto. Interromper antes e depois da proteção. |

Sobrepor congelamentos: uma formação, uma textura e uma quebra na última expiração natural. Morte e descarte encerram a textura silenciosamente. Reunir Jacrost, Ymir e Statikk e avaliar a clareza da proteção local. Acelerar com Jadis, Reno e Arthas. Na Aventura conferir distância, direção, ocultação, pausa, reconexão, restauração e companheiros. Registrar identidade, peso, sincronia, repetição, duração e equilíbrio de canais. **Aprovação artística pendente antes do merge.**

## Contratos e validação

A importação e a regeneração offline concluíram antes da integração da S03. Na repetição depois da integração, o cache de `uv` já não continha `numpy==2.5.5`. Nenhum pacote foi instalado pela rede. O teste individual `IceLightningRig.test.ts` passou com `SFX_S05_MASTERS=/tmp/opencode/grim-audio-XW0MA3/masters` apontando para a saída de `audio:generate`: os 150 hashes de WAV e MP3 continuam iguais aos do manifesto. A conferência das matrizes existentes independe do cache do Python.

O gesto de entrada chama `enableAudio`; `StartGame` passa o contexto compartilhado ao Phaser e o fecha na destruição. Sem Web Audio a cena usa `noAudio` e o diretor ainda pode publicar eventos. O resultado continua arbitrado pela primeira confirmação de `result`: a última morte promovida permanece durante a transição para `idle` e a pausa da cena. O evento transporta a vítima; a réplica valida observação e visibilidade. Contatos no jogador local têm prioridade 1 e resistem à saturação por contatos comuns.

Testes individuais: `IceLightningRig`, `AudioRig`, `IceLightningAudio`, `IceLightningLifecycle`, `AdventureIceLightningAudio`, `PilotCombatAudio`, `AudioLifecycle` e `deployment/analytics`. Usam arena simulada, quadros em memória e Web Audio simulado. Sem partida real, teste de carga ou sessão multijogador no servidor. Suíte completa, TypeScript, build, `pnpm audio:check` e `pnpm check:assets` reservados ao GitHub. O workflow consultado não chama explicitamente o typecheck web nem as duas conferências gerais.

## Leitura de `play_summary`

Comparar períodos de deploy equivalentes por `mode` e `party` (solo/cooperativo). Usar soma de `audio_skill_played` dividida pela soma de `audio_skill_eligible` e apresentar também `audio_skill_dropped`, o denominador, `audio_skill_samples`, distribuição de `audio_skill_fps` e `audioOverflow`. Uma abertura ou ativação principal vale uma execução; retornos, saltos, pilares adicionais, alvos secundários e retomadas ficam fora do denominador. `played` exige início confirmado no mixer. `audio_skill_jump_blocked` e `audio_skill_break_blocked` contam repetições impedidas; os respectivos campos `*_duplicate` contam segundos inícios. As identidades ficam no cliente.

O FPS corresponde aos intervalos com atividade da família nas janelas de até 12 amostras de cinco segundos. Sem amostra válida, tratar como desconhecido. Offline, desktop, DNT, bloqueadores, perda de foco, prévias, debug e encerramentos incompletos limitam a leitura. A coleta não identifica a formação individual de heróis. Requisições do nginx não comprovam reprodução.
