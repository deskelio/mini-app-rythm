import {
    AdditiveBlending,
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    InstancedMesh,
    LineBasicMaterial,
    LineSegments,
    MathUtils,
    Mesh,
    MeshBasicMaterial,
    Object3D,
    PerspectiveCamera,
    PlaneGeometry,
    RingGeometry,
    Scene,
    ShaderMaterial,
    SRGBColorSpace,
    TetrahedronGeometry,
    Vector3,
    WebGLRenderer,
} from 'three'
import { converter } from 'culori'
import { noteWindow, type Note } from '../../utils/chart.js'

import {
    boardCell, cellCenter, cursorScale, fieldOfView, focal, hardcoreScale,
    margin, noteRadius, noteScale, viewportScale, type Point,
} from './board-math'

const cursorPadding = 0.034 * cursorScale;
const approach = 1.85;
const minNoteOpacity = 0.3;
const fadeInAtRemaining = 0.4;
const speed = 7.2;
const idlePlaybackRate = 0.03125;
const depth = 24;
const poolSize = 24;
const maxShards = 96;
const noteTints = ['#06b6d4', '#ec4899', '#ae7246'] as const;
const toRgb = converter('rgb');
const colorSlot = (noteIndex: number) => noteIndex % noteTints.length;

const createBoardCamera = (aspect = 1) => {
    const camera = new PerspectiveCamera(fieldOfView(aspect), aspect, 0.1, 60);
    camera.position.z = focal;
    camera.updateMatrixWorld();

    return camera;
};

interface ScenePalette {
    page: string;
    border: string;
    muted: string;
    text: string;
}

const world = (x: number, y: number, z = 0) => new Vector3(x - 0.5, 0.5 - y, z);
const laneCenter = (cell: number) => {
    const { x, y } = cellCenter(cell);
    return world(x, y);
};
interface Frame {
    time: number;
    notes: Note[];
    index: number;
    window: number;
    active: boolean;
    idle: boolean;
    reduced: boolean;
    cursor: Point | null;
    hardcore: boolean;
    playbackRate: number;
}
interface Shard {
    start: number;
    life: number;
    origin: Vector3;
    velocity: Vector3;
    spin: Vector3;
    size: number;
    color: Color;
}

