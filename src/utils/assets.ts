// Vite supplies the deployment base for local and GitHub Pages builds.
export const getAssetPath = (path: string): string =>
  `${import.meta.env.BASE_URL}assets/${path}`;

export const getGoodCard = (goodId: string): string =>
  getAssetPath(`goods/cards/${goodId === 'scrap' ? 'spare-parts' : goodId}.webp`);
