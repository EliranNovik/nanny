import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
function servePublicServiceWorker() {
    return {
        name: 'serve-public-service-worker',
        configureServer: function (server) {
            server.middlewares.use(function (req, res, next) {
                var _a;
                var url = (_a = req.url) === null || _a === void 0 ? void 0 : _a.split('?')[0];
                if (url !== '/sw.js') {
                    next();
                    return;
                }
                var filePath = path.resolve(__dirname, 'public/sw.js');
                res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
                fs.createReadStream(filePath).pipe(res);
            });
        },
    };
}
// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react(), servePublicServiceWorker()],
    server: {
        port: 5175,
        host: '0.0.0.0', // Allow external connections for ngrok
        allowedHosts: [
            '1528-2a00-a041-f229-9200-d412-a218-85b1-3796.ngrok-free.app',
            '59b3-2a00-a041-f229-9200-211f-de6c-3c1e-20.ngrok-free.app',
            'c46872e6d739.ngrok-free.app',
            '9538501d3d45.ngrok-free.app',
            '.ngrok-free.app', // Allow all ngrok subdomains
        ],
        // Same-origin API calls in dev — avoids CORS when backend is on :4000
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:4000',
                changeOrigin: true,
            },
        },
    },
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
        },
    },
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    "react-vendor": ["react", "react-dom", "react-router-dom"],
                    "supabase": ["@supabase/supabase-js"],
                    "query": ["@tanstack/react-query"],
                    "i18n": ["i18next", "react-i18next"],
                    "icons": ["lucide-react"],
                },
            },
        },
    },
    // Public directory files are automatically copied to dist
    publicDir: 'public',
});
