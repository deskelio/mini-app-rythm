import { useTranslation } from 'react-i18next'
import { LuCrosshair, LuFastForward, LuRewind } from 'react-icons/lu'
import { cn } from '../utils/cn'
import { Checkbox } from '@deskelio/ui'
import { speedModifiers, type SpeedModifier } from '../utils/chart'
import RythmVolumeControl from './RythmVolumeControl'

export const ModifierLabel = ({ rate }: { rate?: SpeedModifier }) => {
    const speed = speedModifiers.find((option) => option.rate === rate);
    const Icon = speed ? (speed.rate < 1 ? LuRewind : LuFastForward) : LuCrosshair;
    return (
        <>
            <Icon className='size-3 shrink-0' aria-hidden />
            <span>{speed?.label ?? 'HARDCORE'}</span>
        </>
    );
};

interface Props {
    disabled: boolean;
    speed: SpeedModifier;
    hardcore: boolean;
    volume: number;
    onSpeed: (speed: SpeedModifier) => void;
    onHardcore: () => void;
    onVolume: (value: number) => void;
}

const rates: SpeedModifier[] = [0.7, 0.85, 1, 1.15, 1.3, 1.5];

const RythmModifiers = ({
    disabled,
    speed,
    hardcore,
    volume,
    onSpeed,
    onHardcore,
    onVolume,
}: Props) => {
    const { t, i18n } = useTranslation(['rythm', 'translation']);

    return (
        <fieldset
            disabled={disabled}
            className='flex min-w-0 flex-col gap-4 border-t border-theme-border/30 pt-3 disabled:opacity-50'
        >
            <legend className='px-2 text-xs uppercase tracking-[0.2em] text-theme-muted'>
                {t('rythm.modifiers')}
            </legend>
            <div className='flex flex-col gap-2'>
                <p className='text-xs text-theme-muted'>{t('rythm.speed')}</p>
                <div role='group' aria-label={t('rythm.speed')} className='grid grid-cols-3 gap-1.5'>
                    {rates.map((rate) => (
                        <button
                            key={rate}
                            type='button'
                            aria-pressed={speed === rate}
                            onClick={() => onSpeed(rate)}
                            className={cn(
                                'flex min-h-10 items-center justify-center gap-1.5 border px-2 text-xs tabular-nums focus-visible:ring-2 focus-visible:ring-theme-accent disabled:cursor-not-allowed',
                                speed === rate
                                    ? 'border-theme-accent bg-theme-accent/15 text-theme-highlight'
                                    : 'border-theme-border/30 text-theme-muted hover:border-theme-accent/60 hover:bg-theme-hover',
                            )}
                        >
                            {rate < 1 ? (
                                <LuRewind size={13} aria-hidden />
                            ) : rate > 1 ? (
                                <LuFastForward size={13} aria-hidden />
                            ) : null}
                            ×{rate.toLocaleString(i18n.resolvedLanguage)}
                        </button>
                    ))}
                </div>
            </div>
            <Checkbox
                checked={hardcore}
                onChange={onHardcore}
                label={
                    <span className='flex items-center gap-3'>
                        <LuCrosshair size={20} aria-hidden className='shrink-0 text-theme-accent' />
                        <span className='flex flex-col gap-1'>
                            <span className='font-semibold tracking-wider'>HARDCORE</span>
                            <span className='leading-relaxed text-theme-muted'>
                                {t('rythm.hardcoreHelp')}
                            </span>
                        </span>
                    </span>
                }
                className={cn(
                    'min-h-11 w-full flex-row-reverse justify-between border p-3',
                    hardcore
                        ? 'border-theme-accent bg-theme-accent/10'
                        : 'border-theme-border/30 hover:bg-theme-hover',
                )}
            />
            <RythmVolumeControl volume={volume} onVolume={onVolume} />
        </fieldset>
    );
};

export default RythmModifiers;
