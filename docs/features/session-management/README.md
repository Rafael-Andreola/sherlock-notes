---
id: session-management
name: Session and Participant Management
description: Criação de sessões, entrada de participantes, autenticação por papel e gerenciamento pelo mestre.
module: sessions
tags:
  - session
  - participant
  - authentication
  - authorization
status: implemented
version: 1.0
---

# Sessões e participantes

> Modo de mesa, guardado para o futuro. No app desktop a entrada é pelo [modo solo](../solo-mode/README.md).

## Objetivo

Permitir que o mestre crie uma sessão, distribua um código de acesso e gerencie os participantes autorizados.

## Comportamento esperado

- O mestre cria uma sessão e recebe um token Bearer e um código de acesso.
- Um jogador entra usando o código, nome único e senha.
- O backend valida credenciais com PBKDF2-SHA256.
- Tokens opacos são armazenados no SQLite apenas como hash SHA-256.
- Tokens expiram em 12 horas.
- Jogadores não podem listar ou remover participantes.
- Apenas o mestre pode consultar participantes, editar o nome da sessão e encerrá-la.
- Encerrar uma sessão invalida os tokens existentes e impede novas entradas.
- O topo da sessão oferece um menu administrativo para renomear a sessão e listar/remover participantes.

## Endpoints HTTP

- `POST /api/sessions` — cria sessão e mestre.
- `POST /api/sessions/join` — cria participante e autentica.
- `POST /api/auth/login` — autentica participante existente.
- `POST /api/auth/logout` — invalida o token atual.
- `GET /api/sessions/{session_id}` — consulta sessão autorizada.
- `PATCH /api/sessions/{session_id}` — altera sessão como mestre.
- `POST /api/sessions/{session_id}/close` — encerra sessão como mestre.
- `GET /api/sessions/{session_id}/players` — lista participantes como mestre.
- `DELETE /api/sessions/{session_id}/players/{player_id}` — remove participante como mestre.

## Entidades

- `sessions`: dados persistentes da sessão e hash do código de acesso.
- `players`: participantes, papel e hash da senha.
- `auth_tokens`: relação entre token, participante e sessão, com expiração.

## Segurança

- Senhas e códigos de acesso não são armazenados em texto puro.
- Todas as operações administrativas exigem token válido e papel `master`.
- Consulta de sessão exige um participante autenticado da própria sessão.
- Exclusão nunca remove o mestre da sessão.

## Testes

- Criação de sessão.
- Entrada de jogador.
- Login por credenciais.
- Permissão exclusiva do mestre.
- Nome duplicado e código inválido.
- Encerramento e invalidação de tokens.

## Limitações conhecidas

- Não há renovação automática de token.
- A interface ainda não implementa login separado após recarregar além do token local.
- A remoção não possui confirmação no endpoint além da autorização.
- O quadro e os cadernos ainda não estão implementados.

## Estado de implementação

Implementado na Fase 2. WebSockets e atualizações presenciais serão integrados nas fases seguintes.
