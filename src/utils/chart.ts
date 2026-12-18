export const difficulties = ['easy', 'normal', 'hard', 'insane'] as const;
export type Difficulty = (typeof difficulties)[number];

export const speedModifiers = [
    { rate: 0.85, label: 'SLOW' },
    { rate: 0.70, label: 'SLOW+' },
    { rate: 1.15, label: 'SPEED+' },
    { rate: 1.30, label: 'SPEED++' },
    { rate: 1.50, label: 'SPEED+++' }
] as const;

export type SpeedModifier = 1 | (typeof speedModifiers)[number]['rate'];
export type Judgment = 'perfect' | 'good' | 'miss';

export type RythmRank = 'SSS' | 'SS' | 'S' | 'A' | 'B' | 'C' | 'D';
export type RythmPhase = 'menu' | 'playing' | 'paused' | 'finished' | 'failed';
export interface RythmStats {
    combo: number;
    bestCombo: number;
    perfect: number;
    good: number;
    miss: number;
    health: number
}

export interface Note {
    cell: number;
    time: number;
    accent: boolean
}

export const maxHealth = 100;
export const initialStats: RythmStats = {
    combo: 0,
    bestCombo: 0,
    perfect: 0,
    good: 0,
    miss: 0,
    health: maxHealth
};

const healthChange: Record<Judgment, number> = {
    perfect: 6,
    good: 4,
    miss: -15
};

export const healthAfterJudgment = (health: number, judgment: Judgment) => {
    return Math.max(0, Math.min(maxHealth, health + healthChange[judgment]));
}

export const applyJudgment = (stats: RythmStats, judgment: Judgment): RythmStats => {
    const combo = judgment === 'miss' ? 0 : stats.combo + 1;

    return {
        ...stats,
        [judgment]: stats[judgment] + 1,
        combo,
        bestCombo: Math.max(combo, stats.bestCombo),
        health: healthAfterJudgment(stats.health, judgment)
    };
}

export const getAccuracy = (stats: RythmStats, total = stats.perfect + stats.good + stats.miss) => {
    return total ? (stats.perfect + stats.good * 0.6) / total : 0;
}

export const getRank = (accuracy: number): RythmRank => {
    if (accuracy >= 1) {
        return 'SSS';
    } else if (accuracy >= 0.98) {
        return 'SS';
    } else if (accuracy >= 0.95) {
        return 'S';
    } else if (accuracy >= 0.90) {
        return 'A';
    } else if (accuracy >= 0.80) {
        return 'B';
    } else if (accuracy >= 0.70) {
        return 'C';
    } else {
        return 'D';
    }
};

export const noteWindow = (notes: readonly Note[], index: number, maxWindow: number) => {
    const next = notes[index + 1];
    return next ? Math.min(maxWindow, (next.time - notes[index].time) * 0.82) : maxWindow;
}

export const judgeNote = (note: Note, time: number, aimed: boolean, window: number) => {
    const lateBy = time - note.time;
    if (lateBy > window) {
        return 'miss';
    } else if (lateBy < 0 || !aimed) {
        return null;
    } else {
        return lateBy <= 0.042 ? 'perfect' : 'good';
    }
}

export interface Onset {
    time: number;
    strength: number;
    kick?: boolean;
}

interface AudioFrame {
    rms: number;
    bassRms: number;
    flux: number;
    bassFlux: number
}

export interface AudioAnalysis {
    duration: number;
    onsets: Onset[];
    approximate: boolean
}

const density = {
    easy: { spacing: 0.45, burstGap: 0.24, threshold: 0.22, burstStrength: 0.68, burstSize: 2, window: 0.175, maxJump: 1 },
    normal: { spacing: 0.30, burstGap: 0.145, threshold: 0.12, burstStrength: 0.38, burstSize: 4, window: 0.135, maxJump: 2 },
    hard: { spacing: 0.205, burstGap: 0.095, threshold: 0.06, burstStrength: 0.20, burstSize: 7, window: 0.1, maxJump: 4 }
} as const;

