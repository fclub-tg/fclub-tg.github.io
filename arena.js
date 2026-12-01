function getArenaResult(serverSeed, tonRandSeed) {
    const [rollX, rollY] = getRandomNumbers(serverSeed, tonRandSeed);
    const x = Math.round(rollX * 1_000_000) / 1000;
    const y = Math.round(rollY * 1_000_000) / 1000;
    return { x, y };
}
