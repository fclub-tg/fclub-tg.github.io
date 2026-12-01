function seedBytes(hex) {
    if (typeof hex !== 'string' || !/^[a-f0-9]{64}$/i.test(hex)) {
        throw new Error('Expected a 32-byte hexadecimal seed.');
    }
    return Uint8Array.from(hex.match(/../g), pair => parseInt(pair, 16));
}

function mixSeeds(serverSeed, tonRandSeed) {
    const block = seedBytes(tonRandSeed);
    return seedBytes(serverSeed).map((byte, i) => byte ^ block[i]);
}

function toHex(bytes) {
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function getRandomNumbers(serverSeed, tonRandSeed) {
    const words = new DataView(mixSeeds(serverSeed, tonRandSeed).buffer);
    return Array.from({ length: words.byteLength / 4 }, (_, i) => words.getUint32(i * 4, true) / 0xffffffff);
}

function seededIndex(serverSeed, tonRandSeed, version, roundId) {
    const mixed = toHex(mixSeeds(serverSeed, tonRandSeed));
    const prefix = [version, roundId.toLowerCase(), mixed].join(':');
    let counter = 0;
    let offset = 0;
    let digest = new DataView(new ArrayBuffer(0));

    return async function nextIndex(bound) {
        const limit = 2 ** 32 - (2 ** 32 % bound);
        while (true) {
            if (offset === digest.byteLength) {
                const input = new TextEncoder().encode(prefix + ':' + counter++);
                digest = new DataView(await crypto.subtle.digest('SHA-256', input));
                offset = 0;
            }
            const word = digest.getUint32(offset, true);
            offset += 4;
            if (word < limit) return word % bound;
        }
    };
}
