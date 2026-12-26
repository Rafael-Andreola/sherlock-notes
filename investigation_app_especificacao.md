# sherlock-notes — Documento de visão e especificação

**Versão:** 2.0
**Data:** 24/12/2026
**Status:** Especificação vigente

A versão 1.0, focada em RPG de mesa, descreve um modo futuro. Ela e o código desse modo estão na branch `mesa-rpg`.

---

## 1. Visão geral

O sherlock-notes é um **caderno de detetive para desktop**, usado ao lado de um jogo para resolver enigmas. O jogador captura o que viu, organiza as pistas, liga umas às outras, registra hipóteses e retoma o raciocínio em outra partida.

### Princípios

1. **Local:** tudo fica no computador do usuário, sem nuvem, conta ou internet.
2. **Uso solo primeiro:** abrir o app e trabalhar, sem criar sessão nem digitar senha.
3. **Desktop primeiro:** o alvo inicial é o aplicativo Electron no Windows.
4. **Não atrapalhar o jogo:** capturar uma pista deve levar um gesto.
5. **Genérico:** serve para qualquer jogo, sem integração com jogos específicos.
6. **Simples:** um único processo FastAPI, SQLite e arquivos locais.

### Fora do escopo inicial

- Modo de mesa (mestre e jogadores) como fluxo principal.
- Celular, tablet e acesso por rede local.
- WebSocket, colaboração em tempo real, IndexedDB, Service Worker e PWA.
- Leitura de memória, arquivos ou dados internos dos jogos.
- Resolução automática de enigmas.

---

## 2. Conceitos

| Conceito | Descrição |
|---|---|
| Caso | Um jogo ou um mistério. É a unidade que se abre, retoma e arquiva. |
| Pista | Informação coletada: print, texto, imagem ou documento, com recortes e anotações. |
| Caixa de entrada | Capturas do caso ainda não organizadas. |
| Quadro | Plano visual do caso, onde pistas são posicionadas e ligadas por alfinetes e linhas. |
| Pergunta | Algo em aberto ("qual é o código do cofre?"), ligado às pistas relacionadas. |
| Hipótese | Resposta possível a uma pergunta: aberta, confirmada ou refutada. |
| Nota | Texto livre do caso. |

Uma pista é a informação; o elemento no quadro é apenas uma representação dela. A mesma pista pode aparecer em vários lugares sem duplicar o conteúdo.

Status de uma pista: **nova**, **em análise**, **usada** ou **descartada**.

---

## 3. Funcionalidades

### 3.1 Casos

- Criar, renomear, arquivar e excluir casos.
- A tela inicial lista os casos, do mais recente para o mais antigo.

### 3.2 Captura rápida

- Atalho global que captura a tela sem sair do jogo e envia a imagem para a caixa de entrada do caso aberto.
- Colar imagem ou texto com `Ctrl+V`.
- Recortar a captura depois, preservando o original.

### 3.3 Pistas

- Título, descrição, status, etiquetas e anexos.
- Detalhe da pista com mesa própria para recortes e anotações.
- Busca por texto e filtro por status e etiqueta.

### 3.4 Quadro

- Texto, formas, desenho livre e imagens com moldura e legenda.
- Alfinetes coloridos ligados por linhas coloridas.
- Mover, redimensionar, rotacionar, zoom, pan e desfazer.
- Levar uma pista para o quadro mantendo o vínculo com ela.

### 3.5 Perguntas e hipóteses

- Registrar perguntas e ligá-las a pistas.
- Registrar hipóteses e marcar o resultado.
- Ver o que ainda está em aberto no caso.

### 3.6 Extras

- Janela sempre por cima.
- Decifradores: César, A1Z26 e Morse.
- Exportar, importar e fazer backup de um caso.

---

## 4. Arquitetura

```text
Electron (janela e atalho global)
   -> FastAPI em 127.0.0.1, porta livre
        -> SQLite
        -> sistema de arquivos (capturas e anexos)
   -> frontend Vue 3 + Konva.js compilado
```

O Electron inicia o backend, espera `GET /api/health` e carrega a interface. No app instalado, os dados ficam na pasta de dados do usuário do Windows.

### 4.1 Tecnologias

Electron, Python, FastAPI, SQLite, TypeScript, Vue 3, Vite e Konva.js.

### 4.2 Reaproveitamento do que já existe

| Hoje no código | Uso no modo solo |
|---|---|
| `sessions` | Caso |
| `players` com papel `master` | Perfil local, criado automaticamente |
| `evidences` e `evidence_elements` | Pista e sua mesa de detalhe; hoje sem tela, mantidas para casos e backups antigos |
| `visibility_status` | Sem uso no modo solo; o status da pista é um campo novo |
| `investigation_boards` e `board_elements` | Quadro do caso |
| Colunas de código de acesso e senha | Sem uso; o modo de mesa está na branch `mesa-rpg` |

Os nomes internos podem continuar como estão na primeira etapa. A interface usa os nomes desta especificação.

### 4.3 Segurança

- O backend do app desktop escuta somente em `127.0.0.1`.
- A entrada sem senha só pode existir quando o backend é iniciado pelo app desktop. Um servidor exposto na rede não deve oferecê-la.
- Uploads e capturas têm limites de tamanho e tipos permitidos, com nomes internos gerados pelo app.
- O app captura a tela apenas quando o usuário aciona o atalho.

---

## 5. Plano de implementação

| Etapa | Entrega | Concluída quando |
|---|---|---|
| 1. Modo solo | Perfil local automático e lista de casos como tela inicial | Abrir o app e entrar em um caso sem digitar credenciais, com os casos existentes preservados |
| 2. Captura rápida | Atalho global e caixa de entrada | Um print feito com o jogo em primeiro plano aparece no caso aberto |
| 3. Ferramentas de enigma | Status, etiquetas, busca, perguntas e hipóteses | É possível ver o que está em aberto e quais pistas sustentam cada hipótese |
| 4. Extras e distribuição | Sempre por cima, decifradores, backup e instalador | O instalador funciona em um Windows sem Python instalado |
| Futuro | Modo de mesa (RPG) | Ver a especificação na branch `mesa-rpg` |

---

## 6. Riscos e pontos a decidir

- Jogos em tela cheia exclusiva podem impedir o atalho ou a captura. Testar cedo na etapa 2.
- O instalador depende de um Python portátil em `resources/python/`, que ainda precisa ser preparado.
- Qual será o atalho padrão e se ele poderá ser configurado.
- Se a captura pega a tela inteira, a janela ativa ou uma região escolhida.
- Se haverá reconhecimento de texto (OCR) local nas capturas.
