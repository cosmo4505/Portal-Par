// The only file that should know which portal we are on. Phase 1 uses stubs;
// for Poki, replace each body with the PokiSDK call named beside it.
export const platform = {
  /** PokiSDK.gameLoadingFinished() */
  ready() {},
  /** PokiSDK.gameplayStart() */
  gameplayStart() {},
  /** PokiSDK.gameplayStop() */
  gameplayStop() {},
  /** PokiSDK.commercialBreak(): shown between levels. */
  async commercialBreak() {},
  /** PokiSDK.rewardedBreak(): resolves true only when the reward was earned. */
  async rewardedBreak() {
    console.info('[ad stub] rewarded break: granting +1 shot');
    return true;
  },
};
