import { createRoot } from 'react-dom/client'
import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import Rythm from '../src/entry'
import { loadTranslations } from '../src/translations'
import './styles.css'

async function start() {
    const requested = document.querySelector<HTMLMetaElement>('meta[name="deskelio-language"]')?.content;
    const language = requested || navigator.language.split('-')[0];
    const english = await loadTranslations('en');
    const translations = await loadTranslations(language);
    const lng = translations ? language : 'en';
    await i18next.use(initReactI18next).init({
        lng,
        fallbackLng: 'en',
        ns: ['rythm', 'translation'],
        defaultNS: 'rythm',
        resources: {
            en: { rythm: english ?? {} },
            ...(lng !== 'en' ? { [lng]: { rythm: translations ?? {} } } : {})
        },
        interpolation: { escapeValue: false }
    });
    document.documentElement.lang = lng;
    createRoot(document.getElementById('root')!).render(<Rythm />);
}

void start();
