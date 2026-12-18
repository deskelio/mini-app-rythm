import { useCallback, useEffect, useEffectEvent, useId, useImperativeHandle, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils/cn'
import type { Judgment, RythmPhase, RythmStats, SpeedModifier } from '../../utils/chart'
import { boardCell, boardPointFromViewport, cellCenter } from './board-math'
import type { createBoard } from './scene'
import RythmPlayfield, { type RythmPlayfieldControls } from './RythmPlayfield'

export interface RythmBoardControls {
    lockPointer: () => void;
    releasePointer: () => void;
}

interface Props {
    ref?: React.Ref<RythmBoardControls>;
    fullscreen: boolean;
    phase: RythmPhase;
    resetKey: number;
    countdown: number;
    stats: RythmStats;
    speed: SpeedModifier;
    hardcore: boolean;
    judgment: Judgment | null;
    onPause: () => void;
    onAvailability: (available: boolean) => void;
    onFrame: (
        scene: ReturnType<typeof createBoard>,
        pointer: { x: number; y: number } | null
    ) => { animate: boolean; remaining: number; timer: number };
    children: React.ReactNode;
}

const RythmBoard = ({
    ref,
    fullscreen,
    phase,
    resetKey,
    countdown,
    stats,
    speed,
    hardcore,
    judgment,
    onPause,
    onAvailability,
    onFrame,
    children
}: Props) => {
    const { t } = useTranslation(['rythm', 'translation']);
    const helpId = useId();
    const playing = phase === 'playing';
    const [sceneReady, setSceneReady] = useState(false);
    const canvas = useRef<HTMLCanvasElement>(null);
    const scene = useRef<ReturnType<typeof createBoard> | null>(null);
    const cursor = useRef<{ x: number; y: number } | null>(cellCenter(4));
    const keepPointerLock = useRef(false);
    const playfield = useRef<RythmPlayfieldControls>(null);

    const draw = useEffectEvent(() => {
        const display = scene.current;
        if (!display) {
            return false;
        }

        const { animate, remaining, timer } = onFrame(display, cursor.current);
        playfield.current?.update(display.playfieldBounds(), remaining, timer);

        return animate;
    });

    const notifyAvailability = useEffectEvent(onAvailability);

    const pauseOnUnlock = useEffectEvent(() => {
        if (playing) {
            onPause();
        }
    });

    const releasePointer = useCallback((target = canvas.current) => {
        keepPointerLock.current = false;
        if (target && document.pointerLockElement === target) {
            document.exitPointerLock();
        }
    }, []);

    useImperativeHandle(ref, () => ({
        releasePointer,
        lockPointer() {
            const target = canvas.current;
            if (
                !target?.requestPointerLock ||
                !window.matchMedia('(hover: hover) and (pointer: fine)').matches
            ) return;

            keepPointerLock.current = true;

            try {
                Promise.resolve(target.requestPointerLock()).catch(() => {
                    if (document.pointerLockElement !== target) {
                        keepPointerLock.current = false;
                    }
                });
            } catch {
                keepPointerLock.current = false;
            }
        },
    }), [releasePointer]);

    const setPointer = (point: { x: number; y: number }) => {
        cursor.current = scene.current?.confinePointer(point) ?? point;
    }

    const moveLockedPointer = useEffectEvent((event: MouseEvent, target: HTMLCanvasElement) => {
        if (!playing || document.pointerLockElement !== target) return;

        const { width, height } = target.getBoundingClientRect();
        if (!width || !height) return;

        const shift = boardPointFromViewport(
            0.5 + event.movementX / width,
            0.5 + event.movementY / height,
            width,
            height
        );

        const point = cursor.current ?? cellCenter(4);
        setPointer({ x: point.x + shift.x - 0.5, y: point.y + shift.y - 0.5 });
    });

    useEffect(() => {
        const target = canvas.current;
        if (!target) return;

        let cancelled = false;
        let dispose: (() => void) | undefined;

        const initialize = async () => {
            const { createBoard } = await import('./scene');
            if (cancelled) return;
            const display = createBoard(target);
            scene.current = display;
            dispose = () => {
                scene.current = null;
                display.dispose();
            };
            const themeRoot = document.documentElement;
            let activePalette = '';

            const syncPalette = () => {
                const style = getComputedStyle(target);
                const palette = {
                    page: style.backgroundColor,
                    border: style.borderTopColor,
                    muted: style.borderLeftColor,
                    text: style.color,
                };
                const key = Object.values(palette).join('|');
                if (activePalette === key) {
                    return false;
                }
                activePalette = key;
                display.setPalette(palette);
                return true;
            };

            const themeObserver = new MutationObserver(() => {
                if (syncPalette()) {
                    draw();
                }
            });
            const observer = new ResizeObserver(([entry]) => {
                if (!entry) return;
                display.resize(entry.contentRect.width, entry.contentRect.height);
                draw();
            });
            const lost = () => notifyAvailability(false);
            const restored = () => {
                notifyAvailability(true);
                draw();
            };

            dispose = () => {
                observer.disconnect();
                themeObserver.disconnect();
                target.removeEventListener('webglcontextlost', lost);
                target.removeEventListener('webglcontextrestored', restored);
                scene.current = null;
                display.dispose();
            };
            syncPalette();
            themeObserver.observe(themeRoot, { attributes: true, attributeFilter: ['data-theme', 'style'] });
            target.addEventListener('webglcontextlost', lost);
            target.addEventListener('webglcontextrestored', restored);
            observer.observe(target);
            notifyAvailability(true);
            const { width, height } = target.getBoundingClientRect();
            display.resize(width, height);
            draw();
            setSceneReady(true);
        };

        initialize().catch(() => {
            dispose?.();
            dispose = undefined;
            if (!cancelled) {
                notifyAvailability(false);
            }
        });
        return () => {
            cancelled = true;
            dispose?.();
        };
    }, []);

    useEffect(() => {
        const target = canvas.current;
        if (!target) return;

        let wasLocked = document.pointerLockElement === target;
        const lockChanged = () => {
            const locked = document.pointerLockElement === target;
            if (locked && !keepPointerLock.current) {
                releasePointer(target);
            }

            if (wasLocked && !locked && keepPointerLock.current) {
                keepPointerLock.current = false;
                pauseOnUnlock();
            }

            wasLocked = locked;
        }
        const escape = (event: globalThis.KeyboardEvent) => {
            if (event.key !== 'Escape' || document.pointerLockElement !== target) return;
            event.preventDefault();
            event.stopPropagation();
            releasePointer(target);
            pauseOnUnlock();
        }

        const mouseMove = (event: MouseEvent) => moveLockedPointer(event, target);
        document.addEventListener('pointerlockchange', lockChanged);
        document.addEventListener('mousemove', mouseMove);
        window.addEventListener('keydown', escape, true);

        return () => {
            document.removeEventListener('pointerlockchange', lockChanged);
            document.removeEventListener('mousemove', mouseMove);
            window.removeEventListener('keydown', escape, true);
            releasePointer(target);
        };
    }, [releasePointer]);

    useEffect(() => {
        if (playing) {
            return () => releasePointer();
        }
    }, [playing, releasePointer]);

    useEffect(() => {
        cursor.current = cellCenter(4);
        scene.current?.reset();
    }, [resetKey]);

    useEffect(() => {
        if (playing) {
            canvas.current?.focus({ preventScroll: true });
        }

        let animation = 0;

        const tick = () => {
            if (draw()) {
                animation = requestAnimationFrame(tick);
            }
        };

        tick();
        return () => cancelAnimationFrame(animation);
    }, [playing, phase, fullscreen, resetKey, sceneReady]);

    const aim = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (!playing || !event.isPrimary || document.pointerLockElement === event.currentTarget) return;
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
        if (!width || !height) return;

        setPointer(boardPointFromViewport(
            (event.clientX - left) / width,
            (event.clientY - top) / height,
            width,
            height
        ));
    }

    const handleKey = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
        if (!playing) return;

        if (event.code === 'Space') {
            event.preventDefault();
            if (!event.repeat) {
                onPause();
            }

            return;
        }

        const pointer = cursor.current;
        const point = pointer && (scene.current?.pointOnBoard(pointer) ?? pointer);
        const cell = (point ? boardCell(point.x, point.y) : null) ?? 4;
        const numpad = /^Numpad([1-9])$/.exec(event.code);
        let next: number;

        if (numpad) {
            const digit = Number(numpad[1]) - 1;
            next = (2 - Math.floor(digit / 3)) * 3 + (digit % 3);
        } else {
            const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
            const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
            if (!dx && !dy) return;
            next =
                Math.max(0, Math.min(2, Math.floor(cell / 3) + dy)) * 3 +
                Math.max(0, Math.min(2, (cell % 3) + dx));
        }

        event.preventDefault();
        setPointer(cellCenter(next));
    }

    return (
        <div className='absolute inset-0 bg-theme-page'>
            <canvas
                ref={canvas}
                className={cn(
                    'absolute inset-0 size-full border-0 border-t-theme-border border-l-theme-muted bg-theme-page text-theme-text focus-visible:outline-2 focus-visible:outline-theme-accent',
                    playing && 'touch-none select-none md:cursor-none',
                )}
                aria-label={t('rythm.board')}
                aria-describedby={helpId}
                tabIndex={playing ? 0 : -1}
                onPointerDown={(event) => {
                    if (!playing || !event.isPrimary) return;

                    if (event.pointerType !== 'mouse') {
                        event.currentTarget.setPointerCapture(event.pointerId);
                    }

                    aim(event);
                }}
                onPointerMove={aim}
                onPointerUp={(event) => {
                    if (event.pointerType !== 'mouse') {
                        cursor.current = null;
                    }
                }}
                onPointerCancel={() => {
                    cursor.current = null;
                }}
                onKeyDown={handleKey}
            />

            {(playing || phase === 'paused') && (
                <RythmPlayfield
                    ref={playfield}
                    stats={stats}
                    paused={!playing}
                    speed={speed}
                    hardcore={hardcore}
                />
            )}

            {playing && countdown > 0 && (
                <div className='pointer-events-none absolute inset-0 grid place-items-center'>
                    <span className='border border-theme-border/60 bg-theme-panel/90 px-5 py-3 text-4xl font-bold tabular-nums text-theme-text'>
                        {countdown}
                    </span>
                </div>
            )}

            {playing && judgment && !countdown && (
                <p
                    className={cn(
                        'pointer-events-none absolute inset-x-0 bottom-16 text-center text-xs font-bold uppercase tracking-widest',
                        judgment === 'miss' ? 'text-rose-300' : 'text-teal-200'
                    )}
                >
                    {t(`rythm.${judgment}`)}
                </p>
            )}

            {!playing && (
                <div
                    className={cn(
                        'absolute inset-0 flex justify-center p-3 text-white',
                        phase === 'menu'
                            ? 'pointer-events-none items-center'
                            : 'z-18 items-center overflow-auto bg-theme-page/90'
                    )}
                >
                    {children}
                </div>
            )}

            <p id={helpId} className='sr-only'>
                {t('rythm.help')}
            </p>
        </div>
    );
};

export default RythmBoard;
