export interface Point {
    x: number;
    y: number;
}

export const margin = 0.223835;
export const cursorScale = 1.2075;
export const focal = 2.5;
const viewScale = 1.2;
const tile = (1 - 2 * margin) / 3;
export const noteScale = 0.85652;
export const noteRadius = 0.115 * noteScale;
export const hardcoreScale = 0.85;
const hardcoreHalfWidth = noteRadius * Math.SQRT1_2 * hardcoreScale;
export const boardOutroDuration = 0.6;

export const boardCell = (x: number, y: number): number | null => {
    const column = (x - margin) / (tile * 3);
    const row = (y - margin) / (tile * 3);
    if (column < 0 || row < 0 || column >= 1 || row >= 1) {
        return null;
    }
    return Math.floor(row * 3) * 3 + Math.floor(column * 3);
};

export const cellCenter = (cell: number) => ({
    x: margin + ((cell % 3) + 0.5) * tile,
    y: margin + (Math.floor(cell / 3) + 0.5) * tile,
});

export const fieldOfView = (aspect: number) =>
    (2 * Math.atan((viewScale * 0.5) / (focal * Math.min(aspect, 1))) * 180) / Math.PI;

export const viewportScale = (aspect: number) => ({
    x: viewScale * Math.max(aspect, 1),
    y: viewScale * Math.max(1 / aspect, 1),
});

export const boardPointFromViewport = (x: number, y: number, width: number, height: number) => {
    const scale = viewportScale(width / height);
    return { x: 0.5 + (x - 0.5) * scale.x, y: 0.5 + (y - 0.5) * scale.y };
};

export const isAimingAtNote = (point: Point | null, cell: number, hardcore: boolean) => {
    if (!point) {
        return false;
    }

    if (!hardcore) {
        return boardCell(point.x, point.y) === cell;
    }
    const center = cellCenter(cell);
    return Math.abs(point.x - center.x) <= hardcoreHalfWidth && Math.abs(point.y - center.y) <= hardcoreHalfWidth;
};
