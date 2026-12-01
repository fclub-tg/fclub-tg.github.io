async function getKenoResult(serverSeed, tonRandSeed, roundId) {
    const nextIndex = seededIndex(serverSeed, tonRandSeed, 'keno_v1', roundId);
    const balls = Array.from({ length: 40 }, (_, i) => i + 1);
    for (let i = 0; i < 10; i++) {
        const j = i + await nextIndex(balls.length - i);
        [balls[i], balls[j]] = [balls[j], balls[i]];
    }
    return balls.slice(0, 10);
}
