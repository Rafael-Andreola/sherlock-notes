<script setup lang="ts">
import { ref } from "vue";
import AppDialog from "./components/AppDialog.vue";
import UpdateNotice from "./components/UpdateNotice.vue";
import CaseListView from "./views/CaseListView.vue";
import EntryView from "./views/EntryView.vue";
import SessionView from "./views/SessionView.vue";
import { getAuth } from "./services/auth";
import { isSolo } from "./services/desktop";
import type { AuthData } from "./models/domain";

// The desktop app always starts at the case list; table mode resumes the stored session.
const auth = ref<AuthData | null>(isSolo ? null : getAuth());

document.documentElement.classList.toggle("dark-theme", localStorage.getItem("sherlock-notes-theme") === "dark");

function enterSession(nextAuth: AuthData): void {
  auth.value = nextAuth;
}
</script>

<template>
  <SessionView v-if="auth" :auth="auth" @logged-out="auth = null" />
  <CaseListView v-else-if="isSolo" @opened="enterSession" />
  <EntryView v-else @authenticated="enterSession" />
  <UpdateNotice />
  <AppDialog />
</template>
