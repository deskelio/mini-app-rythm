import { defineConfig } from 'vite'

export default defineConfig({
    build: {
        lib: {
            entry: {
                entry: 'src/entry.tsx',
                manifest: 'src/manifest.ts',
                translations: 'src/translations.ts'
            },
            formats: ['es']
        },
        rolldownOptions: {
            external: (id) => !id.startsWith('.') && [
                '@deskelio/ui', 'react', 'react-dom', 'react-icons', 'react-i18next',
                'i18next', 'motion', 'three', 'howler', 'culori', 'clsx', 'tailwind-merge'
            ].some((name) => id === name || id.startsWith(name + '/'))
        }
    }
});
