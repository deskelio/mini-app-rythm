import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import {
    createJudgmentSounds,
    importAudio,
    startTrack,
    type AudioImportError,
    type ImportedAudio
} from '../utils/audio'
import {
    applyJudgment,
    createAudioChart,
    initialStats,
    judgeNote,
    noteWindow,
    type Difficulty,
    type Judgment,
    type RythmPhase,
    type RythmStats,
    type SpeedModifier
} from '../utils/chart'
import { boardOutroDuration, isAimingAtNote } from '../components/board/board-math'
import type { createBoard } from '../components/board/scene'

type Track = Awaited<ReturnType<typeof startTrack>>;
type Session = Track & {
    chart: ReturnType<typeof createAudioChart>;
    index: number;
    stats: RythmStats;
    judgmentAt: number | null;
};

const effectFiles = import.meta.glob<string>('../assets/*.mp3', {
    eager: true,
    query: '?url',
    import: 'default'
});

export const useRythmGame = () => {
    const reduced = useReducedMotion();
    const [difficulty, setDifficulty] = useState<Difficulty>('normal');
    const [speed, setSpeed] = useState<SpeedModifier>(1);
    const [hardcore, setHardcore] = useState(false);
    const [imported, setImported] = useState<ImportedAudio | null>(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [importError, setImportError] = useState<AudioImportError | null>(null);

    const chart = useMemo(() => {
        return imported ? createAudioChart(imported.analysis, difficulty, speed) : null
    }, [imported, difficulty, speed]);

    const [phase, setPhase] = useState<RythmPhase>('menu');
    const [stats, setStats] = useState<RythmStats>(initialStats);
    const [countdown, setCountdown] = useState(0);
    const [judgment, setJudgment] = useState<Judgment | null>(null);
    const [loading, setLoading] = useState(false);
    const [audioError, setAudioError] = useState(false);
    const [graphicsError, setGraphicsError] = useState(false);
    const [volume, setVolume] = useState(80);
    const [boardReset, setBoardReset] = useState(0);
    const graphicsReady = useRef(false);
    const session = useRef<Session | null>(null);
    const sounds = useRef<ReturnType<typeof createJudgmentSounds> | null>(null);
    const outro = useRef<{ time: number; started: number } | null>(null);
    const idleSince = useRef<number | null>(null);
    const phaseRef = useRef<RythmPhase>('menu');
    const pendingStart = useRef<number | null>(null);
    const startSeq = useRef(0);
    const importSeq = useRef(0);
    const volumeRef = useRef(volume);

    const transition = (next: RythmPhase) => {
        phaseRef.current = next;
        setPhase(next);
    }

    const stopTrack = (resetEffects = true) => {
        const current = session.current;
        session.current = null;

        if (resetEffects) {
            outro.current = null;
            setBoardReset((key) => key + 1);
            sounds.current?.stop();
        }

        current?.stop();
    }

    const loadAudio = async (file: File) => {
        const token = ++importSeq.current;

        setAnalyzing(true);
        setImportError(null);
        setAudioError(false);

        try {
            const track = await importAudio(file);
            if (importSeq.current !== token) return;

            setImported(track);
            setStats(initialStats);
            setBoardReset((key) => key + 1);
        } catch (failure) {
            if (importSeq.current !== token) return;
            const code = failure instanceof Error ? failure.message : '';
            setImportError(
                code === 'tooLarge' || code === 'tooLong' || code === 'tooShort' || code === 'silence'
                    ? code
                    : 'unreadable',
            );
        } finally {
            if (importSeq.current === token) {
                setAnalyzing(false);
            }
        }
    }

    const begin = async () => {
        if (
            pendingStart.current !== null ||
            analyzing ||
            !graphicsReady.current ||
            !imported ||
            !chart?.notes.length
        ) return;

        const token = ++startSeq.current;
        pendingStart.current = token;

        setLoading(true);
        setAudioError(false);
        stopTrack();

        try {
            const track = await startTrack(imported.buffer, chart.intro, speed);
            if (pendingStart.current !== token || !graphicsReady.current) {
                track.stop();
                return;
            }

            track.setVolume(volumeRef.current / 100);
            session.current = { ...track, chart, index: 0, stats: initialStats, judgmentAt: null };

            setStats(initialStats);
            setJudgment(null);
            setCountdown(4);
            transition('playing');

            return true;
        } catch {
            if (pendingStart.current === token) {
                setAudioError(true);
            }
        } finally {
            if (pendingStart.current === token) {
                pendingStart.current = null;
                setLoading(false);
            }
        }
    };

    const pause = () => {
        if (phaseRef.current !== 'playing' || !session.current) return;

        transition('paused');
        sounds.current?.stop();
        session.current.pause().catch(() => { });
    }

    const interrupt = useEffectEvent(() => pause());
    useEffect(() => {
        const effects = createJudgmentSounds({
            hit: effectFiles['../assets/hit.mp3'],
            miss: effectFiles['../assets/miss.mp3']
        }, volumeRef.current / 100);

        sounds.current = effects;

        const visibility = () => {
            if (document.hidden) {
                return interrupt();
            }
        };

        const blur = () => {
            return interrupt();
        }

        document.addEventListener('visibilitychange', visibility);
        window.addEventListener('blur', blur);

        return () => {
            document.removeEventListener('visibilitychange', visibility);
            window.removeEventListener('blur', blur);
            pendingStart.current = null;
            importSeq.current++;
            session.current?.stop();
            session.current = null;
            outro.current = null;
            sounds.current = null;
            effects.dispose();
        };
    }, []);

    const resume = async () => {
        const current = session.current;
        if (!current || phaseRef.current !== 'paused' || loading || !graphicsReady.current) return;

        setLoading(true);
        setAudioError(false);

        try {
            await current.resume();
            if (session.current === current) {
                transition('playing');
                return true;
            }
        } catch {
            if (session.current === current) {
                setAudioError(true);
            }
        } finally {
            if (session.current === current) {
                setLoading(false);
            }
        }
    }

    const returnToMenu = () => {
        stopTrack();
        setJudgment(null);
        setAudioError(false);
        setStats(initialStats);
        transition('menu');
    }

    const changeVolume = (next: number) => {
        volumeRef.current = next;
        setVolume(next);
        session.current?.setVolume(next / 100);
        sounds.current?.setVolume(next / 100);
    }

    const setGraphicsAvailable = (available: boolean) => {
        graphicsReady.current = available;
        setGraphicsError(!available);

        if (!available) {
            pause();
        }
    }

    const drawFrame = (display: ReturnType<typeof createBoard>, pointer: { x: number; y: number } | null) => {
        const current = session.current;
        const tail = outro.current;
        const idle = phaseRef.current === 'menu' && !reduced;
        const now = performance.now();

        if (idle) {
            idleSince.current ??= now;
        }

        const elapsed = tail ? (now - tail.started) / 1000 : 0;
        const time = current
            ? current.time()
            : tail
                ? tail.time + elapsed
                : idle
                    ? (now - (idleSince.current ?? now)) / 1000
                    : 0;

        if (tail && elapsed >= boardOutroDuration) {
            outro.current = null;
        }

        const aim = display.aim(phaseRef.current === 'playing' ? pointer : null, !!reduced);
        if (current && phaseRef.current === 'playing') {
            setCountdown(
                time >= current.chart.intro
                    ? 0
                    : Math.min(4, Math.ceil((current.chart.intro - time) / current.chart.beat)),
            );

            let cue: Judgment | null = null;
            while (current.index < current.chart.notes.length) {
                const note = current.chart.notes[current.index];
                const window = noteWindow(current.chart.notes, current.index, current.chart.window);
                const verdict = judgeNote(note, time, isAimingAtNote(aim, note.cell, hardcore), window);
                if (!verdict) {
                    break;
                }

                current.stats = applyJudgment(current.stats, verdict);
                current.judgmentAt = time;
                cue = verdict;

                if (verdict !== 'miss') {
                    display.shatter(note, current.index, time, !!reduced, hardcore);
                }

                current.index++;
                setStats(current.stats);
                setJudgment(verdict);

                if (current.stats.health === 0) {
                    break;
                }
            }

            if (cue) {
                sounds.current?.play(cue);
            }

            if (current.judgmentAt !== null && time - current.judgmentAt >= 0.65) {
                current.judgmentAt = null;
                setJudgment(null);
            }

            const failed = current.stats.health === 0;
            if (failed || (time >= current.chart.end && current.index === current.chart.notes.length)) {
                setJudgment(null);
                outro.current = { time, started: performance.now() };
                transition(failed ? 'failed' : 'finished');
                stopTrack(false);
            }
        }

        display.render({
            time,
            notes: current?.chart.notes ?? [],
            index: current?.index ?? 0,
            window: current?.chart.window ?? 0,
            active: phaseRef.current === 'playing' || phaseRef.current === 'paused',
            idle,
            reduced: !!reduced,
            cursor: phaseRef.current === 'playing' ? aim : null,
            hardcore,
            playbackRate: speed
        });

        const duration = current ? current.chart.musicEnd - current.chart.intro : 0;
        const remaining = current
            ? Math.max(0, current.chart.musicEnd - Math.max(time, current.chart.intro))
            : 0;

        return {
            animate: idle || phaseRef.current === 'playing' || outro.current !== null,
            remaining,
            timer: duration ? remaining / duration : 0,
        };
    }

    return {
        phase,
        stats,
        countdown,
        judgment,
        volume,
        difficulty,
        speed,
        hardcore,
        audioError,
        graphicsError,
        loading,
        analyzing,
        importError,
        filename: imported?.filename,
        noteCount: chart?.notes.length ?? 0,
        approximate: imported?.analysis.approximate ?? false,
        boardReset,
        loadAudio,
        begin,
        pause,
        resume,
        returnToMenu,
        changeDifficulty: setDifficulty,
        changeSpeed: setSpeed,
        toggleHardcore: () => setHardcore((enabled) => !enabled),
        changeVolume,
        setGraphicsAvailable,
        drawFrame
    };
}
