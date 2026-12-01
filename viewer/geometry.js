// Containing polygons rank first, followed by distance to the nearest edge.
function polygonDistance([x, y], polygon) {
    let inside = false;
    let nearest = Infinity;
    const epsilon = 1e-8;
    for (let i = 0; i < polygon.length; i++) {
        const [ax, ay] = polygon[i];
        const [bx, by] = polygon[(i + 1) % polygon.length];
        const dx = bx - ax;
        const dy = by - ay;
        const length = dx * dx + dy * dy;
        const dot = (x - ax) * dx + (y - ay) * dy;
        const t = length ? Math.max(0, Math.min(1, dot / length)) : 0;
        const distance = (x - (ax + t * dx)) ** 2 + (y - (ay + t * dy)) ** 2;
        nearest = Math.min(nearest, distance);
        if (polygon.length < 3) continue;
        const onEdge = length === 0 ? distance <= epsilon ** 2
            : Math.abs((y - ay) * dx - (x - ax) * dy) <= epsilon && dot >= -epsilon && dot - length <= epsilon;
        if (onEdge) return -1;
        if ((ay > y) !== (by > y) && x < dx * (y - ay) / dy + ax) inside = !inside;
    }
    return inside ? -1 : nearest;
}
