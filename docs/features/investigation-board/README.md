---
id: investigation-board
name: Investigation Board
description: Quadro visual compartilhado com elementos persistidos, seleção, zoom, pan e formas básicas.
module: investigation
tags:
  - board
  - konva
  - canvas
  - collaboration
status: implemented
version: 1.0
---

# Quadro de investigação

## Objetivo

Permitir que participantes autorizados organizem elementos visuais em um quadro persistido pelo backend.

## Comportamento esperado

- A criação da sessão cria um quadro associado.
- Mestre e jogador autenticados podem consultar e alterar o quadro ativo.
- Suporte a texto, imagem, retângulo, círculo, desenho livre, alfinetes e linhas.
- Elementos podem ser movidos, selecionados, redimensionados e rotacionados.
- Zoom por roda do mouse e navegação por arrastar no modo mover quadro.
- Atualizações persistem no SQLite.
- Atualizações concorrentes são detectadas por versão.

## Endpoints HTTP

- `GET /api/board?session_id={id}` — obtém o quadro.
- `POST /api/board/elements?session_id={id}` — cria elemento; aceita `id` para desfazer uma exclusão.
- `PATCH /api/board/elements/{element_id}?session_id={id}` — atualiza elemento.
- `DELETE /api/board/elements/{element_id}?session_id={id}` — exclui elemento e o que depende dele.

## Entidades

- `investigation_boards`: quadro único por sessão.
- `board_elements`: elementos estruturados com posição, tamanho, rotação, camada, conteúdo JSON e versão.

Alfinetes, linhas, molduras e legendas ficam no conteúdo JSON, sem mudança no esquema:

- Alfinete: tipo `shape` com `shape: "pin"`, `color`, `target_id` e a posição no item (`u`, `v`).
- Linha: tipo `shape` com `shape: "string"`, `color`, `from_id` e `to_id`.
- Imagem: `frame` (`none`, `polaroid` ou `instant`), `caption` e `crossed` (X vermelho sobre a foto). A largura e a altura são da foto, sem a moldura.

## Permissões

- Necessário token válido da sessão.
- Mestre e jogador podem alterar o quadro nesta fase.
- Sessões encerradas bloqueiam alterações e consultas.

## Frontend

