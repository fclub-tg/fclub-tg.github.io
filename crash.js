function getCrashResult(serverSeed, tonRandSeed, commission, v3exp) {
    const [entry, roll] = getRandomNumbers(serverSeed, tonRandSeed);
    if (entry < commission) return 1;
    return Math.min(100000, 1 / roll ** v3exp);
}
