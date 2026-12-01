import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: {
    open: false
  },
  build: {
    chunkSizeWarningLimit: 9000
  }
});
