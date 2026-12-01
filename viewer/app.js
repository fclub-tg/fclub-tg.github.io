const API_ORIGIN = 'https://api.fclub.win';
const GITHUB_URL = 'https://github.com/fclub-tg/fclub-tg.github.io';

document.querySelector('#source-code').href = GITHUB_URL;

const form = document.querySelector('#lookup');
const input = document.querySelector('#game-id');
const statusLine = document.querySelector('#status');
const report = document.querySelector('#report');
const modes = /^(arena_v1|plinko_v1|crash_v3|upgrade_v1|rush_v1|blackjack_v1|keno_v1|limbo_v2)$/;
let latestRequest;

function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function link(text, url) {
    const node = element('a', text);
    node.href = url;
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
    return node;
}

function formatTime(seconds) {
    return new Date(seconds * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

function panel(title, child) {
    const section = element('section', undefined, 'panel');
    section.append(element('h3', title), child);
    return section;
}

function shape(tag, attributes) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
}

function plinkoBoard({ rows, result, multipliers }) {
    const svg = shape('svg', { viewBox: `-0.55 -0.5 ${rows + 1.1} ${rows + 3}`, class: 'board',
        role: 'img', 'aria-label': `Plinko slot multipliers from left to right: ${multipliers.join(', ')}. Landing slots in ball order: ${result.map(ball => ball.slot).join(', ')}.` });
    for (let row = 0; row < rows; row++) {
        for (let peg = 0; peg <= row; peg++) {
            svg.append(shape('circle', { cx: (rows - row) / 2 + peg, cy: row, r: 0.09, fill: 'var(--muted)' }));
        }
    }
    for (const ball of result) {
        let x = rows / 2;
        const points = [[x, 0]];
        for (const bit of ball.moves) {
            x += bit === '1' ? 0.5 : -0.5;
            points.push([x, points.length]);
        }
        svg.append(shape('polyline', { points: points.map(p => p.join(',')).join(' '),
            fill: 'none', stroke: 'var(--gold)', 'stroke-width': 0.13, opacity: 0.65 }));
        svg.append(shape('circle', { cx: x, cy: rows, r: 0.22, fill: 'var(--gold)' }));
    }
    const landed = new Set(result.map(ball => ball.slot));
    multipliers.forEach((multiplier, slot) => {
        const cell = shape('g', { transform: `translate(${slot} ${rows + 1.4})`, class: landed.has(slot) ? 'slot landed' : 'slot' });
        cell.append(shape('rect', { x: -0.47, y: -1, width: 0.94, height: 2, rx: 0.12 }));
        const label = shape('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' });
        label.textContent = multiplier + '×';
        cell.append(label);
        svg.append(cell);
    });
    return svg;
}