const hop = 0.005;
const priority = (onset: Onset) => {
    return onset.strength * (onset.kick ? 1.6 : 1);
}

export const analyzeAudio = (channels: readonly Float32Array[], sampleRate: number) => {
    const length = channels[0]?.length ?? 0;
    const duration = length / sampleRate;
    const step = Math.max(1, Math.floor(sampleRate / 8000));
    const frameLength = Math.max(1, Math.round(hop * sampleRate));
    if (!channels.length || !Number.isFinite(duration) || sampleRate <= 0) {
        return { duration: 0, onsets: [], approximate: false };
    }

    const frames: AudioFrame[] = [];
    const history = channels.map(() => ({ low: 0, sub: 0, previous: 0 }));
    const alpha = 1 - Math.exp(-2 * Math.PI * 155 * step / sampleRate);

    let previousLow = 0;
    let previousHigh = 0;
    let peakRms = 0;

    for (let offset = 0; offset + frameLength <= length; offset += frameLength) {
        let energy = 0;
        let bass = 0;
        let transient = 0;
        let count = 0;

        for (let index = offset; index < offset + frameLength; index += step) {
            for (let channel = 0; channel < channels.length; channel++) {
                const value = channels[channel][index];
                const state = history[channel];

                state.low += alpha * (value - state.low);
                state.sub += alpha * (state.low - state.sub);
                energy += value ** 2;
                bass += state.sub ** 2;
                transient += (value - state.previous) ** 2;
                state.previous = value;
                count++;
            }
        }

        const rms = Math.sqrt(energy / count);
        const bassRms = Math.sqrt(bass / count);
        const low = Math.log1p(100 * bassRms);
        const high = Math.log1p(100 * Math.sqrt(transient / count));
        const bassFlux = Math.max(0, low - previousLow);

        peakRms = Math.max(peakRms, rms);
        frames.push({ rms, bassRms, bassFlux, flux: bassFlux + Math.max(0, high - previousHigh) * 0.7 });
        previousLow = low;
        previousHigh = high;
    }

    if (peakRms < 0.001) {
        return { duration, onsets: [], approximate: false };
    }

    const presence = Math.max(0.001, peakRms * 0.026);
    const candidates: Onset[] = [];

    let baseline = 0;
    let bassBaseline = 0;
    let activeFrames = 0;

    const frameTime = frameLength / sampleRate;
    for (let index = 0; index < frames.length; index++) {
        const { rms, bassRms, flux, bassFlux } = frames[index];
        const before = frames[index - 1];
        const after = frames[index + 1];
        if (rms >= presence) {
            activeFrames++;

            const kick = bassRms >= rms * 0.48
                && bassFlux > Math.max(0.045, bassBaseline * 2.5)
                && bassFlux > (before?.bassFlux ?? 0)
                && bassFlux >= (after?.bassFlux ?? 0);

            const onset = flux > Math.max(0.028, baseline * 2.3)
                && flux > (before?.flux ?? 0)
                && flux >= (after?.flux ?? 0);

            if (kick || onset) {
                const attack = kick && before && before.rms >= presence && before.bassFlux >= bassFlux * 0.38 ? index - 1 : index;
                const candidate = { time: attack * frameTime, strength: Math.max(flux, bassFlux), kick };
                const previous = candidates.at(-1);
                if (!previous || candidate.time - previous.time >= 0.045) {
                    candidates.push(candidate);
                } else if ((kick && !previous.kick) || (kick === previous.kick && candidate.strength > previous.strength * 1.18)) {
                    candidates[candidates.length - 1] = candidate;
                }
            }
        }

        baseline += 0.023 * (flux - baseline);
        bassBaseline += 0.023 * (bassFlux - bassBaseline);
    }

    const strongest = [...candidates].sort((a, b) => b.strength - a.strength);
    const reference = strongest[Math.floor(strongest.length * 0.15)]?.strength ?? 1;
    const onsets = candidates.map((onset) => ({ ...onset, strength: Math.min(2, onset.strength / reference) }));
    if (candidates.length >= 2 || activeFrames < frames.length * 0.55) {
        return { duration, approximate: false, onsets };
    }

    const start = candidates[0]?.time ?? 0;
    for (let time = start; time < duration; time += 0.5) {
        const index = Math.round(time / frameTime);
        const after = index + Math.round(0.10 / frameTime);
        if (frames[index]?.rms >= presence && frames[after]?.rms >= presence && !onsets.some((onset) => Math.abs(onset.time - time) < 0.2)) {
            onsets.push({ time, strength: 1 });
        }
    }

    return { duration, approximate: true, onsets };
}

