<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { X } from "@lucide/vue";
import { TOOLS } from "../board/shortcuts";
import { isSolo } from "../services/desktop";
import { appVersion } from "../services/version";

const emit = defineEmits<{ close: [] }>();
const closeButton = ref<HTMLButtonElement | null>(null);

const tools = ["select", "text", "shape", "frame", "pin", "string", "drawing", "pan"].map((id) => ({ id, ...TOOLS[id] }));

const sections = [
  { title: "Quadro", items: [
    "Cole um print com Ctrl+V.",
    "Com Texto ou Forma, clique em uma área vazia para criar, ou arraste para definir o tamanho.",
    "Com Selecionar, dois cliques em uma área vazia criam um texto.",
    "Com Desenho livre (D), escolha na barra do topo a cor, o traço (contínuo, tracejado ou pontilhado) e a espessura.",
    "A barra do topo mostra as opções da ferramenta. Com um objeto selecionado, mostra as propriedades dele.",
    "O botão direito em um objeto permite copiar o ID, editar, duplicar ou excluir.",
    "Arraste com o botão do meio do mouse para mover o quadro, com qualquer ferramenta e sobre qualquer item. Com Selecionar, arrastar uma área vazia também move.",
    "Use a roda do mouse para o zoom.",
    "Arraste até a borda para o quadro andar junto, ao mover, redimensionar, desenhar ou selecionar uma área.",
    "A lupa no topo (Ctrl+F) busca nos textos, rótulos e legendas. Enter vai até o próximo resultado.",
    "Os botões no canto inferior direito mudam o zoom, voltam a 100% e enquadram tudo. Um caso abre já enquadrado.",
    "O último botão desse canto salva o quadro inteiro como imagem (PNG) ou PDF.",
  ] },
  ...(isSolo ? [{ title: "Captura e caixa de entrada", items: [
    "Em qualquer programa, copie um texto ou um print (no Windows, Win+Shift+S) e aperte Ctrl+Alt+S. O app precisa estar aberto, mesmo minimizado.",
    "A captura vai para a caixa de entrada, o botão com a bandeja no topo. A caixa é a mesma para todos os casos.",
    "Arraste uma captura da caixa para o quadro, ou use o botão para colocá-la no centro da tela. Ctrl+Z devolve à caixa.",
    "Na engrenagem, desligue Captura e caixa de entrada para soltar o atalho e esconder a caixa. O que já está nela é guardado.",
  ] }] : []),
  { title: "Seleção e edição", items: [
    "Ctrl+clique adiciona ou remove da seleção; Shift+arrastar seleciona uma área.",
    "Ctrl+C e Ctrl+V copiam objetos, Delete exclui, Ctrl+Z desfaz e Ctrl+Y refaz.",
    "Esc cancela o que está aberto e volta para Selecionar.",
  ] },
  { title: "Texto", items: [
    "Dois cliques editam. Enter salva e Shift+Enter quebra a linha.",
    "Selecione um texto e puxe as alças laterais para mudar a largura.",
    "Com vários textos selecionados, fonte, tamanho, cor, negrito e itálico valem para todos.",
    "# Título, **negrito**, *itálico* e - item de lista.",
    "- [ ] tarefa e - [x] tarefa feita viram caixas que você marca com um clique.",
    "#id cria um link para um objeto do quadro, com o nome dele. Para escrever outro nome: [nome](#id).",
    "O botão direito em um objeto mostra em Relacionados os textos com link para ele. Clique em um para ir até ele.",
  ] },
  { title: "Imagens", items: [
    "Arraste arquivos de imagem do computador para o quadro, um ou vários de uma vez.",
    "Dois cliques editam a legenda.",
    "Na barra do topo: moldura polaroid ou instantânea, legenda e X vermelho.",
    "A aba Imagens reúne as imagens do caso: clique para ampliar ou use a mira para ir até ela no quadro.",
    "Na aba Imagens, o rótulo de uma imagem é o nome que os links para ela mostram.",
  ] },
  { title: "Molduras", items: [
    "Com a ferramenta Moldura (F), arraste uma área vazia para desenhar.",
    "Arraste a moldura pela borda ou pelo nome: o que está dentro dela vai junto.",
    "Dois cliques no nome ou na borda renomeiam. A busca também encontra esse nome.",
    "Excluir a moldura mantém o que está dentro.",
  ] },
  { title: "Alfinetes e linhas", items: [
    "O alfinete prende no item embaixo dele e acompanha quando o item se move.",
    "Para ligar dois alfinetes, arraste de um até o outro ou clique em um e depois no outro.",
    "O botão direito em um objeto com alfinete mostra os objetos que as linhas ligam a ele. Clique em um para ir até ele.",
  ] },
  { title: isSolo ? "Casos" : "Pistas e casos", items: [
    ...(isSolo ? [] : ["A aba Pistas guarda cada pista com a própria mesa."]),
    "Na engrenagem você renomeia o caso, escolhe o ícone e liga o modo escuro, que também tem um botão na tela Meus casos.",
    ...(isSolo ? ["Na lista de casos, exporte um caso para um arquivo de backup, com as imagens. Importar caso o traz de volta como um caso novo."] : []),
  ] },
  ...(isSolo ? [{ title: "Atualizações", items: [
    "O app instalado procura versões novas sozinho e as baixa em segundo plano.",
    "O botão ao lado do modo escuro, na lista de casos, mostra um check quando não há versão nova (clique para procurar de novo) e vira Atualizar quando houver uma pronta.",
    "Quando uma estiver pronta, escolha Reiniciar e atualizar, ou apenas feche o app. Seus casos são mantidos.",
  ] }] : []),
];

// Capturing keeps the board shortcuts, such as Delete, from acting behind the page.
function onKey(event: KeyboardEvent): void {
  event.stopPropagation();
  if (event.key === "Escape") emit("close");
}

onMounted(() => {
  window.addEventListener("keydown", onKey, true);
  closeButton.value?.focus();
});
onUnmounted(() => window.removeEventListener("keydown", onKey, true));
</script>

<template>
  <div class="help-overlay" @click.self="emit('close')">
    <section class="help-page" role="dialog" aria-modal="true" aria-labelledby="help-title">
      <header>
        <h2 id="help-title">Funcionalidades <span v-if="appVersion" class="app-version">Versão {{ appVersion }}</span></h2>
        <button ref="closeButton" type="button" class="help-close" title="Fechar" aria-label="Fechar" @click="emit('close')"><X :size="18" /></button>
      </header>
      <div class="help-sections">
        <article>
          <h3>Atalhos</h3>
          <ul class="help-shortcuts">
            <li v-for="tool in tools" :key="tool.id"><kbd>{{ tool.key }}</kbd>{{ tool.label }}</li>
            <li><kbd>Ctrl+F</kbd>Buscar no caso</li>
            <li v-if="isSolo"><kbd>Ctrl+Alt+S</kbd>Capturar o que foi copiado, mesmo de outro programa</li>
          </ul>
        </article>
        <article v-for="section in sections" :key="section.title">
          <h3>{{ section.title }}</h3>
          <ul>
            <li v-for="item in section.items" :key="item">{{ item }}</li>
          </ul>
        </article>
      </div>
    </section>
  </div>
</template>
