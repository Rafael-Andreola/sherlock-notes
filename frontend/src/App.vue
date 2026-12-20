<script setup lang="ts">
import { ref } from "vue";
import EntryView from "./views/EntryView.vue";
import SessionView from "./views/SessionView.vue";
import { getAuth } from "./services/auth";
import type { AuthData } from "./models/domain";

const auth = ref<AuthData | null>(getAuth());

function enterSession(nextAuth: AuthData): void {
  auth.value = nextAuth;
}
</script>

<template>
  <EntryView v-if="!auth" @authenticated="enterSession" />
  <SessionView v-else :auth="auth" @logged-out="auth = null" />
</template>
