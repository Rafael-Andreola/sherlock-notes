<script setup lang="ts">
import { msg, t } from "../services/i18n";
import { onMounted, onUnmounted, ref } from "vue";
import { X } from "@lucide/vue";
import { TOOLS } from "../board/shortcuts";
import { FEEDBACK_URL } from "../services/feedback";
import { appVersion } from "../services/version";

const emit = defineEmits<{ close: [] }>();
const closeButton = ref<HTMLButtonElement | null>(null);

const tools = ["select", "text", "shape", "frame", "pin", "string", "drawing", "pan"].map((id) => ({ id, ...TOOLS[id] }));

const sections = [
  { title: msg("Quadro"), items: [
    msg("Cole um print com Ctrl+V."),
    msg("Com Texto ou Forma, clique em uma área vazia para criar, ou arraste para definir o tamanho."),
    msg("Com Selecionar, dois cliques em uma área vazia criam um texto."),
    msg("Com Desenho livre (D), escolha na barra do topo a cor, o traço (contínuo, tracejado ou pontilhado) e a espessura."),
    msg("A barra do topo mostra as opções da ferramenta. Com um objeto selecionado, mostra as propriedades dele."),
    msg("O botão direito em um objeto permite copiar o ID, editar, duplicar ou excluir."),
    msg("Arraste com o botão do meio do mouse para mover o quadro, com qualquer ferramenta e sobre qualquer item. Com Selecionar, arrastar uma área vazia também move."),
    msg("Use a roda do mouse para o zoom."),
    msg("Arraste até a borda para o quadro andar junto, ao mover, redimensionar, desenhar ou selecionar uma área."),
    msg("A lupa no topo (Ctrl+F) busca nos textos, rótulos e legendas. Enter vai até o próximo resultado."),
    msg("Os botões no canto inferior direito mudam o zoom, voltam a 100% e enquadram tudo. Um caso abre já enquadrado."),
    msg("O último botão desse canto salva o quadro inteiro como imagem (PNG) ou PDF."),
  ] },
  { title: msg("Captura e caixa de entrada"), items: [
    msg("Em qualquer programa, copie um texto ou um print (no Windows, Win+Shift+S) e aperte Ctrl+Alt+S. O app precisa estar aberto, mesmo minimizado."),
    msg("A captura vai para a caixa de entrada, o botão com a bandeja no topo. A caixa é a mesma para todos os casos."),
    msg("Arraste uma captura da caixa para o quadro, ou use o botão para colocá-la no centro da tela. Ctrl+Z devolve à caixa."),
    msg("Na engrenagem, desligue Captura e caixa de entrada para soltar o atalho e esconder a caixa. O que já está nela é guardado."),
  ] },
  { title: msg("Seleção e edição"), items: [
    msg("Ctrl+clique adiciona ou remove da seleção; Shift+arrastar seleciona uma área."),
    msg("Ctrl+C e Ctrl+V copiam objetos, Delete exclui, Ctrl+Z desfaz e Ctrl+Y refaz."),
    msg("Esc cancela o que está aberto e volta para Selecionar."),
  ] },
  { title: msg("Texto"), items: [
    msg("Dois cliques editam. Enter salva e Shift+Enter quebra a linha."),
    msg("Selecione um texto e puxe as alças laterais para mudar a largura."),
    msg("Com vários textos selecionados, fonte, tamanho, cor, negrito e itálico valem para todos."),
    msg("# Título, **negrito**, *itálico* e - item de lista."),
    msg("- [ ] tarefa e - [x] tarefa feita viram caixas que você marca com um clique."),
    msg("#id cria um link para um objeto do quadro, com o nome dele. Para escrever outro nome: [nome](#id)."),
    msg("O botão direito em um objeto mostra em Relacionados os textos com link para ele. Clique em um para ir até ele."),
  ] },
  { title: msg("Imagens"), items: [
    msg("Arraste arquivos de imagem do computador para o quadro, um ou vários de uma vez."),
    msg("Dois cliques editam a legenda."),
    msg("Na barra do topo: moldura polaroid ou instantânea, legenda e X vermelho."),
    msg("A aba Imagens reúne as imagens do caso: clique para ampliar ou use a mira para ir até ela no quadro."),
    msg("Na aba Imagens, o rótulo de uma imagem é o nome que os links para ela mostram."),
  ] },
  { title: msg("Molduras"), items: [
    msg("Com a ferramenta Moldura (F), arraste uma área vazia para desenhar."),
    msg("Arraste a moldura pela borda ou pelo nome: o que está dentro dela vai junto."),
    msg("Dois cliques no nome ou na borda renomeiam. A busca também encontra esse nome."),
    msg("Excluir a moldura mantém o que está dentro."),
  ] },
  { title: msg("Alfinetes e linhas"), items: [
    msg("O alfinete prende no item embaixo dele e acompanha quando o item se move."),
    msg("Para ligar dois alfinetes, arraste de um até o outro ou clique em um e depois no outro."),
    msg("O botão direito em um objeto com alfinete mostra os objetos que as linhas ligam a ele. Clique em um para ir até ele."),
  ] },
  { title: msg("Casos"), items: [
    msg("Na engrenagem você renomeia o caso, escolhe o ícone e liga o modo escuro, que também tem um botão na tela Meus casos."),
    msg("Na lista de casos, exporte um caso para um arquivo de backup, com as imagens. Importar caso o traz de volta como um caso novo."),
    msg("O idioma é escolhido no botão do topo da lista de casos ou na engrenagem do caso. Os textos que você escreve não mudam."),
  ] },
  { title: msg("Atualizações"), items: [
    msg("O app instalado procura versões novas sozinho e as baixa em segundo plano."),
    msg("O botão no topo da lista de casos, ao lado do idioma, mostra um check quando não há versão nova (clique para procurar de novo) e vira Atualizar quando houver uma pronta."),
    msg("Quando uma estiver pronta, escolha Reiniciar e atualizar, ou apenas feche o app. Seus casos são mantidos."),
  ] },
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
        <h2 id="help-title">{{ t('Funcionalidades') }} <span v-if="appVersion" class="app-version">{{ t('Versão {version}', { version: appVersion }) }}</span></h2>
        <button ref="closeButton" type="button" class="help-close" :title="t('Fechar')" :aria-label="t('Fechar')" @click="emit('close')"><X :size="18" /></button>
      </header>
      <p class="help-feedback">{{ t('Achou um bug ou tem uma ideia?') }} <a :href="FEEDBACK_URL" target="_blank" rel="noopener">{{ t('Conte nas issues do GitHub') }}</a>.</p>
      <div class="help-sections">
        <article>
          <h3>{{ t('Atalhos') }}</h3>
          <ul class="help-shortcuts">
            <li v-for="tool in tools" :key="tool.id"><kbd>{{ tool.key }}</kbd>{{ t(tool.label) }}</li>
            <li><kbd>Ctrl+F</kbd>{{ t('Buscar no caso') }}</li>
            <li><kbd>Ctrl+Alt+S</kbd>{{ t('Capturar o que foi copiado, mesmo de outro programa') }}</li>
          </ul>
        </article>
        <article v-for="section in sections" :key="section.title">
          <h3>{{ t(section.title) }}</h3>
          <ul>
            <li v-for="item in section.items" :key="item">{{ t(item) }}</li>
          </ul>
        </article>
      </div>
    </section>
  </div>
</template>
