import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { assetPreviewManifest } from './assetPreviewManifest.mjs';
import { buildVersion } from './buildVersion.mjs'
import { pwaInventory } from './pwaInventory.mjs'
const version = buildVersion()

const phasermsg = () => {
    return {
        name: 'phasermsg',
        buildStart() {
            process.stdout.write(`Building for production...\n`);
        },
        buildEnd() {
            const line = "---------------------------------------------------------";
            const msg = `❤️❤️❤️ Tell us about your game! - games@phaser.io ❤️❤️❤️`;
            process.stdout.write(`${line}\n${msg}\n${line}\n`);

            process.stdout.write(`✨ Done ✨\n`);
        }
    }
}

export default defineConfig({
    base: '/',
    define: {
        __ASSET_VERSION__: JSON.stringify(version),
    },
    plugins: [
        react(),
        assetPreviewManifest(),
        pwaInventory(version),
        phasermsg()
    ],
    logLevel: 'warning',
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    phaser: ['phaser']
                }
            }
        },
        minify: 'terser',
        terserOptions: {
            compress: {
                passes: 2
            },
            mangle: true,
            format: {
                comments: false
            }
        }
    }
});
