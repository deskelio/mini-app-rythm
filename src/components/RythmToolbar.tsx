import { useTranslation } from 'react-i18next'
import { LuAudioWaveform, LuMaximize, LuMinimize, LuPause } from 'react-icons/lu'
import { Button } from '@deskelio/ui'

const iconButton =
    'size-10 border border-theme-border/40 bg-theme-surface/80 p-0 text-theme-text hover:border-theme-accent focus-visible:ring-2 focus-visible:ring-theme-accent';
interface Props {
    filename?: string;
    fullscreen: boolean;
    playing: boolean;
    onToggleFullscreen: () => void;
    onPause: () => void;
}

const RythmToolbar = ({ filename, fullscreen, playing, onToggleFullscreen, onPause }: Props) => {
    const { t } = useTranslation(['rythm', 'translation']);
    const fullscreenLabel = t(fullscreen ? 'rythm.leaveImmersive' : 'rythm.immersive');
    return (
        <header className='pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-theme-panel/90 px-3 py-2 text-theme-text'>
            <div className='flex min-w-0 flex-1 items-center gap-3'>
                <LuAudioWaveform size={24} aria-hidden className='shrink-0 text-theme-accent' />
                <div className='min-w-0'>
                    <h1 className='text-xl font-bold tracking-tight'>{t('rythm.title')}</h1>
                    <p title={filename} className='truncate text-xs text-theme-muted'>
                        {filename ?? t('rythm.noTrack')}
                    </p>
                </div>
            </div>
            <div className='pointer-events-auto flex flex-wrap gap-2'>
                <Button
                    type='button'
                    className={iconButton}
                    disabled={!filename && !fullscreen}
                    onClick={onToggleFullscreen}
                    aria-pressed={fullscreen}
                    aria-label={fullscreenLabel}
                    title={fullscreenLabel}
                >
                    {fullscreen ? <LuMinimize size={17} aria-hidden /> : <LuMaximize size={17} aria-hidden />}
                </Button>
                {playing && (
                    <Button
                        type='button'
                        className={iconButton}
                        onClick={onPause}
                        aria-label={t('rythm.pause')}
                        title={t('rythm.pause')}
                    >
                        <LuPause size={17} aria-hidden />
                    </Button>
                )}
            </div>
        </header>
    );
};

export default RythmToolbar;
