<script setup lang="ts">
import { ref } from "vue";
import AppDialog from "./components/AppDialog.vue";
import UpdateNotice from "./components/UpdateNotice.vue";
import CaseListView from "./views/CaseListView.vue";
import SessionView from "./views/SessionView.vue";
import { applyTheme, darkMode } from "./services/theme";
import type { AuthData } from "./models/domain";

// The app always starts at the case list.
const auth = ref<AuthData | null>(null);

applyTheme(darkMode.value);

function enterSession(nextAuth: AuthData): void {
  auth.value = nextAuth;
}
</script>

<template>
  <SessionView v-if="auth" :auth="auth" @logged-out="auth = null" />
  <CaseListView v-else @opened="enterSession" />
  <UpdateNotice />
  <AppDialog />
</template>
