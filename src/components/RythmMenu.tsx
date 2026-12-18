import { useTranslation } from 'react-i18next'
import { LuAudioWaveform, LuMinimize, LuPlay, LuRotateCcw, LuUpload } from 'react-icons/lu'
import { Button } from '@deskelio/ui'
import { cn } from '../utils/cn'
import type { AudioImportError } from '../utils/audio'
import {
    getAccuracy,
    getRank,
    type Difficulty,
    type RythmPhase,
    type RythmStats,
    type SpeedModifier,
} from '../utils/chart'

import RythmModifiers from './RythmModifiers'
import RythmDifficulty from './RythmDifficulty'
import RythmVolumeControl from './RythmVolumeControl'

const control =
    'border border-theme-border/60 text-theme-text hover:bg-theme-hover focus-visible:ring-2 focus-visible:ring-theme-accent';
const primary =
    'w-auto border border-theme-accent/70 bg-theme-accent/15 text-theme-text hover:bg-theme-accent/25 focus-visible:ring-2 focus-visible:ring-theme-accent';

interface MenuProps {
    phase: RythmPhase;
    filename?: string;
    analyzing: boolean;
    loading: boolean;
    graphicsError: boolean;
    importError: AudioImportError | null;
    approximate: boolean;
    noteCount: number;
    stats: RythmStats;
    difficulty: Difficulty;
    speed: SpeedModifier;
    hardcore: boolean;
    volume: number;
    onVolume: (value: number) => void;
    onImport: (file: File) => void;
    onExitFullscreen?: () => void;
    onDifficulty: (difficulty: Difficulty) => void;
    onSpeed: (speed: SpeedModifier) => void;
    onHardcore: () => void;
    onPlay: () => void;
    onResume: () => void;
    onMenu: () => void;
}