const patterns = [
    [4, 1, 2, 5, 8, 7, 6, 3, 0, 1, 4, 7, 8, 5, 2, 1],
    [4, 3, 0, 1, 2, 5, 8, 7, 6, 3, 4, 5, 2, 1, 0, 3],
    [4, 7, 8, 5, 2, 1, 0, 3, 6, 7, 4, 1, 2, 5, 8, 7]
];

const widePatterns = [
    [2, 7, 0, 5],
    [0, 7, 2, 3],
    [8, 1, 6, 5],
    [6, 1, 8, 3]
];

const distance = (a: number, b: number) => {
    return Math.abs(a % 3 - b % 3) + Math.abs(Math.floor(a / 3) - Math.floor(b / 3));
}

const createBaseChart = (analysis: AudioAnalysis, difficulty: keyof typeof density, playbackRate: number) => {
    const { spacing, burstGap, threshold, burstStrength, burstSize, window, maxJump } = density[difficulty];
    const beat = 0.5;
    const intro = 4 * beat;
    const minBurstGap = Math.max(burstGap, 0.082 * playbackRate);
    const markers: Onset[] = [];

    for (const onset of analysis.onsets) {
        if (priority(onset) < threshold) {
            continue;
        }

        const last = markers.at(-1);
        if (!last || onset.time - last.time >= spacing) {
            markers.push(onset);
        } else if ((onset.kick && !last.kick) || (priority(onset) > priority(last) * 1.3 && (onset.kick || !last.kick))) {
            markers[markers.length - 1] = onset;
        }
    }

    if (!analysis.approximate) {
        const preferred = [...analysis.onsets.filter(({ kick }) => kick), ...analysis.onsets.filter(({ kick }) => !kick)];
        for (const onset of preferred) {
            if (priority(onset) < burstStrength) {
                continue;
            }

            let lo = 0;
            let hi = markers.length;
            while (lo < hi) {
                const mid = (lo + hi) >>> 1;
                if (markers[mid].time < onset.time) {
                    lo = mid + 1;
                } else {
                    hi = mid;
                }
            }

            const left = markers[lo - 1];
            const right = markers[lo];
            if ((left && onset.time - left.time < minBurstGap) || (right && right.time - onset.time < minBurstGap)) {
                continue;
            }

            let run = 1;
            for (let i = lo - 1, time = onset.time; i >= 0 && time - markers[i].time < spacing; i--) {
                time = markers[i].time;
                run++;
            }

            for (let i = lo, time = onset.time; i < markers.length && markers[i].time - time < spacing; i++) {
                time = markers[i].time;
                run++;
            }

            if (run <= burstSize) {
                markers.splice(lo, 0, onset);
            }
        }
    }

    let current = 4;
    let previous = -1;
    let step = 0;
    let closeRun = 0;
    let widePatternIndex = 0;
    let wideRun: number[] = [];

    const notes: Note[] = markers.map(({ time, strength, kick }, index) => {
        const gap = index ? time - markers[index - 1].time : Infinity;
        const realGap = gap / playbackRate;
        const close = gap < spacing || realGap < 0.16;
        const jump = Math.min(maxJump, Math.max(1, Math.floor(realGap / 0.115)));

        closeRun = close ? closeRun + 1 : 0;

        const pattern = patterns[Math.floor(step / 16) % patterns.length];
        const target = pattern[step++ % pattern.length];

        if (difficulty !== 'easy' && !wideRun.length && index >= 4 && (index - 4) % 8 === 0) {
            const sweep = widePatterns[widePatternIndex % widePatterns.length];
            const feasible = sweep.every((cell, offset) => {
                const marker = markers[index + offset];
                const before = markers[index + offset - 1];

                if (!marker) {
                    return false;
                }

                const from = offset ? sweep[offset - 1] : current;
                const gap = marker.time - before.time;

                return gap >= spacing && gap / playbackRate >= Math.max(0.24, distance(from, cell) * 0.13);
            });

            if (feasible) {
                wideRun = [...sweep];
                widePatternIndex++;
            }
        }

        const sweepCell = wideRun.shift();
        let cell = sweepCell ?? current;
        if (sweepCell === undefined && index && (!close || closeRun % 2 === 0)) {
            const options = Array.from({ length: 9 }, (_, i) => i).filter((i) => i !== current && distance(i, current) <= (close ? 1 : jump));
            options.sort((a, b) => (distance(a, target) + (a === previous ? 1.5 : 0)) - (distance(b, target) + (b === previous ? 1.5 : 0)));
            cell = options[0];
        }

        previous = current;
        current = cell;

        return { cell, time: intro + time / playbackRate, accent: !!kick || strength >= 0.8 };
    });

    const musicEnd = intro + analysis.duration / playbackRate;

    return { beat, intro, window, notes, musicEnd, end: musicEnd + window };
}

