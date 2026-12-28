# GRI-255 · Trono Infernal e Necrópole

## Escuta para aprovação antes do merge

Na prévia `/?preview=expedition`, escolha **Pequena**, primeiro andar. As referências da [GRI-187](../gri-187/README.md) foram conferidas com o gerador e o plano de chefes desta versão.

| Tema | Seed | Escuta |
| --- | ---: | --- |
| Trono Infernal | 415 | Arquidemônio: ouvir a Investida Infernal antes do deslocamento e a ruptura no destino. |
| Necrópole | 20 | Lich: distinguir a invocação dos guardas, o ataque de bastão e o golpe anunciado. |
| Necrópole | 42 | Comparar o chamado do Necromante comum com o do Lich. |
| Trono Infernal | 76 | Exploração, confronto, Arquidemônio, vitória e descida. |
| Necrópole | 47279 | Repetir o percurso com o Lich. |

1. Na entrada, aguarde várias voltas do fundo. Compare o calor e as brasas com o ar da cripta e os ecos. Caminhe, pare e volte pela passagem. Avalie distância, direção e emendas perto de uma ponte ou de uma manifestação espectral.
2. Aproxime-se de um inimigo visível. Confira a pressão no confronto e o retorno ao ambiente. Compare o levantamento da marreta com a aspiração da drenagem. Esquive-se: a ruptura deve continuar; sem cura, o retorno deve ficar mudo.
3. **Antessala → E → Enfrentar**. Com o grupo atacando, tente identificar o golpe antes do impacto visual. Ouça a fúria e os chamados concorrentes. Desça e verifique se ainda ouve fogo, vozes ou preparações do andar anterior.
4. Na Torre, selecione cada arena e compare preparação, combate e retorno. Acelere, pause durante um aviso e retome. Confira a troca de rodada.
5. Em **Debug → Sons**, busque `inferno-necropole-14`, cada espécie e cada golpe. Compare A/B/C, repita os loops e escute aviso, preparação, impacto e dissipação em ordem. Avalie cansaço, intensidade dos detalhes, distinção das espécies, emendas e clareza junto dos demais canais.

**Pendente:** escuta humana na prévia, inclusive a sincronização audiovisual e o equilíbrio em grupo. Os testes usam simulação de combate e de rede.

## Produção offline · revisão 01

Autoria Astra. [Receita, créditos e conferência](../../../assets-src/audio/packages/inferno-necropole-14/). Insumos: `$HOME/grimfight-maddox/sfx-piloto` e `$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip`. O cache padrão não continha NumPy 2.5.5. Usei uma cópia local do cache disponível em `/tmp/opencode/gri254-uv` em `/tmp/opencode/gri255-uv`, com `uv run --offline --no-project`, SciPy 1.18.1, SoundFile 0.14.0 e ImageIO-FFmpeg 0.8.2. Sem instalação online. Ajustei durações da receita inicial por amostras excedentes após decodificação, mantendo o medidor.

As duas produções finais (`/tmp/opencode/grim-inferno-necropole-14-inu7rP` e `/tmp/opencode/grim-inferno-necropole-14-h3SqxS`) coincidiram byte a byte. SHA-256 de `sources.json` nas duas e na importação: `0af2cb3c8ba29d9ee3c4324b896e89ef835afcfc729dfed91eb46f2fe5dc461e`. O manifesto guarda os hashes individuais WAV/MP3. Importação sem recodificação. Os testes conferem também os 45 MP3 V1. Nenhum pacote anterior foi editado.

São 14 famílias de ambiente, 16 de espécie, cinco de habilidades comuns, 32 fases de golpes e três de fúria e invocação. Os 210 MP3 distintos somam 5.424.354 bytes; seriam 90.768.384 bytes se todos fossem decodificados juntos. O cache mantém o limite de 24 MiB. Pico interpolado máximo −4,72 dBTP, zero amostras saturadas, maior valor de borda 0,006732 e maior diferença de emenda 0,055468 entre 18 loops. Preservados para escuta.

Mistura offline de um segundo, variantes alinhadas, loops a partir do segundo seguinte à entrada e pico interpolado a 4×, antes do compressor:

| Camadas e ganhos | A | B | C |
| --- | ---: | ---: | ---: |
| Fornalha 0,26 + confronto 0,21 + garra 0,64 + aviso da Investida 1,06 | −3,25 | −2,21 | −3,83 dBTP |
| Cripta 0,26 + confronto 0,22 + guarda 0,40 + passo do Lich 0,28 + aviso do Selo 1,06 | −2,43 | −3,04 | −2,61 dBTP |

## Verificação

O gesto de entrada desbloqueia `NavigationAudio` por `enableAudio`; `main.ts` entrega o contexto ao Phaser, usa `noAudio` quando ausente e fecha o contexto na destruição. O diretor usa o destino compartilhado. A simulação cobre ausência de Web Audio, pausa, foco, falha de carga, retomada e descarte. Sob saturação, aviso urgente, contato com a vítima local e morte local recebem prioridade 1. A réplica confere o índice da vítima e a relação guarda/mestre.

Execuções individuais com `pnpm exec vitest run` em `__tests__/game-audio/`: `InfernoNecropolisRig.test.ts`, `InfernoNecropolisEnvironment.test.ts`, `InfernoNecropolisBestiary.test.ts`, `InfernoNecropolisBoss.test.ts`, `InfernoNecropolisLifecycle.test.ts`, `InfernoNecropolisReplication.test.ts`, `DungeonAudio.test.ts`; também `__tests__/deployment/InfernoNecropolisAnalytics.test.ts`.

GitHub Actions pendente: suíte completa, TypeScript do projeto, build, `pnpm audio:check` e `pnpm check:assets`. A execução local não acionou o CI. O workflow consultado divide o Vitest em partes; não foram identificados passos explícitos para todas as conferências globais.

### Revisão 1

- A réplica reproduz `wraithHit` quando o clone do Chichi está visível e vinculado ao mestre. Ocultar o clone antes do início da voz invalida a reprodução. Outra assinatura ou outra invocação também é recusada.
- Marreta e Drenagem enviam os índices dos ameaçados visíveis. Com duas vítimas e o canal de combate cheio, o segundo jogador recebe prioridade 1 na réplica. O anfitrião também seleciona o próprio herói quando aparece em segundo lugar.
- Na Torre, `ArenaRig` fornece os centros dos segmentos de lava e almas da composição atual. Os testes verificam o panorama dos dois lados e a presença de inimigo próximo, oculto e visível.
- Para Arquidemônio e Lich, `DungeonAbility` executa o primeiro golpe da rotação com relógio controlado e Web Audio simulado. O aviso começa com a vida ainda intacta. A ruptura e a chamada de resolução visual ocorrem no mesmo instante do dano. Congelamento cancela o golpe e a restauração retoma a preparação sem repetir o aviso. A imagem e a escuta em jogo seguem para a prévia.
