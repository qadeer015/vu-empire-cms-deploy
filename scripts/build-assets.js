const path = require('path');
const esbuild = require('esbuild');

const publicDir = path.resolve(__dirname, '../public');

Promise.all([
    esbuild.build({
        entryPoints: [path.join(publicDir, 'javascript/controllers/index.mjs')],
        bundle: true,
        minify: true,
        format: 'iife',
        target: 'es2020',
        outfile: path.join(publicDir, 'assets/dist/js/bundle.js'),
    }),
    esbuild.build({
        entryPoints: [path.join(__dirname, 'frontend.css')],
        bundle: true,
        minify: true,
        assetNames: 'fonts/[name]-[hash]',
        loader: {
            '.woff': 'file',
            '.woff2': 'file',
        },
        outfile: path.join(publicDir, 'assets/dist/css/bundle.css'),
    }),
]).catch((error) => {
    console.error('Failed to build frontend assets:', error);
    process.exitCode = 1;
});