export const createAudioChart = (analysis: AudioAnalysis, difficulty: Difficulty, playbackRate = 1) => {
    if (difficulty !== 'insane') {
        return createBaseChart(analysis, difficulty, playbackRate);
    }

    const chart = createBaseChart(analysis, 'hard', playbackRate);
    const { notes, intro, musicEnd } = chart;

    const offbeats = analysis.onsets
        .filter((onset) => priority(onset) >= 0.04)
        .sort((a, b) => priority(b) - priority(a) || a.time - b.time);

    const travel = (a: number, b: number) => {
        return Math.hypot(a % 3 - b % 3, Math.floor(a / 3) - Math.floor(b / 3));
    }

    const travelTime = (cells: number) => {
        return Math.max(0.072, 0.028 + cells * 0.046);
    }

    let extra = 0;
    for (const onset of offbeats) {
        const time = intro + onset.time / playbackRate;
        if (time < intro || time >= musicEnd) {
            continue;
        }

        let lo = 0;
        let hi = notes.length;

        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (notes[mid].time < time) {
                lo = mid + 1;
            } else {
                hi = mid
            }
            ;
        }

        const left = notes[lo - 1];
        const right = notes[lo];
        if ((left && time - left.time < travelTime(0)) || (right && right.time - time < travelTime(0))) {
            continue;
        }

        let bestCell = -1;
        let bestWeight = -Infinity;
        for (let offset = 0; offset < 9; offset++) {
            const cell = (extra * 5 + offset) % 9;
            const from = left ? travel(left.cell, cell) : 0;
            const to = right ? travel(cell, right.cell) : 0;
            if ((!from && !to) || (left && time - left.time < travelTime(from)) || (right && right.time - time < travelTime(to))) {
                continue;
            }

            const anchor = left ?? right;
            const dx = anchor ? Math.abs(anchor.cell % 3 - cell % 3) : 0;
            const dy = anchor ? Math.abs(Math.floor(anchor.cell / 3) - Math.floor(cell / 3)) : 0;
            const diagonal = dx === 2 && dy === 2;
            const straight = (dx === 2 && dy === 0) || (dx === 0 && dy === 2);
            const crossing = diagonal || straight ? (diagonal === (extra % 2 === 0) ? 2 : 1) : 0;
            const weight = 10 * crossing + 2 * (left ? from : to) + Math.min(from, to);
            if (weight > bestWeight) {
                bestCell = cell;
                bestWeight = weight;
            }
        }

        if (bestCell >= 0) {
            notes.splice(lo, 0, { cell: bestCell, time, accent: !!onset.kick || onset.strength >= 0.8 });
            extra++;
        }
    }

    return chart;
}