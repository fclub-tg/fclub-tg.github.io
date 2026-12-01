function roundChecks(proof, view, hash, blockUrl) {
    const section = element('section', undefined, 'verification');
    const heading = element('h3', 'What was checked');
    const list = element('ul');
    section.append(heading, list);

    function check(label, message, passed) {
        const row = element('li');
        if (passed === true) row.classList.add('verified');
        if (passed === false) row.classList.add('error');
        row.append(element('strong', label + ' '), message);
        list.append(row);
    }

    const hashMatches = hash === proof.srvHash.toLowerCase();
    check('Server seed.', hashMatches
        ? 'Its SHA-256 hash matches the hash in the retrieved round record.'
        : 'Mismatch: the revealed seed produces a different hash from the round record.', hashMatches);
    if (view.matches === undefined) {
        check('Game replay.', view.compare);
    } else {
        check('Game replay.', `${view.compared}: ${view.matches ? 'matches the round record' : 'mismatch with the round record'}.`, view.matches);
    }
    if (!hashMatches || view.matches === false) section.classList.add('mismatch');

    const label = element('label', 'Compare the hash you saved before funding (optional)');
    label.htmlFor = 'saved-hash';
    const input = element('input');
    input.id = label.htmlFor;
    input.placeholder = 'Paste your saved hash';
    input.spellcheck = false;
    input.autocomplete = 'off';
    const feedback = element('p', undefined, 'hash-feedback');
    feedback.id = 'hash-feedback';
    feedback.setAttribute('role', 'status');
    input.setAttribute('aria-describedby', feedback.id);
    input.addEventListener('input', () => {
        const value = input.value.trim().toLowerCase();
        const valid = /^[0-9a-f]{64}$/.test(value);
        const mismatch = valid && value !== hash;
        feedback.textContent = !value ? '' : !valid ? 'Enter the full 64-character hexadecimal hash.'
            : mismatch ? 'Mismatch: your saved hash differs from the hash of the revealed seed.'
            : 'Your saved hash matches the revealed seed.';
        feedback.classList.toggle('error', Boolean(value) && (!valid || mismatch));
        feedback.classList.toggle('verified', valid && !mismatch);
        section.classList.toggle('mismatch', !hashMatches || view.matches === false || mismatch);
    });
    section.append(label, input, feedback);

    const manual = element('details');
    manual.append(element('summary', 'Check the block and round settings'));
    const block = element('p');
    block.append('Compare your block ID with ', link('#' + proof.blockSeqId + ' on Tonviewer', blockUrl),
        '. In the block details, compare the random seed (rand_seed) with the TON random seed in the table below.');
    const delta = proof.blockTime - proof.commitTime;
    const timing = delta === 0 ? 'in the same reported second as' : `${Math.abs(delta)} second${Math.abs(delta) === 1 ? '' : 's'} ${delta > 0 ? 'after' : 'before'}`;
    const clockExplanation = proof.gameMode === 'crash_v3'
        ? 'For Crash, the API labels round creation as the commit time. The server normally selects the first block after the previous crash. To audit that selection, also check the previous round’s end time.'
        : 'Both times come from the round record. Your saved hash is the evidence of what you saw before funding.';
    manual.append(block, element('p', `The block timestamp is ${timing} the recorded commit time. ${clockExplanation}`),
        element('p', view.settings));
    section.append(manual);
    return section;
}
