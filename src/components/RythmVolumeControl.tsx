import { useTranslation } from 'react-i18next'
import { RangeSlider } from '@deskelio/ui'

interface Props {
    volume: number;
    onVolume: (value: number) => void;
}

const RythmVolumeControl = ({ volume, onVolume }: Props) => {
    const { t } = useTranslation(['rythm', 'translation']);

    return (
        <RangeSlider
            className='w-full'
            label={t('rythm.volume')}
            min={0}
            max={100}
            step={1}
            value={volume}
            valueLabel={`${volume} %`}
            onChange={onVolume}
        />
    );
};

export default RythmVolumeControl;