function render(proof, mode, view, hash, gameId) {
    const head = element('div', undefined, 'reporthead');
    const title = element('h2', mode[0].toUpperCase() + mode.slice(1) + ' result');
    title.id = 'result-title';
    title.tabIndex = -1;
    const source = link('View calculation ↗', `${GITHUB_URL}/blob/main/${mode}.js`);
    source.className = 'source';
    head.append(title, source);

    const outcome = element('div', undefined, 'outcome');
    outcome.append(element('div', view.title, 'big'), element('div', view.detail, 'caption'));
    if (view.scale) {
        const { position, threshold, target, low, high, label } = view.scale;
        const scale = element('div', undefined, 'scale');
        const track = element('div', undefined, 'track');
        const marker = element('span', undefined, 'marker');
        marker.style.left = position * 100 + '%';
        if (threshold !== undefined) {
            const range = element('span', undefined, 'range');
            range.style.width = threshold * 100 + '%';
            track.append(range);
        }
        if (target) {
            const left = target.position < 0;
            const right = target.position > 1;
            const offset = Math.max(0, Math.min(1, target.position)) * 100;
            const caption = element('span', `${left ? '← ' : ''}Target ${target.value}×${right ? ' →' : ''}`, 'target-label');
            caption.style.left = offset + '%';
            caption.style.transform = `translateX(-${offset}%)`;
            const row = element('div', undefined, 'target-row');
            row.append(caption);
            scale.append(row);
            if (!left && !right) {
                const tick = element('span', undefined, 'target-tick');
                tick.style.left = offset + '%';
                track.append(tick);
            }
        }
        track.append(marker);
        scale.setAttribute('role', 'img');
        scale.setAttribute('aria-label', `${label}: ${view.title}. ${view.detail}. Scale from ${low} to ${high}.`);
        scale.append(track, element('span', low), element('span', label), element('span', high));
        outcome.append(scale);
    }
    if (view.kenoBoard) {
        const { picks, drawn } = view.kenoBoard;
        const board = element('ol', undefined, 'keno-board');
        board.setAttribute('aria-label', 'Keno field');
        for (let number = 1; number <= 40; number++) {
            const cell = element('li', number);
            const picked = picks.includes(number);
            const drawnHere = drawn.includes(number);
            if (picked) cell.classList.add('picked');
            if (drawnHere) cell.classList.add('drawn');
            if (picked || drawnHere) cell.append(element('span', picked && drawnHere ? ' hit' : picked ? ' picked' : ' drawn', 'sr'));
            board.append(cell);
        }
        const legend = element('div', undefined, 'keno-legend');
        legend.append(element('span', 'Picked', 'picked'), element('span', 'Drawn', 'drawn'), element('span', 'Hit', 'picked drawn'));
        outcome.append(element('h3', 'Keno field'), board, legend);
    }
    if (view.rushSteps) {
        const tiles = element('ol', undefined, 'rush-steps');
        for (const { multiplier, chance, losing, exited, blocked } of view.rushSteps) {
            const tile = element('li', undefined, 'tile');
            if (losing) tile.classList.add('losing');
            if (exited) tile.classList.add('exited');
            if (blocked) tile.classList.add('blocked');
            tile.append(element('strong', multiplier + '×'), element('small', chance + '%'));
            if (losing) tile.append(element('span', 'Lost here', 'sr'));
            if (exited) tile.append(element('span', 'Cashed out here', 'sr'));
            if (blocked) tile.append(element('span', 'Unreachable with this roll', 'sr'));
            tiles.append(tile);
        }
        outcome.append(element('h3', 'Step multipliers and chances'), tiles);
        if (view.rushSteps.some(s => s.losing)) outcome.append(element('small', 'Red marks the first losing step. Later steps are greyed out.'));
        if (view.rushSteps.some(s => s.exited)) outcome.append(element('small', 'Green marks your cashout step.'));
    }
    let groupContainer = outcome;
    if (view.plinkoBoard && view.groups.length > 3) {
        groupContainer = element('details');
        groupContainer.append(element('summary', 'Show individual ball paths'));
        outcome.append(groupContainer);
    }
    for (const group of view.groups ?? []) {
        groupContainer.append(element('h3', group.label));
        const tiles = element('div', undefined, 'tiles');
        group.values.forEach((v, i) => tiles.append(element('span', v, group.marked?.includes(i) ? 'hit tile' : 'tile')));
        groupContainer.append(tiles);
    }
    if (view.field) outcome.append(arenaBoard(view.field));
    if (view.plinkoBoard) outcome.insertBefore(plinkoBoard(view.plinkoBoard), outcome.children[2] ?? null);
    if (view.shoe) {
        const first = element('ol', undefined, 'shoe');
        const rest = element('ol', undefined, 'shoe');
        rest.start = 11;
        view.shoe.forEach((card, i) => (i < 10 ? first : rest).append(element('li', cardName(card))));
        outcome.append(element('h3', 'Shuffled shoe'), first);
        const details = element('details');
        const expandLabel = `Show all ${view.shoe.length} cards`;
        const summary = element('summary', expandLabel);
        details.addEventListener('toggle', () => {
            summary.textContent = details.open ? 'Show first 10 cards' : expandLabel;
        });
        details.append(summary, rest);
        outcome.append(details);
    }

    const fields = element('table', undefined, 'round-data');
    fields.append(element('caption', 'Round data', 'sr'));
    const body = fields.createTBody();
    const field = (label, value) => {
        const row = body.insertRow();
        const heading = element('th', label);
        heading.scope = 'row';
        row.append(heading);
        row.insertCell().append(value);
    };
    field('Game ID', gameId);
    field('Game mode', proof.gameMode);
    field('Server seed', proof.srvSeed);
    field('Hash in round record', proof.srvHash);
    field('Commit time (UTC)', formatTime(proof.commitTime));
    const blockUrl = 'https://tonviewer.com/block/(-1,8000000000000000,' + proof.blockSeqId + ')';
    field('TON masterchain block', link('#' + proof.blockSeqId + ' on Tonviewer ↗', blockUrl));
    field('Block time (UTC)', formatTime(proof.blockTime));
    field('TON random seed', proof.blockSeed);

    const checks = roundChecks(proof, view, hash, blockUrl);
    const steps = element('ol', undefined, 'steps');
    const mixed = toHex(mixSeeds(proof.srvSeed, proof.blockSeed));
    const instructions = [
        step('Fingerprint the server seed')`Decode each pair of hexadecimal characters into one byte. Apply SHA-256 to those bytes. The resulting hash is ${hash}`,
        step('Combine the seeds')`Compare the bits in the two seeds, in order. Different bits give 1 and matching bits give 0 (XOR). This produces ${mixed}`,
        ...view.steps
    ];
    for (const { title, text, values } of instructions) {
        const item = element('li');
        const description = element('p');
        text.forEach((part, i) => {
            description.append(part);
            if (i < values.length) {
                const value = values[i];
                description.append(element('code', value, /^[0-9a-f]{64}$/i.test(value) ? 'digest' : undefined));
            }
        });
        item.append(element('h4', title), description);
        steps.append(item);
    }
    const panels = element('div', undefined, 'panels');
    const math = element('details');
    math.append(element('summary', 'Show exact calculation steps'), steps);
    const sources = element('p', undefined, 'source');
    sources.append(link('Seed calculation', GITHUB_URL + '/blob/main/utils.js'));
    if (mode === 'keno' || mode === 'blackjack') {
        sources.append(' · ', link(mode === 'keno' ? 'Keno payout table' : 'Blackjack settlement rules',
            GITHUB_URL + '/blob/main/viewer/' + mode + '.js'));
    }
    math.append(sources);
    const explanation = element('div');
    explanation.append(element('p', view.explanation), math);
    panels.append(panel('Step by step', explanation), panel('Round data', fields));
    report.replaceChildren(head, checks, outcome, panels);
    report.hidden = false;
    title.focus({ preventScroll: true });
    report.scrollIntoView({ block: 'start' });
}

