// The only file that knows which portal we are on. tools/build-poki.sh marks the
// page with class="poki" and adds their SDK; everywhere else these are stand-ins.
const onPoki = document.documentElement.classList.contains('poki');
const sdk = onPoki ? globalThis.PokiSDK : null;

// Ads are only asked for once the SDK has answered. If a blocker stops part of it,
// it never answers, and waiting for an ad would freeze the game.
let ready = false;
const settled = () => { ready = true; };
sdk?.init().then(settled, settled);

const tell = (name, ...args) => {
  try { sdk?.[name]?.(...args); } catch (err) { console.warn(err); }
};
tell('movePill', 0, 4); // Poki's phone button: css/style.css keeps this corner clear

export const platform = {
  loaded() { tell('gameLoadingFinished'); },
  gameplayStart() { tell('gameplayStart'); },
  gameplayStop() { tell('gameplayStop'); },
  /** Anonymous checkpoints, such as ('level', '1-3', 'start'), for finding where players quit. */
  track(category, what, action) { tell('measure', category, what, action); },
  /** A chance for an ad between rounds. The portal decides whether to show one. */
  async commercialBreak() { if (ready) await sdk.commercialBreak(); },
  canReward: () => !onPoki || ready,
  /** Resolves true only when the player watched the ad to the end. */
  async rewardedBreak() {
    if (!onPoki) return true;
    return ready && Boolean(await sdk.rewardedBreak());
  },
};
