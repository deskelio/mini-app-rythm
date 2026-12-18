import { useImperativeHandle, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils/cn'
import { maxHealth, type RythmStats, type SpeedModifier } from '../../utils/chart'
import { RythmPerformance } from '../RythmHud'
import { ModifierLabel } from '../RythmModifiers'

const badgeStyle = 'inline-flex items-center gap-1 whitespace-nowrap border border-theme-border/70 bg-theme-panel/95 px-1.5 py-0.5 text-2xs font-bold leading-tight text-theme-text';

interface Bounds {
    left: number;
    top: number;
    width: number;
    height: number;
}

export interface RythmPlayfieldControls {
    update: (bounds: Bounds, remaining: number, timer: number) => void;
}

const corners = [
    'left-0 top-0 border-l-2 border-t-2',
    'right-0 top-0 border-r-2 border-t-2',
    'left-0 bottom-0 border-l-2 border-b-2',
    'right-0 bottom-0 border-r-2 border-b-2',
];

const RythmPlayfield = ({
    ref,
    stats,
    paused,
    speed,
    hardcore,
}: {
    ref?: React.Ref<RythmPlayfieldControls>;
    stats: RythmStats;
    paused: boolean;
    speed: SpeedModifier;
    hardcore: boolean;
}) => {
    const { t } = useTranslation(['rythm', 'translation']);
    const { health } = stats;
    const frame = useRef<HTMLDivElement>(null);
    const label = useRef<HTMLTimeElement>(null);
    const timerFill = useRef<HTMLDivElement>(null);

    useImperativeHandle(
        ref,
        () => ({
            update(bounds, remaining, timer) {
                const style = frame.current?.style;
                if (style) {
                    style.left = `${bounds.left * 100}%`;
                    style.top = `${bounds.top * 100}%`;
                    style.width = `${bounds.width * 100}%`;
                    style.height = `${bounds.height * 100}%`;
                    style.visibility = 'visible';
                }

                if (timerFill.current) {
                    timerFill.current.style.transform = `scaleX(${timer})`;
                }

                if (label.current) {
                    const seconds = Math.ceil(remaining);
                    const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
                    if (label.current.textContent !== text) {
                        label.current.textContent = text;
                        label.current.dateTime = `PT${seconds}S`;
                    }
                }
            },
        }),
        [],
    );

    return (
        <div
            ref={frame}
            className={cn('pointer-events-none invisible absolute', paused ? 'z-[15]' : 'z-[25]')}
        >
            {corners.map((corner) => (
                <span
                    key={corner}
                    aria-hidden
                    className={cn('absolute size-4 border-theme-text/80 sm:size-5', corner)}
                />
            ))}
            <RythmPerformance stats={stats} />
            <div className='absolute inset-x-7 top-0'>
                {(speed !== 1 || hardcore) && (
                    <div
                        aria-label={t('rythm.modifiers')}
                        role='group'
                        className='absolute bottom-full left-1/2 mb-9 flex w-max -translate-x-1/2 gap-1 sm:mb-11'
                    >
                        {speed !== 1 && (
                            <span className={badgeStyle}>
                                <ModifierLabel rate={speed} />
                            </span>
                        )}
                        {hardcore && (
                            <span className={badgeStyle}>
                                <ModifierLabel />
                            </span>
                        )}
                    </div>
                )}
                <time
                    ref={label}
                    aria-label={t('rythm.timeRemaining')}
                    className='absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-xs font-semibold leading-none tabular-nums text-theme-text sm:text-sm'
                />
                <div aria-hidden className='h-1 bg-theme-border/25'>
                    <div ref={timerFill} className='h-full origin-left bg-theme-accent' />
                </div>
            </div>
            <div className='absolute inset-x-7 bottom-0 flex'>
                <progress
                    max={maxHealth}
                    value={health}
                    aria-label={t('rythm.health')}
                    className={cn(
                        'h-1 w-full appearance-none bg-theme-border/25 [&::-webkit-progress-bar]:bg-transparent',
                        health <= 30
                            ? '[&::-moz-progress-bar]:bg-rose-400 [&::-webkit-progress-value]:bg-rose-400'
                            : '[&::-moz-progress-bar]:bg-emerald-400 [&::-webkit-progress-value]:bg-emerald-400',
                    )}
                />
            </div>
        </div>
    );
};

export default RythmPlayfield;
