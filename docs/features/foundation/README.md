---
id: foundation
name: Project Foundation
description: Configuração inicial do backend, frontend, SQLite e documentação da aplicação sherlock-notes.
module: platform
tags:
  - fastapi
  - sqlite
  - vite
  - typescript
status: implemented
version: 0.1
---

# Fundação do projeto

## Objetivo

Estabelecer a base executável da aplicação com backend FastAPI, banco SQLite local, frontend TypeScript compilado pelo Vite e interface do backend em um único processo.

## Comportamento esperado

- A aplicação inicia em `0.0.0.0:8000`.
- `GET /api/health` confirma que o backend está disponível.
- `GET /api/info` retorna nome e versão.
- O frontend compilado é servido pelo backend.
- Os diretórios de banco e uploads são criados na inicialização.

## Limitações

- Não há autenticação nesta fase.
- Não há WebSocket nesta fase.
- Não há PWA nesta fase.

## Validação

- Testes HTTP para health e info.
- Build TypeScript e Vite.
- Inicialização do servidor por outro dispositivo na LAN.
