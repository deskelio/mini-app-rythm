import { useTranslation } from 'react-i18next'
import { getAccuracy, getRank, type RythmStats } from '../utils/chart'

const labelStyle = 'text-[9px] font-semibold uppercase leading-tight text-theme-muted sm:text-xs';
const valueStyle = 'text-sm font-bold leading-tight tabular-nums text-theme-text sm:text-lg';

export const RythmPerformance = ({ stats }: { stats: RythmStats }) => {
    const { t, i18n } = useTranslation(['rythm', 'translation']);
    const hasJudgment = stats.perfect + stats.good + stats.miss > 0;
    const ratio = getAccuracy(stats);
    const accuracy = hasJudgment
        ? new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'percent' }).format(ratio)
        : '—';
    const rank = hasJudgment ? getRank(ratio) : '—';

    return (
        <>
            <dl className='absolute bottom-full left-0 mb-1 bg-theme-page/85 px-0.5 text-left sm:px-1'>
                <dt className={labelStyle}>{t('rythm.rankLabel')}</dt>
                <dd className='text-base font-black leading-tight text-theme-highlight sm:text-2xl'>
                    {rank}
                </dd>
            </dl>
            <dl className='absolute bottom-full right-0 mb-1 flex items-end gap-1.5 bg-theme-page/85 px-0.5 text-right sm:gap-3 sm:px-1'>
                <div>
                    <dt className={labelStyle}>{t('rythm.combo')}</dt>
                    <dd className={valueStyle}>×{stats.combo}</dd>
                </div>
                <div>
                    <dt className={labelStyle}>{t('rythm.accuracy')}</dt>
                    <dd className={valueStyle}>{accuracy}</dd>
                </div>
            </dl>
        </>
    );
};
