function getPlinkoResult(serverSeed, tonRandSeed, balls, rows) {
    const bits = Array.from(mixSeeds(serverSeed, tonRandSeed), byte =>
        byte.toString(2).padStart(8, '0')).join('');
    if (balls * rows > bits.length) throw new Error('Too few seed bits for this board.');

    return Array.from({ length: balls }, (_, i) => {
        const moves = bits.slice(i * rows, (i + 1) * rows);
        const slot = moves.replaceAll('0', '').length;
        return { moves, slot };
    });
}
