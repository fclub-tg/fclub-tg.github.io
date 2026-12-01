function arenaBoard({ players, point, winner }) {
    const figure = element('figure', undefined, 'arena-board');
    const canvas = element('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Arena field with the target at (${point.join(', ')}). The winning region is gold.`);
    const controls = element('figcaption');
    const minus = element('button', '−');
    const plus = element('button', '+');
    const zoomLabel = element('output');
    minus.type = plus.type = 'button';
    minus.setAttribute('aria-label', 'Zoom out around target');
    plus.setAttribute('aria-label', 'Zoom in around target');
    controls.append(element('span', 'Field zoom'), minus, zoomLabel, plus);
    figure.append(canvas, controls);

    const ctx = canvas.getContext('2d');
    const palette = ['#6989a0', '#bc7865', '#7e9c8a', '#a286a9', '#a59870', '#658e92'];
    const regions = players.map(({ polygon }, i) => {
        const path = new Path2D();
        polygon.forEach(([x, y], j) => j ? path.lineTo(x, y) : path.moveTo(x, y));
        path.closePath();
        const index = i > winner ? i - 1 : i;
        const color = i === winner ? '#eac171' : palette[index] ?? `hsl(${(index * 137.508) % 360} 25% 54%)`;
        return { path, color };
    });

    let center = [500, 500];
    let zoom = 1;
    const maxZoom = 64;
    const scale = size => (size - 24) * zoom / 1000;
    const list = element('ul', undefined, 'arena-players');
    list.setAttribute('aria-label', 'Participants');
    let selected = -1;
    const buttons = players.map(({ name }, i) => {
        const button = element('button');
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        const swatch = element('span', undefined, 'swatch');
        swatch.style.backgroundColor = regions[i].color;
        button.append(swatch, element('span', name));
        if (i === winner) button.append(element('small', 'Winner'));
        button.onclick = () => select(i);
        const row = element('li');
        row.append(button);
        list.append(row);
        return button;
    });
    figure.append(element('h3', 'Participants'), list);

    function select(index) {
        if (selected >= 0) buttons[selected].setAttribute('aria-pressed', 'false');
        selected = index;
        if (selected >= 0) buttons[selected].setAttribute('aria-pressed', 'true');
        draw();
    }
    let drag;
    let panned = false;
    canvas.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        panned = false;
        canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
        if (event.pointerId !== drag?.id) return;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (!panned && Math.hypot(dx, dy) < 4) return;
        panned = true;
        const unit = scale(canvas.getBoundingClientRect().width);
        center = [center[0] - dx / unit, center[1] - dy / unit];
        drag.x = event.clientX;
        drag.y = event.clientY;
        draw();
    });
    canvas.addEventListener('lostpointercapture', event => {
        if (event.pointerId === drag?.id) drag = undefined;
    });
    canvas.addEventListener('click', event => {
        if (panned) return;
        const rect = canvas.getBoundingClientRect();
        const unit = scale(rect.width);
        const clicked = [
            center[0] + (event.clientX - rect.left - rect.width / 2) / unit,
            center[1] + (event.clientY - rect.top - rect.height / 2) / unit
        ];
        select(players.findIndex(({ polygon }) => polygonDistance(clicked, polygon) < 0));
    });

    function draw() {
        const size = canvas.getBoundingClientRect().width;
        if (!size) return;
        const pixels = Math.round(size * devicePixelRatio);
        if (canvas.width !== pixels || canvas.height !== pixels) canvas.width = canvas.height = pixels;
        const ratio = pixels / size;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, size, size);
        const unit = scale(size);
        ctx.save();
        ctx.translate(size / 2 - center[0] * unit, size / 2 - center[1] * unit);
        ctx.scale(unit, unit);
        for (const { path, color } of regions) {
            ctx.fillStyle = color;
            ctx.fill(path);
        }
        if (selected >= 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.fill(regions[selected].path);
        }
        ctx.restore();

        const x = size / 2 + (point[0] - center[0]) * unit;
        const y = size / 2 + (point[1] - center[1]) * unit;
        ctx.beginPath();
        ctx.moveTo(x - 8, y);
        ctx.lineTo(x + 8, y);
        ctx.moveTo(x, y - 8);
        ctx.lineTo(x, y + 8);
        ctx.strokeStyle = '#181510';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = '#fffaf0';
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    function setZoom(next, nextCenter) {
        zoom = next;
        center = nextCenter;
        zoomLabel.value = Math.round(zoom * 100) + '%';
        minus.disabled = zoom <= 1;
        plus.disabled = zoom >= maxZoom;
        draw();
    }
    minus.onclick = () => setZoom(Math.max(1, zoom / 2), point);
    plus.onclick = () => setZoom(Math.min(maxZoom, zoom * 2), point);
    canvas.addEventListener('wheel', event => {
        event.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1);
        const next = Math.max(1, Math.min(maxZoom, zoom * Math.exp(-delta * 0.002)));
        if (next === zoom) return;
        const shift = (1 - zoom / next) / scale(rect.width);
        setZoom(next, next === 1 ? [500, 500] : [
            center[0] + (event.clientX - rect.left - rect.width / 2) * shift,
            center[1] + (event.clientY - rect.top - rect.height / 2) * shift
        ]);
    }, { passive: false });
    new ResizeObserver(draw).observe(canvas);
    setZoom(1, center);
    return figure;
}
