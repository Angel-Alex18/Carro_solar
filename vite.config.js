import { defineConfig } from "vite";
import { resolve } from "node:path";

// Compatible con Vite 5 y Vite 8 (solo opciones comunes a ambas): ver docs/INTEGRACION_STEAM.md (SUB-02.04).
export default defineConfig({
  base: "./",
  // Una sola copia del motor 3D aunque otra parte de la compilación compartida también lo importe (SUB-02.06).
  resolve: { dedupe: ["@babylonjs/core", "@babylonjs/loaders"] },
  server: {
    open: false,
    // La API de demostración (identidad, guardado, entregas) corre en server/servidor.mjs: `npm run servidor`.
    proxy: { "/api": { target: `http://localhost:${process.env.CARRO_API_PUERTO || 3300}`, changeOrigin: false } }
  },
  build: {
    chunkSizeWarningLimit: 9000,
    // Entradas de compilación: la aplicación y las páginas de demostración (SUB-02.08). En STEAM solo se registra index.html.
    rollupOptions: { input: { carro: resolve(import.meta.dirname ?? ".", "index.html"), sesion: resolve(import.meta.dirname ?? ".", "sesion.html"), catalogo: resolve(import.meta.dirname ?? ".", "catalogo.html") } }
  }
});
