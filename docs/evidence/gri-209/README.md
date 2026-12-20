# GRI-209 · Dark Dungeon

## Revisão 1 — queda, saque e colisões

`COOP=1 GUARDS=1` em `AdventureFullResume.browser.test.cjs`, pequena 12: [Megumin](guardas.mp4) e [Laherce](guardas-j2.mp4). O teste posiciona o grupo junto à porta e dentro da sala, usa movimento e mira para o combate e observa a recompensa de cada abate. A porta fechada mantém a patrulha; após a abertura os defensores reagem. Com o baú fechado, `11:2` deixou luvas sem moedas, `11:1` deixou 2 moedas e `11:0` deixou 5. Os dois disputaram a última pilha. Cada carteira recebeu 2; luvas e a outra pilha permaneceram no chão. O teste provoca a queda do anfitrião, sai pelo menu e recarrega. Continuar sozinho ficou indisponível. Ao reunir o grupo, ambos confirmaram as mesmas carteiras, drops, porta aberta e anfitrião caído.

`AdventureResumeFrost.browser.test.cjs` usa a prévia de grupo para adicionar Arthas e lançar o segundo golpe. Após o primeiro acerto, o alvo muda de posição. O teste confirma pedido pendente, gravação, recarga e retomada com a mesma área e relógio parcial. Só o segundo guarda recebe dano de gelo após entrar, e a janela expira.

Provas de regressão: sem a guarda em `AdventureSession.start`, `AdventureFloorState` lançou a cena com o anfitrião caído. Ao omitir a restauração da área no módulo servido ao Chromium, o teste de Frost Strike registrou zero acertos após recarregar. A validação também recusa alvo desconhecido, histórico de acertos duplicado e janela expirada, preservando a revisão anterior.

## Economia do andar 1

Base `7aa6b700` e implementação: 3.000 sementes consecutivas por tamanho, a partir de zero. `ADVENTURE_SAMPLE=1 pnpm test DungeonTreasure` executa a amostragem com as definições reais de monstros e itens. Cada carteira recebe a parte inteira de cada pilha. Excluídos prêmio do chefe, saldo anterior e vendas. Equipamentos são contados por grupo.

|Mapa|Tesouro|Ouro antes (1/2/3 humanos)|Ouro depois (1/2/3)|Componentes antes → depois|Completos antes → depois|
|---|---:|---|---|---:|---:|
|Pequena|544 (18,1%)|76,48 / 36,16 / 22,95|35,05 / 16,21 / 10,13|3,18 → 1,60|0,28 → 0,26|
|Média|752 (25,1%)|121,65 / 56,63 / 35,46|77,58 / 35,83 / 22,38|5,01 → 3,64|0,38 → 0,43|
|Grande|932 (31,1%)|173,02 / 79,68 / 49,42|124,11 / 57,17 / 35,56|7,12 → 5,86|0,48 → 0,59|

|Mapa|Sem especial (ouro por humano)|Com especial|Compra possível na rota direta|Compra após explorar tudo|
|---|---|---|---|---|
|Pequena|25,09 / 11,37 / 6,97|80,02 / 38,09 / 24,37|54,6% / 3,0% / 0%|99,8% / 58% / 18,3%|
|Média|63,92 / 29,20 / 18,06|118,41 / 55,67 / 35,29|69,6% / 26,8% / 5,6%|100% / 100% / 99,9%|
|Grande|107,16 / 48,91 / 30,18|161,71 / 75,48 / 47,48|76,3% / 45% / 18,6%|100% / 100% / 100%|

A primeira visita é uma estimativa: saquear todas as salas de um caminho mínimo até a loja, incluindo a própria sala, e comprar um componente. Na pequena **sem tesouro**, após exploração completa, só 48,7% das duplas e 0,2% dos trios conseguem pagar sem vendas. O grupo pode vender itens e voltar após o prêmio do chefe. Mantidos preços e divisão por pilha.

Uma rolagem por planta (20%, 25% e 30%), no máximo um especial. Os guardas entregam em média 6,69 / 6,69 / 6,62 de ouro juntos e o baú entrega 40–56, dois componentes e um completo. Oportunidade de poção adicional independente. Monstros comuns têm 60% de chance de deixar 1–4 moedas e fortes 80% de deixar 3–6.

