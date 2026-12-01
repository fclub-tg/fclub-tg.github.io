function cardValue(card) {
    return Math.min(10, card % 13 + 1);
}

function handScore(cards) {
    const ranks = cards.map(cardValue);
    const total = ranks.reduce((sum, rank) => sum + rank, 0);
    return total <= 11 && ranks.includes(1) ? total + 10 : total;
}

function replayBlackjack(shoe, actions, openingUnits) {
    const dealer = [shoe[1], shoe[3]];
    let hands = [{ cards: [shoe[0], shoe[2]], stake: openingUnits }];
    let cursor = 4;
    let active = 0;
    let insured = false;
    let insuranceOffer = dealer[0] % 13 === 0;
    const dealerNatural = handScore(dealer) === 21;
    const openingNatural = handScore(hands[0].cards) === 21;

    for (const action of actions) {
        if (insuranceOffer && ['insure', 'declineInsurance'].includes(action)) {
            insured = action === 'insure';
            insuranceOffer = false;
            continue;
        }
        const hand = hands[active];
        if (insuranceOffer || dealerNatural || openingNatural || !hand) throw new Error('Unexpected move.');
        const twoCards = hand.cards.length === 2;
        if (action === 'split' && twoCards && hands.length === 1 &&
            cardValue(hand.cards[0]) === cardValue(hand.cards[1])) {
            hands = hand.cards.map(card => ({ cards: [card, shoe[cursor++]], stake: hand.stake }));
            if (hand.cards[0] % 13 === 0) active = hands.length;
        } else if (action === 'double' && twoCards) {
            hand.stake *= 2;
            hand.cards.push(shoe[cursor++]);
            active++;
        } else if (action === 'hit') {
            hand.cards.push(shoe[cursor++]);
        } else if (action === 'stand') {
            active++;
        } else {
            throw new Error('Invalid blackjack action.');
        }
        while (active < hands.length && handScore(hands[active].cards) >= 21) active++;
    }

    if (insuranceOffer || (!dealerNatural && !openingNatural && active < hands.length)) {
        throw new Error('Incomplete blackjack action history.');
    }
    if (!openingNatural && hands.some(hand => handScore(hand.cards) <= 21)) {
        while (handScore(dealer) < 17) dealer.push(shoe[cursor++]);
    }
    const insurancePayout = insured && dealerNatural ? openingUnits * 1.5 : 0;
    let payout = insurancePayout;
    for (const hand of hands) {
        hand.outcome = handOutcome(handScore(hand.cards), handScore(dealer), openingNatural, dealerNatural);
        hand.payout = hand.stake * { blackjack: 2.5, win: 2, push: 1, lose: 0, bust: 0 }[hand.outcome];
        payout += hand.payout;
    }
    return { dealer, hands, insurancePayout, payout, dealt: shoe.slice(0, cursor) };
}

function handOutcome(player, dealer, natural, dealerNatural) {
    if (player > 21) return 'bust';
    if (dealerNatural) return natural ? 'push' : 'lose';
    if (natural) return 'blackjack';
    if (dealer > 21 || player > dealer) return 'win';
    return player === dealer ? 'push' : 'lose';
}
