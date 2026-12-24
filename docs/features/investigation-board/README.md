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
- Suporte inicial a texto, retângulo, círculo, seta e desenho livre.
- Elementos podem ser movidos, selecionados, redimensionados e rotacionados.
- Zoom por roda do mouse e navegação por arrastar no modo mover quadro.
- Atualizações persistem no SQLite.
- Atualizações concorrentes são detectadas por versão.

## Endpoints HTTP

- `GET /api/board?session_id={id}` — obtém o quadro.
- `POST /api/board/elements?session_id={id}` — cria elemento.
- `PATCH /api/board/elements/{element_id}?session_id={id}` — atualiza elemento.
- `DELETE /api/board/elements/{element_id}?session_id={id}` — exclui elemento.

## Entidades

- `investigation_boards`: quadro único por sessão.
- `board_elements`: elementos estruturados com posição, tamanho, rotação, camada, conteúdo JSON e versão.

## Permissões

- Necessário token válido da sessão.
- Mestre e jogador podem alterar o quadro nesta fase.
- Sessões encerradas bloqueiam alterações e consultas.

## Frontend

- Konva.js renderiza o stage e os elementos.
- O botão `Adicionar` abre um menu contextual com seleção, texto, caixa, círculo, seta, desenho e pan.
- Setas são criadas arrastando da origem até o objeto de destino e dão snap nas bordas dos objetos.
- As duas pontas de uma seta selecionada podem ser arrastadas para mudar a direção ou recoligar os objetos.
- Cada objeto mostra bolinhas de conexão nas bordas ao receber o mouse; arrastar uma bolinha inicia uma seta com snap ao destino.
- Desenhos livres são elementos persistidos e podem ser selecionados, movidos, transformados e apagados.
- `Ctrl+Z` ou `Cmd+Z` desfaz a última criação, exclusão, movimento, transformação ou edição de texto.
- `Ctrl+V` insere uma imagem da área de transferência como elemento persistido no board.
- Cliques são convertidos para coordenadas relativas do plano, preservando o ponto clicado durante zoom e pan.
- Um clique em um objeto seleciona o objeto e exibe o Transformer.
- Dois cliques em área vazia criam a ferramenta ativa no ponto relativo clicado.
- Um clique seguido de arraste em área vazia move a visão do quadro.
- O layout ocupa a área principal da tela, com cabeçalho compacto e fundo pontilhado tipo quadro infinito.
- Texto novo ou existente é editado em painel HTML inline no próprio canvas.
- Elementos arrastados ou transformados são enviados por PATCH.
- Exclusão usa o elemento selecionado.

## Testes

- Consulta inicial vazia.
- Criação e exclusão de elemento.
- Atualização por versão.
- Conflito para versão antiga.
- Rejeição sem autenticação.

## Limitações conhecidas

- Não há WebSocket nesta fase; os clientes não recebem alterações colaborativas em tempo real.
- Imagens e documentos independentes ainda não possuem upload.
- Evidências têm entidade e mesa própria; copiar um item para o quadro não mantém o vínculo com a evidência.
- A resolução visual de desenho não preserva todos os metadados de estilo avançado.

## Estado de implementação

Implementado na Fase 3, com persistência HTTP e elementos básicos no canvas. Comunicação em tempo real fica para o modo de mesa futuro.
