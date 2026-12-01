function getUpgradeResult(serverSeed, tonRandSeed) {
    const [position] = getRandomNumbers(serverSeed, tonRandSeed);
    return position;
}
