<script setup lang="ts">
import { ref } from "vue";
import type { AuthData } from "../models/domain";
import { apiRequest } from "../services/api";
import { getMyCases, removeMyCase, saveAuth } from "../services/auth";

const emit = defineEmits<{ authenticated: [auth: AuthData] }>();
const error = ref("");
const activeTab = ref<"create" | "join">("create");
const submitting = ref(false);
const myCasesOpen = ref(false);
const myCases = ref(getMyCases());

async function openMyCase(auth: AuthData): Promise<void> {
  try {
    const session = await apiRequest<AuthData["session"]>(`/api/sessions/${auth.session.id}`, {
      headers: { Authorization: `Bearer ${auth.token}` },
    });
    if (session.status !== "active") {
      removeMyCase(auth.session.id);
      myCases.value = getMyCases();
      error.value = "Este caso foi encerrado.";
      return;
    }
    saveAuth(auth);
    emit("authenticated", auth);
  } catch {
    removeMyCase(auth.session.id);
    myCases.value = getMyCases();
    error.value = "Este caso não está mais disponível neste navegador.";
  }
}

async function createSession(event: Event): Promise<void> {
  const form = event.currentTarget as HTMLFormElement;
  const data = new FormData(form);
  error.value = "";
  submitting.value = true;

  try {
    const auth = await apiRequest<AuthData>("/api/sessions", {
      method: "POST",
      body: JSON.stringify({
        name: data.get("name"),
        master_name: data.get("master_name"),
        master_password: data.get("master_password"),
      }),
    });
    saveAuth(auth);
    emit("authenticated", auth);
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : "Falha ao criar a sessão";
  } finally {
    submitting.value = false;
  }
}

async function joinSession(event: Event): Promise<void> {
  const form = event.currentTarget as HTMLFormElement;
  const data = new FormData(form);
  error.value = "";
  submitting.value = true;

  try {
    const auth = await apiRequest<AuthData>("/api/sessions/join", {
      method: "POST",
      body: JSON.stringify({
        access_code: data.get("access_code"),
        display_name: data.get("display_name"),
        password: data.get("password"),
      }),
    });
    saveAuth(auth);
    emit("authenticated", auth);
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : "Falha ao entrar na sessão";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="shell">
    <section class="entry-layout">
      <button
        type="button"
        class="my-cases-button"
        :aria-expanded="myCasesOpen"
        aria-controls="my-cases-panel"
        @click="myCasesOpen = !myCasesOpen"
      >
        <span aria-hidden="true">▦</span>
        <span>Meus casos</span>
        <strong v-if="myCases.length">{{ myCases.length }}</strong>
      </button>

      <aside class="brand-block">
        <div class="brand-mark" aria-hidden="true"><span>S</span></div>
        <p class="eyebrow">Servidor local</p>
        <h1>sherlock-notes</h1>
        <p class="brand-description">Monte pistas, ligue evidências e mantenha a investigação organizada.</p>
        <div class="brand-meta">
          <span><i></i>Serviço disponível</span>
          <span>Modo local</span>
        </div>
      </aside>

      <aside v-if="myCasesOpen" id="my-cases-panel" class="my-cases-panel" aria-label="Meus casos">
        <header>
          <div>
            <p class="eyebrow">Sessões abertas</p>
            <h2>Meus casos</h2>
          </div>
          <button type="button" aria-label="Fechar meus casos" @click="myCasesOpen = false">×</button>
        </header>
        <div v-if="myCases.length" class="my-cases-list">
          <button
            v-for="item in myCases"
            :key="item.session.id"
            type="button"
            class="my-case-row"
            @click="openMyCase(item)"
          >
            <span>
              <strong>{{ item.session.name }}</strong>
              <small>{{ item.player.display_name }} · Aberto</small>
            </span>
            <b>Entrar</b>
          </button>
        </div>
        <p v-else class="my-cases-empty">Nenhum caso ativo criado neste navegador.</p>
      </aside>

      <section class="entry-card">
        <div class="entry-tabs" role="tablist" aria-label="Ações da sessão">
          <button type="button" role="tab" :class="{ active: activeTab === 'create' }" :aria-selected="activeTab === 'create'" @click="activeTab = 'create'">Criar sessão</button>
          <button type="button" role="tab" :class="{ active: activeTab === 'join' }" :aria-selected="activeTab === 'join'" @click="activeTab = 'join'">Entrar</button>
        </div>

        <form v-if="activeTab === 'create'" class="auth-form" @submit.prevent="createSession">
          <div class="form-heading">
            <p class="eyebrow">Nova investigação</p>
            <h2>Criar uma sessão</h2>
          </div>
          <label>Nome da sessão<input name="name" required maxlength="100" placeholder="Caso na estação" /></label>
          <label>Nome do mestre<input name="master_name" required maxlength="50" placeholder="Como você será identificado" /></label>
          <label>Senha do mestre<input name="master_password" type="password" required minlength="6" placeholder="Mínimo de 6 caracteres" /></label>
          <button type="submit" class="primary-button" :disabled="submitting">
            {{ submitting ? "Criando..." : "Criar como mestre" }}
          </button>
        </form>

        <form v-else class="auth-form" @submit.prevent="joinSession">
          <div class="form-heading">
            <p class="eyebrow">Participar</p>
            <h2>Entrar em uma sessão</h2>
          </div>
          <label>Código de acesso<input name="access_code" required maxlength="12" placeholder="Ex.: AB12CD" /></label>
          <label>Seu nome<input name="display_name" required maxlength="50" placeholder="Nome do personagem" /></label>
          <label>Sua senha<input name="password" type="password" required minlength="6" placeholder="Sua senha" /></label>
          <button type="submit" class="primary-button" :disabled="submitting">
            {{ submitting ? "Entrando..." : "Entrar na sessão" }}
          </button>
        </form>

        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </section>
    </section>
  </main>
</template>
