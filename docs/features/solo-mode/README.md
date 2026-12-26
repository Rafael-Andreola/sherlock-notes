---
id: solo-mode
name: Solo Mode
description: Lista de casos e entrada sem credenciais no aplicativo desktop.
module: cases
tags:
  - case
  - desktop
  - security
status: implemented
version: 1.0
---

# Modo solo

## Objetivo

Abrir o app e entrar em um caso sem criar sessão nem digitar senha.

## Comportamento esperado

- O app desktop sempre abre na lista de casos, ordenada pela atividade mais recente.
- Criar um caso cria também o seu perfil local.
- Cada caso pode ter um ícone quadrado, escolhido em Configurações; a imagem é recortada no centro. Sem ícone, aparece a primeira letra do nome.
- Casos feitos no fluxo antigo, do modo de mesa, aparecem na lista e são abertos com o perfil do mestre original.
- Sessões encerradas aparecem como casos arquivados e podem ser reabertas.
- Um caso pode ser excluído pela lista, depois de uma confirmação. Os dados e as imagens que só ele usa são apagados para sempre.
- O modo de mesa (RPG), com participantes e a aba `Pistas`, está na branch `mesa-rpg`. Pistas já criadas continuam no banco e nos backups, e as imagens delas aparecem na aba `Imagens`.

## Dados

O ícone fica na coluna `icon` de `sessions`, como arquivo em `data/uploads/`. Um caso é um registro de `sessions` e o perfil local é o registro de `players` com papel `master`.

## Segurança

- As rotas `/api/cases` só existem quando o backend recebe `DESKTOP_TOKEN`, gerado pelo Electron a cada início.
- O Electron inclui o token no cabeçalho `X-Desktop-Token` das chamadas à API do app. A página não tem acesso a ele.
- Conexões de outras máquinas são recusadas mesmo com o token.
- O app inicia o backend em `127.0.0.1`.
- Não defina `DESKTOP_TOKEN` no `.env`.

## Testes

`backend/tests/test_cases.py` cobre criação, abertura, preservação de casos antigos, ordenação, arquivamento e recusa fora do app desktop.

## Limitações conhecidas

- O tema é guardado pelo navegador por endereço, então o app usa sempre a porta `47821`. Se ela estiver ocupada, usa outra e o tema volta ao padrão naquela execução.
