# Arenas — tabuleiro e cenário

Em **Jogar → Torre Infinita**, escolha o tamanho e toque na imagem da arena para começar. Você pode voltar e explorar as opções sem perder a partida anterior. **Continuar** recupera tamanho, tema e seed da partida salva. Saves anteriores à seleção abrem na Masmorra clássica. [Capturas e testes](evidence/gri-110/README.md).

Nos três tamanhos, a mesa vazia aceita um aliado. Depois, o limite é o maior nível na mesa mais três, até dez. Banco e invocações ficam fora do cálculo. O tema muda a aparência e os inimigos: os monstros originais aparecem em todas as arenas, e as criaturas e os chefes das masmorras da Aventura, só na arena do seu tema.

Em preparação, arraste uma unidade até a taverna à esquerda para guardá-la ou até o mercador à direita para vendê-la. Toque nas fachadas para chamar ou recolher os grupos do [pátio](evidence/gri-174/revisao-visual-v3/README.md). Com os recrutas em posição, solte a unidade do campo ou da reserva sobre qualquer oferta, lugar vendido ou espaço entre recrutas para vendê-la. As portas continuam recebendo unidades quando os grupos se recolhem. Toque no sino para renovar as ofertas e no estandarte para lutar. O baú no alto à direita recebe os itens e abre o inventário. [Comparação dos quatro conjuntos](evidence/gri-173/README.md).

Toque no recruta para comprá-lo. Ele caminha até a primeira casa livre, começando pelo centro da última linha aliada, ou até a taverna se o campo estiver cheio. Use **Detalhes** para consultar a ficha antes de comprar. Para escolher o destino, arraste o recruta. [Demonstrações com mouse e toque](evidence/gri-196/README.md).

## Experimentos em Debug → Arena

**Tema** escolhe entre Masmorra, Trono Infernal, [Catedral Congelada](evidence/gri-153/README.md), [Floresta Esquecida](evidence/gri-154/README.md), [Necrópole](evidence/gri-155/README.md), [Templo Celestial](evidence/gri-156/README.md), [Vazio Abissal](evidence/gri-157/README.md) e [Covil do Dragão](evidence/gri-158/README.md). **Seed visual** controla detalhes das pedras e dos efeitos. Alterar apenas esses campos troca o cenário no lugar, sem mexer nos inimigos do andar atual; os próximos andares seguem o tema visível. Sair do teste restaura as escolhas salvas. Veja o [guia de autoria](arena-rig.md).

No **Covil do Dragão**, procure a balança do comerciante no canto inferior direito e a placa de caneca à esquerda. Arraste um herói equipado até a entrada iluminada para guardá-lo. O baú com fecho de garra no alto à direita recebe os itens. O ouro e as gemas nas paredes fazem parte do cenário.

Para visitar o **Vazio Abissal**, selecione o tema em **Debug → Arena** e aplique. Observe os fragmentos sob a plataforma no Econômico e as correntes violetas no Alto. Arraste uma unidade equipada para a entrada âmbar à esquerda. Abra o cofre de ametista e venda outra unidade equipada na banca da direita para acompanhar a chegada dos itens com o painel aberto.

Para visitar o **Templo Celestial**, abra **Debug → Arena** na preparação e aplique a seed `42`. Compare as nuvens e partículas nos perfis Econômico e Alto. Arraste uma unidade equipada até a placa de caneca à esquerda e observe a devolução do item ao relicário. Abra o baú, arraste outra unidade até a balança à direita e confira o preço e a moeda antes de vender.

Em **Debug → Arena**, selecione **Necrópole** na preparação. Arraste uma unidade equipada até a cripta com a caneca para conferir a entrada iluminada e a entrega ao sarcófago. Abra o inventário, arraste outra até o mercador com a balança e confira o preço antes de soltar. Alterne entre os perfis gráficos para comparar a névoa nas laterais e os fios que sobem dos nichos.

Em preparação, abra `</>` → **Arena**, selecione o tamanho e use **Aplicar arena**. **Mostrar zonas** marca as linhas inimigas em vermelho e as aliadas em azul. O limite mostrado é o efetivo; o teto aparece entre parênteses.

| Preset | Linhas inimigas / aliadas | Limite aliado no teste temporário | Inimigos comuns na Torre e no teste |
|---|---|---|---|
| Clássico 5×5 | 2 / 3 | maior nível + 3, até 10 (1 sem unidades) | 7 |
| Ampliado 7×7 | 3 / 4 | 12 | 9 |
| Retangular 9×8 | 4 / 4 | 15 | 12 |

O clássico mantém a origem (206,8; 236,8) e casas de 70,48 × 66,48 px. As demais arenas usam casas de 64 × 64 px. A unidade de alcance permanece 64 px. `boardX` e `boardY` continuam posições de mundo em qualquer tamanho. Os limites de inimigos são de formação inicial, sem contar invocações.

## Roteiro de aceite

1. Continue um save e anote composição, itens, banco, loja, ouro, vidas e andar. Mova unidades entre as três linhas, lute e volte à preparação.
2. Aplique 7×7 e confira as zonas. Arraste uma unidade até a taverna, toque na figura do grupo e arraste **⠿** na ficha para uma casa livre ou ocupada. Confira a bolsa após a troca. Experimente vender, comprar e equipar nas bordas. Ao comprar, solte numa casa aliada livre ou na taverna. Uma casa ocupada recusa a compra. [Roteiro integrado](evidence/gri-174/README.md).
   - Com o campo cheio, leve uma oferta até uma casa aliada livre. Confira **Vai para a taverna**, inclusive com a reserva recolhida. Solte e confira a cobrança e a cópia na reserva ou sua fusão.
   - Na Catedral Congelada, arraste uma unidade além da parede direita e pare. Barras e selo devem continuar junto ao personagem. Solte fora dos destinos para voltar à origem ou retorne à arena e solte na última casa aliada. [Capturas com mouse e toque](evidence/gri-190/README.md).
3. Selecione 9×8 e clique em **Montar confronto ampliado**. O mesmo botão funciona em 7×7 e substitui a preparação temporária. São quatro trios de nível 1: Arthas, Grok, Lalatina; Mordred, Fandral, Helyna; Vania, Reno, Statikk; Megumin, Ymir, Zairon. Arthas leva `vest`, Megumin `tear`; Jadis e Frank ficam no banco. Há 50 de ouro e quatro componentes na bolsa.
4. O planejador usa o registro comum, andar 11 e semente 1. A correção de CR reduz o rascunho de dez para nove antes de criar os monstros. Aplique o clássico: a redução deve ser recusada. Inicie com **fight** ou Espaço e observe projéteis, invocações e o retorno à preparação. Repita a demonstração para reiniciar o confronto.
5. **Sair do teste e restaurar partida** volta diretamente ao save real mesmo com excesso de unidades. Aplicar o clássico mantém o teste. Recarregar abandona o teste. Jogue outra rodada normal e recarregue para conferir a persistência.

Para medir, aplique o preset e abra o cenário de multidão no painel de desempenho. [Resultados de referência](evidence/gri-108/README.md).
