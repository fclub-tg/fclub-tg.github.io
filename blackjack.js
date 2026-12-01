async function getBlackjackResult(serverSeed, tonRandSeed, roundId) {
    const nextIndex = seededIndex(serverSeed, tonRandSeed, 'blackjack_v1', roundId);
    const shoe = Array.from({ length: 6 * 52 }, (_, i) => i % 52);
    for (let i = shoe.length - 1; i > 0; i--) {
        const j = await nextIndex(i + 1);
        [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
    }
    return shoe;
}
