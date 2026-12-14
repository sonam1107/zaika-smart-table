import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, the React app (port 5173) forwards /api and live updates to the server (port 5000).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:5000',
      '/socket.io': { target: 'http://localhost:5000', ws: true }
    }
  }
});