- Konva.js renderiza o stage e os elementos.
- No desktop, uma barra fixa na lateral do quadro tem seleção, texto, caixa, círculo, alfinete, linha, desenho e pan. O botão direito em área vazia abre o mesmo menu; em telas de toque ele abre pelo botão `Adicionar`.
- Com a ferramenta Texto, uma barra no topo do quadro define fonte, tamanho, negrito, itálico e cor dos próximos textos. A fonte também pode ser trocada no menu de um texto já criado.
- Quadrado e círculo são uma ferramenta só, `Forma`. A barra no topo escolhe o tipo, o preenchimento, a cor e a espessura da borda; `C` e `O` abrem a ferramenta já no quadrado ou no círculo. O botão direito em uma forma troca o tipo e a espessura. A mesa da pista mantém `Caixa` e `Círculo` separados.
- A aba `Imagens` reúne as imagens em uso no quadro e nas pistas do caso; um clique amplia.
- Com um objeto selecionado, a barra do topo mostra as propriedades dele no lugar das opções da ferramenta. O clique direito abre um menu com `Copiar ID`, edição, `Duplicar` e `Excluir`.
- Linhas como `- [ ] item` e `- [x] item` aparecem no texto como caixas de seleção, que podem ser marcadas com um clique. O editor mostra o Markdown como foi digitado.
- Na aba `Imagens`, o ícone de mira leva até a imagem no quadro. Imagens que só estão em pistas não têm o ícone.
- `#id` de um objeto do quadro, colado em um texto, vira um link que centraliza e seleciona o objeto e mostra o nome dele. `[rótulo](#id)` mostra o rótulo escrito.
- Na aba `Imagens`, as imagens do quadro podem ser agrupadas em pastas, pelo campo `Pasta` ou arrastando sobre uma pasta. Renomear a pasta move todas; apagar o nome a desfaz. Uma pasta existe enquanto tiver imagens.
- Na aba `Imagens`, cada imagem do quadro pode ter um rótulo próprio, usado como nome nos links. Sem ele, vale a legenda.
- Botões no canto inferior direito mudam o zoom, voltam a 100% e enquadram tudo. Ao abrir um caso, o quadro já vem enquadrado.
- Levar o mouse arrastando até a borda do quadro, ou além dela, move o quadro nessa direção: ao mover ou redimensionar um objeto, ao desenhar uma moldura, forma, texto ou traço livre, ao selecionar uma área e ao puxar uma linha.
- A caixa do texto acompanha o conteúdo e quebra de linha a partir de 320 px. As alças laterais fixam outra largura; a altura sempre acompanha o conteúdo.
- Com vários textos selecionados, a barra superior altera fonte, tamanho, cor, negrito e itálico de todos de uma vez.
- Um quadro vazio mostra uma dica de como começar.
- O botão de ajuda, ao lado da engrenagem, abre uma página com as funcionalidades e os atalhos.
- Cada ferramenta tem um atalho de uma tecla, no quadro e na mesa da pista: `S` selecionar, `T` texto, `C` caixa, `O` círculo, `A` alfinete, `L` linha, `D` desenho livre e `M` mover quadro. `I` insere imagem, só na mesa da pista.
- `Esc` sai da ferramenta atual e volta para selecionar. Com um texto, uma legenda, uma linha ou um menu aberto, o primeiro `Esc` só cancela isso.
- Os atalhos ficam na dica e ao lado de cada botão do menu. Não valem enquanto se digita nem com `Ctrl`, `Alt` ou `Shift` pressionados.
- Com a ferramenta Alfinete, um clique crava um alfinete da cor escolhida, preso ao item embaixo dele ou solto no quadro.
- O alfinete acompanha o item ao mover, redimensionar e rotacionar. Arrastar o alfinete o prende em outro item ou o solta.
- Com a ferramenta Linha, arraste de um alfinete a outro ou clique em um e depois no outro. Um alfinete aceita várias linhas.
- O botão direito em um alfinete ou linha permite mudar a cor ou excluir.
- Excluir um alfinete exclui suas linhas; excluir um item exclui os alfinetes cravados nele. `Ctrl+Z` traz tudo de volta.
- Alfinetes e linhas ficam sempre por cima dos itens.
- A ferramenta de seta foi retirada. Setas antigas continuam visíveis e podem ser excluídas.
- O botão direito em uma imagem oferece as molduras polaroid e instantânea deitada, além da legenda.
- Dois cliques em uma imagem editam a legenda no próprio lugar, logo abaixo dela, acompanhando zoom e rotação. `Enter` ou clicar fora salva, `Shift+Enter` quebra a linha e `Esc` cancela. Legenda vazia é removida.
- Imagens com moldura ou legenda mantêm a proporção ao redimensionar.
- Desenhos livres são elementos persistidos e podem ser selecionados, movidos, transformados e apagados.
- `Ctrl+Z` ou `Cmd+Z` desfaz a última criação, exclusão, movimento, transformação ou edição de texto, também na mesa da pista. Uma ação em grupo é desfeita de uma vez.
- `Ctrl+Y` ou `Ctrl+Shift+Z` refaz o que foi desfeito, no quadro do caso. Uma nova alteração descarta o que havia para refazer.
- `Ctrl+V` insere uma imagem da área de transferência como elemento persistido no board.
- Cliques são convertidos para coordenadas relativas do plano, preservando o ponto clicado durante zoom e pan.
- Um clique em um objeto seleciona o objeto e exibe o Transformer.
- `Ctrl+clique` adiciona ou remove um objeto da seleção, inclusive alfinetes e linhas.
- `Shift+arrastar` desenha um retângulo que seleciona tudo o que ele tocar, mesmo começando sobre um objeto. Linhas entram só por `Ctrl+clique`.
- Objetos selecionados juntos são movidos, redimensionados, rotacionados, excluídos e, no quadro, copiados juntos. Os alfinetes cravados neles acompanham.
- O botão direito em um objeto reduz a seleção a ele.
- Com Texto ou Forma, um clique em área vazia cria no tamanho padrão e um arraste define o tamanho (no texto, a largura). A Moldura só é criada arrastando. O clique que só fecha um texto, legenda ou menu aberto não cria nada.
- Com Selecionar, dois cliques em área vazia criam um texto. Dois cliques em um texto, imagem ou nome de moldura editam, também com as ferramentas Texto, Forma e Moldura.
- Arrastar com o botão do meio do mouse move a visão do quadro, com qualquer ferramenta e sobre qualquer item. Com Selecionar, arrastar uma área vazia também move.
- O layout ocupa a área principal da tela, com cabeçalho compacto e fundo pontilhado tipo quadro infinito.
- Texto novo ou existente é editado em painel HTML inline no próprio canvas.
- Elementos arrastados ou transformados são enviados por PATCH.
- Exclusão usa os elementos selecionados.

## Testes

- Consulta inicial vazia.
- Criação e exclusão de elemento.
- Atualização por versão.
- Conflito para versão antiga.
- Rejeição sem autenticação.
- Exclusão em cadeia de alfinetes e linhas, e restauração com o mesmo identificador.

## Limitações conhecidas

- Não há WebSocket nesta fase; os clientes não recebem alterações colaborativas em tempo real.
- Imagens e documentos independentes ainda não possuem upload.
- O histórico de desfazer da mesa da pista recomeça ao abrir outra pista.
- Copiar um item não copia os alfinetes cravados nele.
- Evidências têm entidade e mesa própria; copiar um item para o quadro não mantém o vínculo com a evidência.
- A resolução visual de desenho não preserva todos os metadados de estilo avançado.

## Estado de implementação

Implementado na Fase 3, com persistência HTTP e elementos básicos no canvas. Comunicação em tempo real fica para o modo de mesa futuro.
