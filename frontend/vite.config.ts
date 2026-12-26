import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    // The app shows the CHANGELOG.md of the repository root.
    fs: { allow: [".", "../CHANGELOG.md"] },
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
});
