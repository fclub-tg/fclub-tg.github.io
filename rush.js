function getRushResult(serverSeed, tonRandSeed) {
    const [roll] = getRandomNumbers(serverSeed, tonRandSeed);
    return roll * 100;
}
