// Speech indexes and encoded reels are versioned as one unit.
export const SPEECH_ASSET_REVISION = 'commodities-2';
export const speechAsset = (url: string) => `${url}?speech=${SPEECH_ASSET_REVISION}`;
