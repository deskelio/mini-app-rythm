import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '../utils/cn'
import RythmBoard, { type RythmBoardControls } from '../components/board/RythmBoard'
import { RythmMenu } from '../components/RythmMenu'
import RythmToolbar from '../components/RythmToolbar'
import { useImmersiveMode } from '../hooks/useImmersiveMode'
import { useRythmGame } from '../hooks/useRythmGame'

const RythmPage = () => {
    const { t } = useTranslation(['rythm', 'translation']);
    const { root, immersive: fullscreen, toggle } = useImmersiveMode();
    const game = useRythmGame();
    const inMenu = game.phase === 'menu';
    const board = useRef<RythmBoardControls>(null);

    const play = async (action: () => Promise<true | undefined>) => {
        const started = action();
        board.current?.lockPointer();

        if (!(await started)) {
            board.current?.releasePointer();
        }
    };

    return (
        <section
            ref={root}
            aria-label={t('rythm.title')}
            className={cn(
                'isolate overflow-hidden bg-theme-page text-theme-text',
                fullscreen ? 'fixed inset-0 z-150' : 'relative h-full min-h-0'
            )}
        >
            <RythmBoard
                ref={board}
                fullscreen={fullscreen}
                phase={game.phase}
                resetKey={game.boardReset}
                countdown={game.countdown}
                stats={game.stats}
                speed={game.speed}
                hardcore={game.hardcore}
                judgment={game.judgment}
                onPause={game.pause}
                onAvailability={game.setGraphicsAvailable}
                onFrame={game.drawFrame}
            >
                <RythmMenu
                    phase={game.phase}
                    filename={game.filename}
                    analyzing={game.analyzing}
                    loading={game.loading}
                    graphicsError={game.graphicsError}
                    importError={game.importError}
                    noteCount={game.noteCount}
                    approximate={game.approximate}
                    stats={game.stats}
                    difficulty={game.difficulty}
                    speed={game.speed}
                    hardcore={game.hardcore}
                    volume={game.volume}
                    onVolume={game.changeVolume}
                    onImport={(file) => game.loadAudio(file)}
                    onExitFullscreen={fullscreen ? toggle : undefined}
                    onDifficulty={game.changeDifficulty}
                    onSpeed={game.changeSpeed}
                    onHardcore={game.toggleHardcore}
                    onPlay={() => play(game.begin)}
                    onResume={() => play(game.resume)}
                    onMenu={game.returnToMenu}
                />
            </RythmBoard>
            {!inMenu && (
                <RythmToolbar
                    filename={game.filename}
                    fullscreen={fullscreen}
                    playing={game.phase === 'playing'}
                    onToggleFullscreen={toggle}
                    onPause={game.pause}
                />
            )}
            {(game.graphicsError || game.audioError) && (
                <p
                    role='alert'
                    className={cn(
                        'absolute inset-x-4 z-20 border border-white/10 bg-[#080d1a]/90 p-2 text-center text-xs text-red-200',
                        inMenu ? 'top-4' : 'top-32',
                    )}
                >
                    {t(game.graphicsError ? 'rythm.graphicsError' : 'rythm.audioError')}
                </p>
            )}
        </section>
    );
};

export default RythmPage;
