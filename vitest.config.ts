import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // Solo `src/`. Los tests de `supabase/functions/` NO entran aqui y no es un
    // olvido: son tests de Deno (importan de https://deno.land/ y usan el global
    // `Deno`), asi que vitest no puede ni cargarlos. Se ejecutan aparte con
    //   supabase functions test <nombre>
    // Hoy eso deja el test del webhook de Stripe sin correr en ningun sitio.
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
