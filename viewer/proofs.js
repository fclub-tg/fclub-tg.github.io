const currencyLabel = currency => currency === 'TON' ? 'GRAM' : currency;
const pretty = value => Number(value.toPrecision(9)).toString();
const sameList = (left, right) => left.length === right.length && left.every((v, i) => v === right[i]);
const cardName = card => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][card % 13]
    + ['♠', '♥', '♣', '♦'][Math.floor(card / 13)];

function multiplierScale(value, target) {
    const end = Math.max(2, Math.ceil(value));
    const scale = { position: (value - 1) / (end - 1), low: '1×', high: end + '×', label: 'Rolled multiplier' };
    if (target !== undefined) scale.target = { value: target, position: (target - 1) / (end - 1) };
    return scale;
}

function step(title) {
    return (text, ...values) => ({ title, text, values });
}

function comparisonValue(value, boundary) {
    const rounded = value.toFixed(2);
    return value !== boundary && rounded === boundary.toFixed(2) ? String(value) : rounded;
}

// Number of ways to choose k items from n without regard to order.
function combinations(n, k) {
    if (k < 0 || k > n) return 0;
    let ways = 1;
    for (let i = 1; i <= Math.min(k, n - k); i++) ways = ways * (n - i + 1) / i;
    return ways;
}

function shuffleStep(version, roundId) {
    return step('Choose each position with equal probability')`Use the round ID without its game letter. Hash the UTF-8 text “${version}:${roundId}:<combined seed>:<counter>” with SHA-256, starting at counter 0. Read eight little-endian 32-bit numbers per digest, then increment the counter. For N available positions, skip numbers at or above 2³² − (2³² mod N). This leaves an equal number of possibilities for every position. Use the remainder after division by N as the index.`;
}

function crashSteps(seeds, commission, exponent, result) {
    const [entry, roll] = getRandomNumbers(...seeds);
    const steps = [step('Read the two draws')`Take the first two groups of four bytes from the combined seed. Read each as an integer with its lowest-value byte first, then divide by 4,294,967,295 to get numbers between 0 and 1: ${entry} and ${roll}.`];
    if (entry < commission) {
        steps.push(step('Check for an instant 1×')`The first draw is below ${pretty(commission * 100)}% of the range, so the multiplier is 1×.`);
    } else {
        steps.push(step('Check for an instant 1×')`The first draw is at or above ${pretty(commission * 100)}% of the range. Use the second draw to calculate the multiplier.`);
        const formula = `1 / ${roll}^${exponent}`;
        steps.push(step('Calculate the multiplier')`Cap ${formula} at 100,000. Result ≈ ${pretty(result)}×.`);
    }
    return steps;
}

