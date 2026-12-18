import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { GiDeathSkull, GiDaemonSkull } from 'react-icons/gi'
import { FaSmile, FaRegSmile, FaMeh, FaRegMeh } from 'react-icons/fa'
import { cn } from '../utils/cn'
import { difficulties, type Difficulty } from '../utils/chart'

const difficultyIcons = {
    easy: { outline: FaRegSmile, filled: FaSmile },
    normal: { outline: FaRegMeh, filled: FaMeh },
    hard: { outline: GiDeathSkull, filled: GiDeathSkull },
    insane: { outline: GiDaemonSkull, filled: GiDaemonSkull },
};

interface Props {
    difficulty: Difficulty;
    disabled: boolean;
    onChange: (difficulty: Difficulty) => void;
}

const RythmDifficulty = ({ difficulty, disabled, onChange }: Props) => {
    const { t } = useTranslation(['rythm', 'translation']);
    const name = useId();

    return (
        <fieldset disabled={disabled} className='min-w-0'>
            <legend className='mb-3 text-xs font-semibold'>{t('rythm.difficulty')}</legend>
            <div className='grid grid-cols-4 gap-1'>
                {difficulties.map((level, index) => {
                    const selected = difficulty === level;
                    const Icon = difficultyIcons[level][selected ? 'filled' : 'outline'];
                    const isFace = level === 'easy' || level === 'normal';

                    return (
                        <label
                            key={level}
                            className='group relative min-w-0 cursor-pointer has-disabled:cursor-not-allowed'
                        >
                            <input
                                type='radio'
                                name={name}
                                value={level}
                                checked={selected}
                                onChange={() => onChange(level)}
                                className='peer sr-only'
                            />
                            <span
                                className={cn(
                                    'flex flex-col items-center gap-2 border-b-2 px-1 pb-3 text-theme-muted transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-theme-accent peer-disabled:opacity-50',
                                    selected
                                        ? 'border-theme-accent bg-theme-accent/5 text-theme-highlight'
                                        : 'border-transparent group-hover:text-theme-text',
                                )}
                            >
                                <span className='flex h-14 items-center justify-center'>
                                    <Icon
                                        aria-hidden
                                        size={30 + index * 5}
                                        fill={isFace || selected ? 'currentColor' : 'none'}
                                        stroke='currentColor'
                                        strokeWidth={isFace || selected ? 0 : 10}
                                        strokeLinejoin='round'
                                    />
                                </span>
                                <span className='max-w-full text-center text-[11px] font-semibold leading-tight [overflow-wrap:anywhere]'>
                                    {t(`rythm.levels.${level}`)}
                                </span>
                            </span>
                        </label>
                    );
                })}
            </div>
        </fieldset>
    );
};

export default RythmDifficulty;