export const RythmMenu = ({
    phase,
    filename,
    analyzing,
    loading,
    graphicsError,
    importError,
    approximate,
    noteCount,
    stats,
    difficulty,
    speed,
    hardcore,
    volume,
    onVolume,
    onImport,
    onExitFullscreen,
    onDifficulty,
    onSpeed,
    onHardcore,
    onPlay,
    onResume,
    onMenu,
}: MenuProps) => {
    const { t, i18n } = useTranslation(['rythm', 'translation']);
    if (phase === 'playing') {
        return null;
    }

    if (phase === 'menu') {
        return (
            <section
                aria-label={t('rythm.title')}
                className='pointer-events-auto flex max-h-full w-full max-w-sm flex-col gap-3 overflow-y-auto border border-theme-border/60 bg-theme-panel/90 p-4 text-theme-text shadow-xl backdrop-blur-sm'
            >
                {!filename && (
                    <div className='flex flex-col items-center gap-3 py-4 text-center'>
                        <LuAudioWaveform size={40} aria-hidden className='text-theme-accent' />
                        <h1 className='text-2xl font-bold tracking-tight'>{t('rythm.title')}</h1>
                        <p className='text-sm text-theme-muted'>{t('rythm.noTrack')}</p>
                    </div>
                )}
                {onExitFullscreen && (
                    <div className='flex justify-end'>
                        <Button
                            type='button'
                            onClick={onExitFullscreen}
                            aria-label={t('rythm.leaveImmersive')}
                            title={t('rythm.leaveImmersive')}
                            className={cn(control, 'size-8 shrink-0 p-0')}
                        >
                            <LuMinimize size={15} aria-hidden />
                        </Button>
                    </div>
                )}
                <label
                    title={filename ?? t('rythm.importHelp')}
                    className={cn(
                        'inline-flex min-h-9 w-full min-w-0 shrink-0 cursor-pointer items-center justify-center gap-2 border border-theme-border/60 px-2 text-xs font-semibold hover:bg-theme-hover has-focus-visible:ring-2 has-focus-visible:ring-theme-accent',
                        !filename &&
                            'min-h-24 w-full flex-col justify-center gap-3 border-dashed bg-theme-accent/5 text-theme-highlight',
                        (analyzing || loading) && 'cursor-not-allowed opacity-50',
                    )}
                >
                    <LuUpload size={14} aria-hidden className='shrink-0' />
                    <span className='truncate'>
                        {analyzing ? t('rythm.analyzing') : (filename ?? t('rythm.importAudio'))}
                    </span>
                    <input
                        type='file'
                        aria-label={t(filename ? 'rythm.changeAudio' : 'rythm.importAudio')}
                        accept='audio/*,.mp3,.wav,.ogg,.m4a,.flac'
                        disabled={analyzing || loading}
                        className='sr-only'
                        onChange={(event) => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = '';
                            if (file) {
                                onImport(file);
                            }
                        }}
                    />
                </label>
                {!filename && (
                    <p className='text-center text-xs leading-relaxed text-theme-muted'>
                        {t('rythm.importHelp')}
                    </p>
                )}
                {importError && (
                    <p role='alert' className='text-xs text-red-200'>
                        {t(`rythm.importErrors.${importError}`)}
                    </p>
                )}
                <p role='status' className='sr-only'>
                    {analyzing
                        ? t('rythm.analyzing')
                        : filename
                          ? t(approximate ? 'rythm.approximateMap' : 'rythm.generatedMap', {
                                count: noteCount,
                            })
                          : t('rythm.importHelp')}
                </p>
                {filename && (
                    <>
                        <RythmDifficulty
                            difficulty={difficulty}
                            disabled={loading || analyzing}
                            onChange={onDifficulty}
                        />
                        <RythmModifiers
                            disabled={loading || analyzing}
                            speed={speed}
                            hardcore={hardcore}
                            volume={volume}
                            onSpeed={onSpeed}
                            onHardcore={onHardcore}
                            onVolume={onVolume}
                        />
                        <div className='flex justify-end'>
                            <Button
                                type='button'
                                loading={loading}
                                disabled={analyzing || graphicsError || !noteCount}
                                onClick={onPlay}
                                className={cn(primary, 'min-h-14 w-full gap-3 px-6 py-4 text-lg')}
                            >
                                <LuPlay size={23} aria-hidden />
                                {t('rythm.start')}
                            </Button>
                        </div>
                    </>
                )}
            </section>
        );
    }

    const paused = phase === 'paused';
    const accuracy = getAccuracy(stats, noteCount);
    const rank = getRank(accuracy);
    const percentage = new Intl.NumberFormat(i18n.resolvedLanguage, {
        style: 'percent',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(accuracy);
    return (
        <div className='flex w-full flex-col items-center gap-3 text-center text-theme-text'>
            <h2 className='text-lg font-bold'>
                {t(paused ? 'rythm.paused' : phase === 'failed' ? 'rythm.failed' : 'rythm.finished')}
            </h2>
            {!paused && (
                <div className='space-y-2'>
                    <p
                        aria-label={t('rythm.rank', { rank })}
                        className='text-6xl font-black leading-none tracking-widest text-theme-highlight sm:text-8xl'
                    >
                        {rank}
                    </p>
                    <p className='text-sm tabular-nums'>{t('rythm.finalAccuracy', { percentage })}</p>
                    <p className='text-xs'>{t('rythm.results', { ...stats })}</p>
                </div>
            )}
            {paused && (
                <div className='pointer-events-auto w-full max-w-xs'>
                    <RythmVolumeControl volume={volume} onVolume={onVolume} />
                </div>
            )}
            <div className='flex flex-wrap justify-center gap-2'>
                <Button
                    type='button'
                    loading={loading}
                    disabled={graphicsError}
                    onClick={paused ? onResume : onPlay}
                    className={cn(primary, 'py-2')}
                >
                    {paused ? <LuPlay size={15} aria-hidden /> : <LuRotateCcw size={15} aria-hidden />}
                    {t(paused ? 'rythm.resume' : 'rythm.replay')}
                </Button>
                <Button
                    type='button'
                    disabled={loading}
                    onClick={onMenu}
                    className={cn(control, 'w-auto py-2')}
                >
                    {t('rythm.menu')}
                </Button>
            </div>
        </div>
    );
};
