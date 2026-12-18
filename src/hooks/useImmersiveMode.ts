import { useEffect, useRef, useState } from 'react'

export const useImmersiveMode = () => {
    const [immersive, setImmersive] = useState(false);
    const requested = useRef(false);
    const root = useRef<HTMLElement>(null);

    const leave = () => {
        requested.current = false;
        setImmersive(false);

        if (root.current && document.fullscreenElement === root.current) {
            document.exitFullscreen().catch(() => {});
        }
    }

    const toggle = () => {
        if (requested.current) {
            leave();
            return;
        }
        requested.current = true;
        setImmersive(true);
        root.current?.requestFullscreen?.().catch(() => {});
    }

    useEffect(() => {
        const element = root.current;
        let wasNativeFullscreen = false;

        const fullscreenChanged = () => {
            if (element && document.fullscreenElement === element) {
                wasNativeFullscreen = true;
                if (!requested.current) {
                    document.exitFullscreen().catch(() => {});
                }
            } else if (wasNativeFullscreen) {
                wasNativeFullscreen = false;
                leave();
            }

        }

        const escape = (event: KeyboardEvent) => {
            if (!requested.current || event.key !== 'Escape') return;

            event.preventDefault();
            event.stopPropagation();

            if (!event.repeat) {
                leave();
            }
        }

        document.addEventListener('fullscreenchange', fullscreenChanged);
        document.addEventListener('keydown', escape, true);

        return () => {
            document.removeEventListener('fullscreenchange', fullscreenChanged);
            document.removeEventListener('keydown', escape, true);

            if (element && document.fullscreenElement === element) {
                document.exitFullscreen().catch(() => {});
            }
        };
    }, []);

    return { root, immersive, toggle };
};
