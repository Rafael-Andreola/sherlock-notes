import "./services/fonts";
import "./styles.css";
import { guardFileDrops } from "./board/file-drop";
import { createApp } from "vue";
import App from "./App.vue";

guardFileDrops();
createApp(App).mount("#app");
