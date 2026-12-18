import { Howl } from 'howler'
import { analyzeAudio, type Judgment } from './chart.js'

export type AudioImportError = 'tooLarge' | 'tooLong' | 'tooShort' | 'silence' | 'unreadable';
export type ImportedAudio = Awaited<ReturnType<typeof importAudio>>;

export const importAudio = async (file: File) => {
    if (file.size > 30 * 1024 * 1024) {
        throw new Error('tooLarge');
    }

    const bytes = await file.arrayBuffer();
    const decoder = new AudioContext();

    let buffer: AudioBuffer;

    try {
        buffer = await decoder.decodeAudioData(bytes);
    } finally {
        await decoder.close().catch(() => {});
    }

    if (buffer.duration > 10 * 60) {
        throw new Error('tooLong');
    }

    if (buffer.duration < 1) {
        throw new Error('tooShort');
    }

    const analysis = analyzeAudio(Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)), buffer.sampleRate);
    if (!analysis.onsets.length) {
        throw new Error('silence');
    }

    return { buffer, analysis, filename: file.name };
}

const audioTime = (context: AudioContext) => {
    if (context.state !== 'running') {
        return context.currentTime;
    }

    const timestamp = context.getOutputTimestamp?.();
    if (timestamp?.performanceTime && timestamp.contextTime !== undefined) {
        return Math.min(context.currentTime, timestamp.contextTime + Math.max(0, performance.now() - timestamp.performanceTime) / 1000);
    }

    return context.currentTime - (context.outputLatency || 0);
}

export const startTrack = async (buffer: AudioBuffer, leadIn: number, playbackRate = 1) => {
    const context = new AudioContext();

    try {
        await context.resume();

        const output = context.createGain();
        const source = context.createBufferSource();

        output.connect(context.destination);
        source.buffer = buffer;
        source.playbackRate.value = playbackRate;
        source.connect(output);

        const start = context.currentTime + 0.13;
        source.start(start + leadIn);

        return {
            time: () => audioTime(context) - start,
            pause: () => context.suspend(),
            resume: () => context.resume(),
            setVolume(volume: number) { output.gain.setTargetAtTime(volume, context.currentTime, 0.015); },
            stop() {
                if (context.state === 'closed') return;

                source.stop();
                context.close().catch(() => {});
            }
        };
    } catch (failure) {
        context.close().catch(() => {});
        throw failure;
    }
}

export const effectForJudgment = (judgment: Judgment) => {
    return judgment === 'miss' ? 'miss' : 'hit';
}

export const createJudgmentSounds = (files: { hit?: string; miss?: string }, volume: number) => {
    const load = (src?: string) => src ? new Howl({ src: [src], format: ['mp3'], volume }) : null;
    const sounds = { hit: load(files.hit), miss: load(files.miss) };
    const loaded = Object.values(sounds);

    return {
        play(judgment: Judgment) {
            const sound = sounds[effectForJudgment(judgment)];
            if (sound?.state() === 'loaded') {
                sound.play();
            }
        },
        setVolume(next: number) {
            loaded.forEach((sound) => sound?.volume(next));
        },
        stop() {
            loaded.forEach((sound) => sound?.stop());
        },
        dispose() {
            loaded.forEach((sound) => sound?.unload());
        }
    };
}
