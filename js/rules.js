// Interactive Rules & Quick Visual Guide content for both 29 and Spectrum modes

export function renderRulesHTML(activeTab = '29') {
  const rank29 = [
    { r: 'J', p: '3 pts', hi: true },
    { r: '9', p: '2 pts', hi: true },
    { r: 'A', p: '1 pt', hi: true },
    { r: '10', p: '1 pt', hi: true },
    { r: 'K', p: '0', hi: false },
    { r: 'Q', p: '0', hi: false },
    { r: '8', p: '0', hi: false },
    { r: '7', p: '0', hi: false },
  ];

  const rankSpec = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'];

  const panel29 = `
    <div class="rules-section">
      <h4>29 Card Game (32 Cards • 2v2 Teams)</h4>
      <p class="rules-lead">Partners sit opposite each other (Seats 1 &amp; 3 vs 2 &amp; 4). Play goes <strong>counter-clockwise</strong>.</p>
      <div class="rank-strip">
        ${rank29.map((x) => `
          <div class="rank-chip ${x.hi ? 'has-pts' : ''}">
            <strong>${x.r}</strong>
            <span>${x.p}</span>
          </div>`).join('')}
      </div>
      <p class="rules-caption">Total card points: <strong>28</strong> + optional <strong>+1</strong> last trick bonus = <strong>29</strong>.</p>
      <ul class="rules-list">
        <li><strong>Deal &amp; Bid:</strong> 4 cards dealt first. Bid <strong>16–29</strong> (or Pass). Winning bidder secretly chooses the <strong>hidden trump suit</strong>, then the remaining 4 cards are dealt.</li>
        <li><strong>Double / Redouble:</strong> Defenders can call <strong>Double (2×)</strong> after seeing all 8 cards. Bidding team can retaliate with <strong>Redouble (4×)</strong>.</li>
        <li><strong>Hidden Trump:</strong> When you cannot follow the led suit, click <strong>Ask for Trump</strong> to reveal it — you must then play a trump card if you have one!</li>
        <li><strong>Pair (Marriage):</strong> Holding <strong>K + Q of trump</strong> after trump is revealed and your team has won ≥1 trick adjusts the bid by <strong>±4 points</strong> (min 16).</li>
        <li><strong>Winning the Match:</strong> Make your target to earn <strong>+1/+2/+4</strong> game points (or lose that amount if set). First team to <strong>+6</strong> wins (or opponent hits <strong>-6</strong>)!</li>
      </ul>
    </div>`;

  const panelSpectrum = `
    <div class="rules-section">
      <h4>Spectrum — Callbreak / Spades (52 Cards)</h4>
      <p class="rules-lead">Full 52-card deck, 13 cards each. <strong>Spades ♠ is always trump!</strong> Play goes counter-clockwise.</p>
      <div class="rank-strip compact">
        ${rankSpec.map((r) => `<div class="rank-chip"><strong>${r}</strong></div>`).join('')}
      </div>
      <ul class="rules-list">
        <li><strong>Callbreak (Solo • 5 Rounds):</strong> Every player calls <strong>1–13</strong> tricks they expect to win. Must follow suit and <strong>play a higher card</strong> if you can (classic rule — toggleable in room settings!). Making your call scores <code>call + 0.1 × overtricks</code>; missing scores <code>-call</code>.</li>
        <li><strong>Spades (2v2 Teams • to 250/500):</strong> Partnerships sit opposite. Bid combined tricks or <strong>Nil (0)</strong> for ±100! Spades can't be led until broken. Every 10 overtrick bags = <strong>-100</strong> penalty.</li>
        <li><strong>Comfortable Play:</strong> Legal cards light up automatically while illegal cards dim so you can focus on voice chat and strategy.</li>
      </ul>
    </div>`;

  return `
    <div class="rules-tabs">
      <button class="rules-tab ${activeTab === '29' ? 'active' : ''}" data-rules-tab="29">29 Mode</button>
      <button class="rules-tab ${activeTab === 'spectrum' ? 'active' : ''}" data-rules-tab="spectrum">Spectrum Mode</button>
    </div>
    <div class="rules-body">
      ${activeTab === '29' ? panel29 : panelSpectrum}
    </div>
  `;
}