export const createBoard = (canvas: HTMLCanvasElement) => {
    const renderer = new WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'low-power',
    });
    const camera = createBoardCamera();
    const scene = new Scene();
    const background = new Color('#080d1a');
    scene.background = background;

    const depthVisibility = (distance: number) => {
        const t = Math.max(0, Math.min(1, (distance - 4) / 14));
        return 1 - t * t * (3 - 2 * t);
    };
    const tunnelWidth = 1.16;
    const floorDepthY = 0.76;
    const edge = (1 - tunnelWidth) / 2;
    const floorEdges = [world(edge, 0.5 + floorDepthY), world(1 - edge, 0.5 + floorDepthY)];
    const floorRowGeometry = new BufferGeometry().setFromPoints(floorEdges);
    const railDepths = [0, 4, 7, 10, 13, 16, 18];
    const railInk = new Color();
    const railPoints: Vector3[] = [];
    for (const edge of floorEdges) {
        for (let i = 1; i < railDepths.length; i++) {
            for (const distance of [railDepths[i - 1], railDepths[i]]) {
                railPoints.push(edge.clone().setZ(-distance));
            }
        }
    }
    const railGeometry = new BufferGeometry().setFromPoints(railPoints);
    const railPositions = railGeometry.getAttribute('position');
    const railColors = new Float32BufferAttribute(new Float32Array(railPoints.length * 3), 3);
    railGeometry.setAttribute('color', railColors);
    const railMaterial = new LineBasicMaterial({ vertexColors: true, fog: false });
    const floorRows = Array.from(
        { length: 12 },
        () =>
            new LineSegments(
                floorRowGeometry,
                new LineBasicMaterial({ transparent: true, depthWrite: false, fog: false }),
            ),
    );
    scene.add(new LineSegments(railGeometry, railMaterial), ...floorRows);

    const noteGeometry = new RingGeometry(0.103 * noteScale, noteRadius, 4, 1, Math.PI / 4);
    const colors = noteTints.map((color) => new Color(color));
    const glowPlane = new PlaneGeometry(1, 1);
    const glowMaterials: ShaderMaterial[] = [];
    const addGlow = (outline: Mesh, width: number, radius: number, intensity: number, depthTest = true) => {
        const uniforms = {
            tint: { value: new Color() },
            alpha: { value: 0 },
            edge: { value: radius / width },
        };
        const material = new ShaderMaterial({
            uniforms,
            transparent: true,
            depthWrite: false,
            depthTest,
            blending: AdditiveBlending,
            vertexShader: `varying vec2 point; void main() {
                point = uv - .5;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`,
            fragmentShader: `varying vec2 point;
                uniform vec3 tint;
                uniform float alpha, edge;
                void main() {
                    float distanceToEdge = abs(max(abs(point.x), abs(point.y)) - edge);
                    gl_FragColor = vec4(tint, (1.0 - smoothstep(.008, .11, distanceToEdge)) * alpha);
                    #include <colorspace_fragment>
                }`,
        });
        glowMaterials.push(material);
        const halo = new Mesh(glowPlane, material);
        halo.scale.setScalar(width);
        halo.position.z = -0.001;
        halo.renderOrder = outline.renderOrder - 1;
        outline.add(halo);
        return (color: Color, opacity: number) => {
            uniforms.tint.value.copy(color);
            uniforms.alpha.value = opacity * intensity;
        };
    };
    const opaqueMaterials = colors.map((color) => new MeshBasicMaterial({ color }));
    const makeOutline = () => {
        const translucent = new MeshBasicMaterial({ transparent: true, depthWrite: false });
        const mesh = new Mesh(noteGeometry, translucent);
        return { mesh, translucent, updateGlow: addGlow(mesh, 0.197 * noteScale, 0.077 * noteScale, 0.1) };
    };
    const outlines = Array.from({ length: poolSize }, makeOutline);
    scene.add(...outlines.map(({ mesh }) => mesh));

    const shardGeometry = new TetrahedronGeometry(0.8);
    const shardMaterial = new MeshBasicMaterial({ color: '#ffffff', fog: false });
    const particles = new InstancedMesh(shardGeometry, shardMaterial, maxShards);
    particles.frustumCulled = false;
    scene.add(particles);
    const piece = new Object3D();
    const shards: Shard[] = [];
    const cursorGeometry = new RingGeometry(0.0325 * cursorScale, 0.0403 * cursorScale, 4, 1, Math.PI / 4);
    const cursorMaterial = new MeshBasicMaterial({
        color: '#edfffa',
        depthTest: false,
        depthWrite: false,
        fog: false,
    });
    const pointer = new Mesh(cursorGeometry, cursorMaterial);
    pointer.renderOrder = 3;
    const updateCursorGlow = addGlow(pointer, 0.0702 * cursorScale, 0.0247 * cursorScale, 0.16, false);
    updateCursorGlow(cursorMaterial.color, 1);
    scene.add(pointer);
    let lastFrame = performance.now();
    const clampToBoundary = (value: number) =>
        Math.max(margin + cursorPadding, Math.min(1 - margin - cursorPadding, value));
    const pointOnBoard = (point: Point) => ({
        x: clampToBoundary(point.x + camera.position.x),
        y: clampToBoundary(point.y - camera.position.y),
    });
    const panDistance = (coordinate: number) => Math.max(-0.5, Math.min(0.5, coordinate - 0.5)) * 0.085;

    let mouthX = 1;
    let mouthY = 1;
    const taper = (distance: number) => 1 - distance / depth;

    return {
        setPalette({ page, border, muted, text }: ScenePalette) {
            const tint = (target: Color, cssColor: string, fallback: string) => {
                const rgb = toRgb(cssColor) ?? toRgb(fallback)!;
                const clamp = (value: number) => Math.max(0, Math.min(1, value));
                target.setRGB(clamp(rgb.r), clamp(rgb.g), clamp(rgb.b), SRGBColorSpace);
            };
            tint(background, page, '#080d1a');
            tint(railInk, border, '#346991');
            const rowInk = new Color();
            tint(rowInk, muted, '#2e5696');
            floorRows.forEach(({ material }) => material.color.copy(rowInk));
            tint(cursorMaterial.color, text, '#edfffa');
            updateCursorGlow(cursorMaterial.color, 1);
            const ink = new Color();
            railPoints.forEach(({ z }, i) => {
                ink.copy(background).lerp(railInk, depthVisibility(-z));
                railColors.setXYZ(i, ink.r, ink.g, ink.b);
            });
            railColors.needsUpdate = true;
        },
        pointOnBoard,
        playfieldBounds() {
            const scale = viewportScale(camera.aspect);
            return {
                left: 0.5 + (margin - 0.5 - camera.position.x) / scale.x,
                top: 0.5 + (margin - 0.5 + camera.position.y) / scale.y,
                width: (1 - 2 * margin) / scale.x,
                height: (1 - 2 * margin) / scale.y,
            };
        },
        confinePointer(pointer: Point) {
            const point = pointOnBoard(pointer);
            return { x: point.x - camera.position.x, y: point.y + camera.position.y };
        },
        aim(cursor: Point | null, reduced: boolean) {
            const now = performance.now();
            const easing = reduced ? 1 : 1 - Math.exp(-14 * Math.min(0.05, (now - lastFrame) / 1000));
            lastFrame = now;
            const targetX = !reduced && cursor ? panDistance(cursor.x) : 0;
            const targetY = !reduced && cursor ? -panDistance(cursor.y) : 0;
            camera.position.x += (targetX - camera.position.x) * easing;
            camera.position.y += (targetY - camera.position.y) * easing;
            return cursor ? pointOnBoard(cursor) : null;
        },
        resize(width: number, height: number) {
            if (!width || !height) return;
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.setSize(width, height, false);
            camera.aspect = width / height;
            camera.fov = fieldOfView(camera.aspect);
            camera.updateProjectionMatrix();
            const scale = viewportScale(camera.aspect);
            const overscan = 1.18;
            mouthX = (scale.x * overscan + 0.1) / tunnelWidth;
            mouthY = (scale.y * overscan + 0.1) / (2 * floorDepthY);
            railPoints.forEach(({ x, y, z }, i) => {
                const blend = taper(-z);
                railPositions.setXYZ(i, x * (1 + (mouthX - 1) * blend), y * (1 + (mouthY - 1) * blend), z);
            });
            railPositions.needsUpdate = true;
            railGeometry.computeBoundingSphere();
        },
        shatter(note: Note, noteIndex: number, time: number, reduced: boolean, hardcore: boolean) {
            const count = reduced ? MathUtils.randInt(4, 6) : MathUtils.randInt(8, 13);
            const rotation = Math.random() * 2 * Math.PI;
            const scale = hardcore ? hardcoreScale : 1;
            const halfWidth = noteRadius * Math.SQRT1_2 * scale;
            const center = laneCenter(note.cell);
            const color = colors[colorSlot(noteIndex)];
            for (let i = 0; i < count; i++) {
                const angle = rotation + ((i + Math.random()) / count) * 2 * Math.PI;
                const dx = Math.cos(angle);
                const dy = Math.sin(angle);
                const edge = halfWidth / Math.max(Math.abs(dx), Math.abs(dy));
                const origin = center.clone().add(new Vector3(dx * edge, dy * edge, 0));
                const force = reduced ? 0.16 : 0.28 + Math.random() * 0.48;
                shards.push({
                    start: time,
                    life: reduced ? 0.2 : 0.37 + Math.random() * 0.2,
                    origin,
                    velocity: new Vector3(dx * force, dy * force, Math.random() * 0.35),
                    spin: new Vector3(Math.random() * 7, Math.random() * 9, Math.random() * 10),
                    size: (0.018 + Math.random() * 0.022) * scale,
                    color,
                });
            }
            if (shards.length > maxShards) {
                shards.splice(0, shards.length - maxShards);
            }
        },
        reset() {
            shards.length = 0;
        },
        render({ time, notes, index, window, active, idle, reduced, cursor, hardcore, playbackRate }: Frame) {
            const travel =
                !reduced && (active || idle) ? Math.max(0, time) * speed * (idle ? idlePlaybackRate : playbackRate) : 0;
            floorRows.forEach((row, i) => {
                const distance = (i * 2 - (travel % 2) + depth) % depth;
                row.position.z = -distance;
                const blend = taper(distance);
                row.scale.set(1 + (mouthX - 1) * blend, 1 + (mouthY - 1) * blend, 1);
                row.material.opacity = depthVisibility(distance) * MathUtils.smoothstep(distance, 0, 0.6);
                row.visible = row.material.opacity > 0;
            });
            outlines.forEach(({ mesh: outline, translucent, updateGlow }, i) => {
                const note = notes[index + i];
                outline.visible = active && !!note && note.time <= time + approach && (!reduced || i === 0);
                if (!outline.visible || !note) return;
                const offset = time - note.time;
                const remaining = Math.max(0, -offset);
                outline.position.copy(laneCenter(note.cell));
                outline.position.z = reduced ? 0 : -remaining * speed;
                outline.scale.setScalar(hardcore ? hardcoreScale : 1);
                const slot = colorSlot(index + i);
                const visibility =
                    offset <= 0
                        ? 1 - MathUtils.smoothstep(remaining / approach, 0, fadeInAtRemaining)
                        : 1 - MathUtils.smoothstep(offset, 0, noteWindow(notes, index + i, window));
                if (visibility === 1) {
                    outline.material = opaqueMaterials[slot];
                } else {
                    translucent.color.copy(colors[slot]);
                    translucent.opacity = MathUtils.lerp(minNoteOpacity, 1, visibility);
                    outline.material = translucent;
                }
                updateGlow(colors[slot], outline.material.opacity);
            });
            let count = 0;
            for (let i = shards.length - 1; i >= 0; i--) {
                const shard = shards[i];
                const age = Math.max(0, time - shard.start);
                if (age >= shard.life) {
                    shards.splice(i, 1);
                    continue;
                }
                piece.position.copy(shard.origin).addScaledVector(shard.velocity, age);
                piece.position.y -= age * age * (reduced ? 0.15 : 0.9);
                piece.rotation.set(shard.spin.x * age, shard.spin.y * age, shard.spin.z * age);
                const size = shard.size * (1 - age / shard.life);
                piece.scale.set(size, size * 1.35, size * 0.45);
                piece.updateMatrix();
                particles.setMatrixAt(count, piece.matrix);
                particles.setColorAt(count++, shard.color);
            }
            particles.count = count;
            particles.instanceMatrix.needsUpdate = true;
            if (particles.instanceColor) {
                particles.instanceColor.needsUpdate = true;
            }
            pointer.visible = !!cursor && boardCell(cursor.x, cursor.y) !== null;
            if (cursor && pointer.visible) {
                pointer.position.copy(world(cursor.x, cursor.y));
            }
            renderer.render(scene, camera);
        },
        dispose() {
            particles.dispose();
            [floorRowGeometry, railGeometry, noteGeometry, shardGeometry, cursorGeometry, glowPlane].forEach(
                (geometry) => geometry.dispose(),
            );
            [
                railMaterial,
                ...floorRows.map(({ material }) => material),
                shardMaterial,
                cursorMaterial,
                ...outlines.map(({ translucent }) => translucent),
                ...opaqueMaterials,
                ...glowMaterials,
            ].forEach((material) => material.dispose());
            renderer.dispose();
        },
    };
};