async function checkGame(value, updateUrl = false) {
    latestRequest?.abort();
    const request = new AbortController();
    latestRequest = request;
    const gameId = value.trim().replace(/^#\s*/, '').toLowerCase();
    report.hidden = true;
    statusLine.className = '';
    if (!/^[acprubkl][0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(gameId)) {
        statusLine.textContent = 'Enter the full game ID, including its game letter and hyphens.';
        input.focus();
        return;
    }
    input.value = gameId;
    const fragment = '#game=' + gameId;
    if (updateUrl && location.hash !== fragment) history.pushState(null, '', fragment);
    statusLine.textContent = 'Loading round…';
    try {
        const url = new URL('/api/blockchain.checkGame', API_ORIGIN);
        url.searchParams.set('input', JSON.stringify(gameId));
        const response = await fetch(url, { signal: request.signal });
        if (!response.ok) throw new Error(response.status === 404 ? 'Round not found. Check the ID and try again.' :
            `The round could not be loaded (HTTP ${response.status}). Check that it has finished and try again.`);
        const proof = (await response.json()).result?.data;
        if (!proof || !modes.test(proof.gameMode)) throw new Error('Missing or unsupported game mode in the round data.');
        if (!crypto.subtle) throw new Error('Open this checker using HTTPS, localhost, or a local file to verify SHA-256.');
        const hash = toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', seedBytes(proof.srvSeed))));
        const [mode] = proof.gameMode.split('_v');
        const view = await proofViews[mode]([proof.srvSeed, proof.blockSeed], proof.gameData, gameId.slice(1));
        if (request !== latestRequest) return;
        render(proof, mode, view, hash, gameId);
        statusLine.textContent = '';
    } catch (error) {
        if (request !== latestRequest) return;
        statusLine.className = 'error';
        statusLine.textContent = error instanceof TypeError ? 'Could not read the round. Check your connection and try again.' : error.message;
    }
}

form.addEventListener('submit', event => {
    event.preventDefault();
    checkGame(input.value, true);
});

function loadSharedRound() {
    const gameId = new URLSearchParams(location.hash.slice(1)).get('game');
    if (gameId !== null) {
        input.value = gameId;
        checkGame(gameId);
    } else {
        latestRequest?.abort();
        latestRequest = undefined;
        input.value = '';
        report.hidden = true;
        statusLine.textContent = '';
    }
}

// Keep the share link when jumping between sections of an open round.
for (const anchor of document.querySelectorAll('header a[href^="#"]')) {
    anchor.addEventListener('click', event => {
        if (!location.hash.startsWith('#game=') || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const section = document.querySelector(anchor.hash);
        section.tabIndex = -1;
        section.focus({ preventScroll: true });
        section.scrollIntoView();
    });
}

window.addEventListener('hashchange', loadSharedRound);
loadSharedRound();

