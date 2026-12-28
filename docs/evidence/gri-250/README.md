# GRI-250 · Sinergias e manifestações

Base com S02 integrada pelo merge `036e947c98eed00c30d84af0b5ef8c4f9e8bcf62`. Pacote `sinergias-11`: 16 famílias, três variantes por família, 755.985 bytes de MP3. O [guia](../../../assets-src/audio/packages/sinergias-11/guia.txt) identifica os materiais e a reprodução.

## Produção e conferência

O primeiro `audio:import` parou por falta de NumPy no cache padrão. A importação e a regeneração usaram o cache existente `UV_CACHE_DIR=/tmp/opencode/gri245-uv` em modo offline, `SFX_SOURCE=$HOME/grimfight-maddox/sfx-piloto` e `SFX_VSCO=$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip`. O rig fixa NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e imageio-ffmpeg 0.8.2.

Regeneração: 48/48. O teste de integridade leu as matrizes externas em `SFX_S11_MASTERS=/tmp/opencode/grim-audio-NjIYrz/masters`, os MP3 distribuídos e os 45 MP3 V1. Os hashes individuais estão em `sources.json` de cada pacote. Nenhum arquivo do piloto foi editado.

Pico interpolado máximo de −4,17 dBTP; silêncio inicial e final máximos de 24 e 766 amostras. A respiração Feral repete de 0,1 a 2,5 s; diferenças de amplitude na junção A/B/C: 0,00085 / 0,00410 / 0,00241. Preservamos os originais com bordas acima de 0,01: `incendiaryIgnite-b` (0,01341), `incendiaryIgnite-c` (0,02129) e `sniperEscape-b` (0,02263). Ouvir início e final dessas variantes isoladamente.

## Eventos a conferir na prévia

1. Em **Debug → Sons**, buscar `sinergias-11`, alternar A/B/C, comparar e ouvir as fases. Repetir Feral para conferir a emenda. Parar e fechar a prévia.
2. Na Torre, completar uma sinergia, avançar, regredir e perder o último estágio. Trocar dois integrantes com ganho e perda simultâneos. Ouvir uma frase de Interface por operação. Reposicionar, duplicar, recalcular e carregar o save devem permanecer silenciosos.
3. Em combate, comparar a entrada Feral, respiração e saída ao recuperar vida. Morrer interrompe sem saída. Conferir Sniper ao perder o foco. Pausar e retomar; separar volumes de Interface e Combate.
4. Ouvir a morte universal, a caveira e o retorno de Deatheater junto de vários Clerics. Esperar uma absorção coletiva e retorno sem cura genérica. Comparar com a criação de esqueleto beneficiado por Zairon e com a cura efetiva de Holy.
5. Comparar o eco de Sorcerer com a preparação própria de Megumin e a ignição de Incendiary com os pulsos silenciosos. Verificar clareza de alertas, música, impactos, congelamento de Winter e ouro de Noble.
6. Na Aventura, recrutar e substituir companheiros, ouvir aliados próximos e distantes, acompanhar outro herói após queda e restaurar a expedição. Conferir ausência de anúncios históricos ao restaurar.

Attacker, Arcanist, Colossi, Swift, Assassin, Poisoner, Druid e Destiny só acrescentam a indicação de estágio. Atributos, custos, pulsos, alvos, sorteios, temporizadores e recompensas continuam sob responsabilidade do combate.

## Validação

Rodada 4: `TraitAudioAnalytics.test.ts` simula `pagehide` com `persisted=true` logo após uma rejeição. Antes da correção, o resumo de saída registrava zero elegíveis e zero descartes. Agora registra uma transição elegível e um descarte antes de qualquer retomada. Encerrar o observador não repete o resumo.

Rodada 3: `TraitAudioAnalytics.test.ts` reproduziu o descarte prematuro na 12ª amostra. Com relógio simulado, a rejeição 1 ms antes da virada e o início 1 ms depois somam uma elegível, uma reprodução e zero descartes nos dois resumos. Sem início, o encerramento da janela parcial contabiliza o descarte uma vez. A espera usa o prazo de reprodução do mixer e preserva apenas a confirmação local, sem transferir as amostras de FPS.

Rodada 2: 19 testes passaram em `TraitCombatAudio.test.ts`, `TraitCompositionAudio.test.ts` e `TraitAudioAnalytics.test.ts`. Antes da correção, a poção retirava os bônus de Feral e o primeiro descarte ocultava os inícios posteriores. Agora a poção encerra a manifestação sem alterar dano, velocidade de ataque ou vida máxima. Uma nova ameaça pode voltar antes da retirada dos bônus sem duplicá-los. No mixer, uma rejeição seguida de dois inícios na mesma janela resulta em uma transição elegível, uma reprodução, nenhum descarte e uma duplicação. A referência local não entra em `play_summary`.

Na rodada 1, os quatro testes de regressão reproduziram os achados antes das correções. Em `TraitCombatAudio`, a poção real encerra a ameaça, remove a voz e o quadro replicado e emite uma recuperação sem atribuir a cura. O recálculo com vida máxima aumentada segue o estado confirmado pelo trait. Em `AdventureTraitAudio`, a marca de Zairon exige o registro recente e visível da mesma invocação e do mesmo mestre. Em `TraitCompositionAudio`, duas vozes iniciadas para a mesma confirmação contam uma mudança elegível, uma reprodução e uma duplicação. A identidade da composição permanece local.

Vitest com caminhos explícitos: `__tests__/game-audio/TraitAudioMap.test.ts`, `TraitCompositionAudio.test.ts`, `TraitCombatAudio.test.ts`, `TraitAudioLifecycle.test.ts`, `AdventureTraitAudio.test.ts`, `TraitAudioRig.test.ts` no mesmo diretório e `__tests__/deployment/TraitAudioAnalytics.test.ts`. Cooperativo, mixer e rastreador simulados. Sem envio de telemetria real.

Suíte completa, TypeScript e build reservados ao GitHub Actions. Não há etapas explícitas de `pnpm audio:check` e `pnpm check:assets` nos workflows consultados; essas verificações globais ficaram pendentes. Escuta em jogo e aprovação artística pelo dono pendentes antes do merge.