## Reprodução

|Mapa|Com especial|Sala / porta|Sem especial|
|---|---:|---|---:|
|Pequena|12|11 / 4|4|
|Média|54|1 / 4|9|
|Grande|14|23 / 9|7|

Na pequena 12, siga para leste da entrada pelas salas 9 e 10. O tesouro dá 44 de ouro, luvas, arco e Jeweled Gauntlet. Um dos guardas deixa um componente sem pilha. O baú comum da sala 5 dá 12 de ouro e capa. Na pequena 4, o baú da sala 6 dá exatamente o valor de um componente.

## Prévia no Chromium

Os testes `*.browser.test.cjs` usam `node --test` com `playwright-core`, `PREVIEW_URL` apontando para o Vite e `ADVENTURE_SHOTS` para gravar. Vídeos compactados em MP4 a 10 quadros/s. Capturas em PNG na resolução original.

- [Percurso jogável com Megumin](rota-Megumin.mp4): [porta](rota-Megumin-porta.png), recuo, combate, [saque](rota-Megumin-saque.png) por clique e E e [mochila](rota-Megumin-mochila.png). `AdventureTreasure.browser.test.cjs` usa movimento e mira automatizados, sem conceder itens ou alterar atributos. Megumin terminou com 38 de vida. Nos ensaios com `HERO=Maximus` e `HERO=Laherce` os heróis caíram. A rota direta sem equipamentos é arriscada; os resultados não estabelecem uma taxa de vitória por herói.
- `AdventureFullResume.browser.test.cjs`: [solo](solo.mp4), [anfitrião](dupla.mp4) e [convidado](dupla-j2.mp4). Para a dupla, `COOP=1 LOCAL_SIGNAL=1 CHROMIUM_GUEST=1`: sinalização local e dois navegadores ligados por WebRTC. O teste posiciona os participantes, abre o tesouro com guardas vivos, força uma morte e reduz a vida de outro guarda. Disputa a abertura e a pilha, compra uma oferta, sai pelo menu, recarrega e reúne o grupo. Compara estoque, drops, carteiras, porta e guardas. [Compra](solo-compra.png), [continuação solo](solo-retomada.png), [continuação do anfitrião](dupla-retomada.png) e [do convidado](convidado-retomada.png).
- [Andar sem tesouro e Rei Esqueleto](rei.mp4): [comum](comum.png), [loja](loja-sem-tesouro.png), [golpe anunciado](rei-retomado.png), [vitória](vitoria-retomada.png) e [descida](descida-retomada.png). `AdventureResumeBoss.browser.test.cjs` usa os controles de prévia, posicionamento dirigido e alterações de vida para isolar os três carregamentos. Confere a manutenção da premiação sem repetição.

## Persistência e carga

No teste `AdventureResumePerformance.browser.test.cjs` (grande 14, dois humanos e quatro companheiros), a exploração dos centros das salas registrou 3.226 células. Dez gravações produziram em média 100.093 bytes. Captura até a consulta da revisão: 2,81 ms; serialização medida separadamente: 7,73 ms; `setItem`: 7,70 ms; operação completa com validação e confirmação: 38,64 ms; leitura validada: 26,50 ms. A sincronização completa enviou 105 mensagens, 610.691 bytes antes do transporte, máximo de 6.777 bytes por mensagem.

O servidor compartilhado sob carga registrou 16 quadros em cerca de cinco segundos (média 335 ms, pico 894 ms) e 157 MB no heap do navegador. A suavização do relógio de simulação chegou a deixar a janela inteira sem escrita; com o limite adicional de tempo real ocorreram quatro escritas. A confirmação é síncrona e pode afetar um quadro. Estes dados não isolam o custo de renderização nem demonstram 60 FPS ou estabilidade do heap após muitas retomadas.

Provas por mutação: ao omitir a captura no pedido pendente, a releitura perdeu a carteira atualizada; ao omitir as fontes consumidas, a abertura repetida produziu novo saque; sem a comparação de revisão, uma aba recriou a expedição descartada. Os três casos falharam com as mutações e passaram após a restauração. A migração parte do conteúdo efetivamente gravado em v1. Uma saída abrupta recupera a última escrita confirmada.
