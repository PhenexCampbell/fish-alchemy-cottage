import { defineConfig } from "vite";
export default defineConfig({
  server: {
    host: "127.0.0.1",
    port: 5274,
    proxy: {
      // 跟着 config.example.json / config.mjs 的默认端口走（3103）。
      // 本机生产实例用 config.local.json 覆盖成 3203 时，改这里或改配置都行。
      "/api": "http://127.0.0.1:3103",
      "/room-photo": "http://127.0.0.1:3103",
    },
  },
  build: {
    target: "es2022",
    rollupOptions: {
      output: {
        manualChunks: (id: string) =>
          id.includes("/phaser/") ? "phaser" : undefined,
      },
    },
  },
});