const proofViews = {
    crash(seeds, data) {
        const { com, v3exp, version } = data.crashFormula;
        if (version !== 3) throw new Error('Expected a version 3 crash formula.');
        const value = getCrashResult(...seeds, com, v3exp);
        const [entry, roll] = getRandomNumbers(...seeds);
        return {
            title: value.toFixed(2) + '×', detail: 'Crash multiplier',
            explanation: entry < com
                ? `The first draw (${pretty(entry * 100)}%) fell below the round’s ${pretty(com * 100)}% cutoff, so it crashed at 1×.`
                : `The first draw cleared the ${pretty(com * 100)}% instant-crash cutoff. Raising the second draw (${pretty(roll)}) to the power ${v3exp} and taking its reciprocal gives ${value.toFixed(2)}× after the cap and display rounding.`,
            compare: `Compare the replayed ${value.toFixed(2)}× with the crash point you saw in the game. The record supplies the formula only.`,
            settings: `The record specifies Crash v3, an instant-crash cutoff of ${pretty(com * 100)}% and exponent ${v3exp}. Compare these with the round’s published rules.`,
            scale: multiplierScale(value), steps: crashSteps(seeds, com, v3exp, value)
        };
    },

    upgrade(seeds, { chance }) {
        const position = getUpgradeResult(...seeds);
        const success = position < chance;
        const roll = comparisonValue(position * 100, chance * 100);
        const threshold = comparisonValue(chance * 100, position * 100);
        return {
            title: success ? 'Upgrade won' : 'Upgrade lost',
            scale: { position, threshold: chance, low: '0%', high: '100%', label: 'Winning range and rolled position' },
            detail: `Roll ${roll}% · Chance ${threshold}%`,
            explanation: `The seeds place the roll at ${roll}% of the range. It ${success ? 'falls below' : 'is at or above'} the ${threshold}% winning cutoff, so the upgrade ${success ? 'wins' : 'loses'}.`,
            compare: 'Compare the replayed win or loss with the upgrade you saw. The record supplies the chance only.',
            settings: `Check that ${threshold}% was the chance shown for your upgrade.`,
            steps: [step('Read the position')`Divide the first little-endian word by 4,294,967,295 and multiply by 100. The roll is ${pretty(position * 100)}%.`,
                step('Compare with the chance')`Compare the original fractions: ${position} must be strictly below ${chance}. This roll ${success ? 'passes' : 'misses'} the threshold.`]
        };
    },

    rush(seeds, { rush }) {
        const roll = getRushResult(...seeds);
        const firstFailure = rush.chances.findIndex(chance => chance < roll);
        const fail = firstFailure === -1 ? -1 : firstFailure + 1;
        const lost = rush.step === fail;
        return {
            title: lost ? `Lost at step ${fail}` : rush.step === 0 ? 'No steps played' : `Cashed out at step ${rush.step}`,
            detail: `Roll ${roll.toFixed(2)}% · ${fail === -1 ? 'All steps clear' : 'First losing step: ' + fail}`,
            rushSteps: rush.mps.map((multiplier, i) => ({
                multiplier, chance: rush.chances[i],
                losing: lost && i === firstFailure,
                exited: !lost && i + 1 === rush.step,
                blocked: firstFailure >= 0 && (i > firstFailure || (i === firstFailure && !lost))
            })),
            matches: rush.failStep === undefined ? undefined : rush.failStep === fail,
            compared: 'First losing step',
            compare: 'Compare the first losing step with the game. This record omits the separate losing-step value.',
            settings: `Check the recorded stop at step ${rush.step} and the step multipliers against your round.`,
            explanation: `Every step uses the same ${pretty(roll)}% roll. Each chance is the cumulative chance of clearing that step. ${fail === -1 ? 'This roll clears every step.' : `Step ${fail} is the first with a chance below the roll (${rush.chances[fail - 1]}%).`} ${rush.step > 0 && rush.step < fail ? `You cashed out at step ${rush.step}, before that loss.` : ''}`.trim(),
            steps: [step('Calculate the roll')`Divide the first little-endian word by 4,294,967,295 and multiply by 100. The roll is ${pretty(roll)}%.`,
                step('Compare the thresholds')`Read the thresholds in order. The first threshold strictly below the roll is the losing step.`,
                fail === -1 ? step('Check the last step')`The roll is low enough to clear every step.` : step('Find the losing step')`Step ${fail} has a ${rush.chances[fail - 1]}% threshold.`]
        };
    },

    plinko(seeds, { plinko }) {
        const { balls, rows, multipliers } = plinko;
        const result = getPlinkoResult(...seeds, balls, rows)
            .map(ball => ({ ...ball, multiplier: multipliers[ball.slot] }));
        const perBall = plinko.amount / balls;
        const payout = Math.floor(result.reduce((sum, b) => sum + perBall * b.multiplier, 0) * 100) / 100;
        const expected = multipliers.reduce((sum, mp, slot) => sum + mp * combinations(rows, slot) / 2 ** rows, 0);
        return {
            title: `${balls} ball${balls === 1 ? '' : 's'} dropped`,
            detail: `Entry ${plinko.amount} GRAM · Return ${payout} GRAM`,
            explanation: `Each ball uses the next ${rows} bits to choose left or right at each row. The landing slots (${result.map(b => b.slot).join(', ')}) give a combined return of ${payout} GRAM on ${plinko.amount} GRAM.`,
            compare: 'Compare the landing slots and total return with your game. The record supplies the board settings and stake.',
            settings: `Check the ${plinko.amount} GRAM stake, ${balls} balls, ${rows} rows and slot multipliers against the board you played. With equally likely left and right moves, this board returns ${(expected * 100).toFixed(2)}% of stakes on average before rounding.`,
            plinkoBoard: { rows, result, multipliers },
            groups: result.map(({ moves, slot, multiplier }, i) => ({
                label: `Ball ${i + 1} · Slot ${slot} · ${multiplier}×`, values: [...moves].map(bit => bit === '1' ? '↘' : '↙')
            })),
            steps: [step('Read the path bits')`Read the combined bytes from left to right, highest bit first. Each ball takes the next ${rows} unused bits. Ball 1 starts at bit 0; ball 2, if present, starts at bit ${rows}.`,
                step('Find the landing slot')`Zero sends the ball left. One sends it right. Count the ones to find the slot, starting at slot 0.`,
                step('Look up slot multipliers')`Slot multipliers in order: ${multipliers.join(', ')}.`,
                ...result.map((ball, i) => step(`Trace ball ${i + 1}`)`${ball.moves} → slot ${ball.slot} → ${ball.multiplier}×.`),
                step('Calculate the return')`Multiply each slot multiplier by ${perBall} GRAM per ball. Sum the returns and round down to two decimals: ${payout} GRAM.`]
        };
    },

    arena(seeds, { arenaPlayers }) {
        const polygons = arenaPlayers.map(player => player.polygon);
        const { x, y } = getArenaResult(...seeds);
        const point = [x, y];
        const distances = polygons.map(polygon => polygonDistance(point, polygon));
        const nearest = Math.min(...distances);
        if (!Number.isFinite(nearest)) throw new Error('Arena field has no players.');
        const winner = distances.indexOf(nearest);
        return {
            title: arenaPlayers[winner].name, detail: `Winning region · Target (${point.join(', ')})`,
            explanation: `The first draw sets the horizontal coordinate and the second sets the vertical coordinate. On the supplied field, (${point.join(', ')}) selects ${arenaPlayers[winner].name}’s region. Coordinates start at the top left and increase rightward and downward.`,
            compare: 'Compare this winning region and target with the field shown in the game. The record supplies the polygons.',
            settings: 'The game uses entry amounts to size the regions. A larger region covers more possible targets. This replay uses the supplied polygons; confirming their stake shares requires the original entries.',
            field: { players: arenaPlayers, point, winner },
            steps: [step('Locate the target')`Read two little-endian words, divide each by 4,294,967,295, then scale to a 1,000 × 1,000 field. Round each coordinate to three decimals: (${point.join(', ')}).`,
                step('Match the region')`Select the first player polygon containing the point, including its edges. If it falls in a gap, pick the nearest polygon.`,
                step('Identify the winner')`The selected region belongs to ${arenaPlayers[winner].name}.`]
        };
    },

    limbo(seeds, { limbo }) {
        const currency = currencyLabel(limbo.currency);
        const value = getLimboResult(...seeds);
        const won = value >= limbo.target;
        const payout = won ? limbo.stakeUnits * Math.round(limbo.target * 100) / 10000 : 0;
        const steps = crashSteps(seeds, 0.03, 0.97, value);
        const displayed = comparisonValue(value, limbo.target);
        const stake = limbo.stakeUnits / 100;
        return {
            title: displayed + '×', detail: `Target ${limbo.target}× · ${won ? 'Win' : 'Loss'} · Payout ${payout} ${currency}`,
            explanation: `The roll of ${displayed}× ${won ? 'reaches' : 'falls short of'} your ${limbo.target}× target. ${won ? `Your ${stake} ${currency} stake returns ${stake} × ${limbo.target} = ${payout} ${currency}.` : `Your ${stake} ${currency} stake returns 0.`}`,
            compared: 'Rolled multiplier and payout',
            settings: `Check your target (${limbo.target}×) and stake (${stake} ${currency}). Limbo v2 fixes the instant-1× cutoff at 3% and the exponent at 0.97.`,
            scale: multiplierScale(value, limbo.target),
            matches: Math.abs(value - limbo.roll) <= Number.EPSILON * value * 4 && payout === limbo.payout,
            steps: [...steps, step('Check the target')`The full roll is ${value}×. A roll equal to or above ${limbo.target}× wins. This round ${won ? 'won' : 'lost'} and returned ${payout} ${currency}.`]
        };
    },

    async keno(seeds, { keno }, roundId) {
        const currency = currencyLabel(keno.currency);
        const { picks, risk, stakeUnits } = keno;
        const drawn = await getKenoResult(...seeds, roundId);
        const matching = picks.filter(n => drawn.includes(n));
        const hits = matching.length;
        const payTable = kenoMultipliers[risk][picks.length - 1];
        const multiplier = payTable[hits];
        const expected = payTable.reduce((sum, mp, h) =>
            sum + mp * combinations(picks.length, h) * combinations(40 - picks.length, 10 - h) / combinations(40, 10), 0);
        const payout = Math.floor(stakeUnits * multiplier + 1e-6) / 100;
        return {
            title: `${hits} of ${picks.length} hit`, detail: `${multiplier}× · Payout ${payout} ${currency}`,
            explanation: `The seeds and round ID select ten different balls from 1–40. ${hits ? 'Matching picks: ' + matching.join(', ') : 'None of your picks were drawn'}. With ${picks.length} picks at ${risk} risk, that pays ${multiplier}×, or ${payout} ${currency}.`,
            compared: 'Draw order, hit count, multiplier and payout',
            settings: `Check your picks (${picks.join(', ')}), risk (${risk}) and stake (${stakeUnits / 100} ${currency}) against your bet. With ten balls drawn uniformly without replacement, this pay table returns ${(expected * 100).toFixed(2)}% of stakes on average before rounding.`,
            kenoBoard: { picks, drawn },
            matches: sameList(drawn, keno.drawn) && hits === keno.hits && multiplier === keno.multiplier && payout === keno.payout,
            steps: [shuffleStep('keno_v1', roundId), step('Draw ten balls')`Start with balls 1–40. At each of ten positions, swap in a uniformly selected ball from the remaining positions. Draw order: ${drawn.join(' → ')}.`,
                step('Count the hits')`Compare the draw to the picks (${picks.join(', ')}). The ${risk}-risk table pays ${multiplier}× for ${hits} ${hits === 1 ? 'hit' : 'hits'} on ${picks.length} picks.`,
                step('Calculate the payout')`Multiply ${stakeUnits} stake units by ${multiplier}, floor with the rounding tolerance of 0.000001, then divide by 100 for ${payout} ${currency}.`]
        };
    },

    async blackjack(seeds, { blackjack: game }, roundId) {
        if (game.deckCount !== 6) throw new Error('Unsupported blackjack shoe: version 1 requires six decks.');
        const actions = game.actions.map(move => move.action);
        const shoe = await getBlackjackResult(...seeds, roundId);
        const result = replayBlackjack(shoe, actions, game.openingUnits);
        const indexes = cards => cards.map(card => card.deckIndex);
        const insured = actions.includes('insure') ? game.openingUnits / 2 : 0;
        const wagered = result.hands.reduce((sum, hand) => sum + hand.stake, insured);
        const money = units => `${units / 100} ${currencyLabel(game.currency)}`;
        const names = { lose: 'Loss', win: 'Win', blackjack: 'Blackjack', push: 'Push', bust: 'Bust' };
        const matches = wagered === game.wageredUnits && insured === game.insuranceUnits && sameList(result.dealer, indexes(game.dealerCards))
            && result.hands.length === game.hands.length && result.hands.every((hand, i) => {
                const recorded = game.hands[i];
                return sameList(hand.cards, indexes(recorded.cards)) && hand.outcome === recorded.outcome
                    && hand.payout === recorded.payoutUnits && hand.stake === recorded.stakeUnits;
            }) && result.payout === game.payoutUnits && result.insurancePayout === game.insurancePayoutUnits;
        return {
            title: result.dealer.length === 2 && handScore(result.dealer) === 21 ? 'Dealer blackjack'
                : result.hands.map(hand => names[hand.outcome]).join(' / '),
            detail: `Payout ${money(result.payout)} · Insurance return ${money(result.insurancePayout)}`,
            groups: [{ label: 'Dealer · ' + handScore(result.dealer), values: result.dealer.map(cardName) },
                ...result.hands.map((hand, i) => ({ label: `Hand ${i + 1} · ${handScore(hand.cards)} · ${names[hand.outcome]}`, values: hand.cards.map(cardName) }))],
            explanation: result.hands.map((hand, i) => `Hand ${i + 1} scored ${handScore(hand.cards)} against the dealer’s ${handScore(result.dealer)}. Its ${money(hand.stake)} stake returned ${money(hand.payout)} (${names[hand.outcome].toLowerCase()}).`).join(' ')
                + (insured ? ` Your ${money(insured)} insurance bet returned ${money(result.insurancePayout)}.` : '')
                + ` In total you wagered ${money(wagered)} and received ${money(result.payout)} back.`,
            compared: 'Dealer and player cards, hand outcomes, stakes, insurance and payouts',
            settings: `Check the opening stake of ${money(game.openingUnits)} and your recorded decisions: ${actions.join(' → ') || 'no actions before settlement'}. Your decisions determine who receives each successive card from the shuffled shoe.`,
            matches, shoe,
            steps: [shuffleStep('blackjack_v1', roundId), step('Shuffle the shoe')`Start with six ordered 52-card decks. Shuffle from the last card backward, swapping each with a uniformly selected card at or before its position.`,
                step('Deal the opening cards')`Deal alternately to player and dealer: ${result.dealt.slice(0, 4).map(cardName).join(' → ')}.`,
                step('Play the recorded actions')`Replay the actions in order: ${actions.join(' → ') || 'opening hand settled immediately'}. A split creates two equal-stake hands. A double doubles the hand’s stake and draws one final card. The dealer stands on all 17s, including soft 17, and skips drawing if every hand busts.`,
                step('Add the payouts')`A win returns twice the hand stake, a push returns the stake, and a natural blackjack returns 2.5 times the stake unless the dealer also has blackjack. Insurance returns three times its stake on dealer blackjack. Hand returns: ${result.hands.map(h => money(h.payout)).join(' + ')}. Add ${money(result.insurancePayout)} from insurance for a total of ${money(result.payout)}.`]
        };
    }
};
