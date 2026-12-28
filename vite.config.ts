import { defineConfig } from 'vite';

// Caminhos relativos permitem publicar em https://<usuario>.github.io/<repo>/
// sem precisar trocar configuração entre dev, preview e Pages.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
  },
  worker: {
    format: 'es',
  },
});
