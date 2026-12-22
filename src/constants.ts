import type { GameType } from './shared/types.ts';

export const PLAY_BRAND = 'Play';

export const PLAY_LOGO_URL =
  'https://yvwgbcmavsjfhnpaztwv.supabase.co/storage/v1/object/public/Storage/PLAY%20LOGO%20(1).png';

/** Default built-in key art for each game (admin can override any slot via Cloudinary in /admin) */
export const DEFAULT_GAME_COVERS: Record<GameType, string> = {
  soccer: '/src/assets/images/cover_soccer_stars_1797929940159.jpg',
  xo: '/src/assets/images/cover_xo_duel_1797929943118.jpg',
  connect4: '/src/assets/images/cover_connect4_1797929941423.jpg',
  penalty: '/src/assets/images/cover_penalty_1797929942260.jpg',
  battleship: '/src/assets/images/cover_battleship_1797929943302.jpg',
  castle: '/src/assets/images/cover_castle_1797929944036.jpg',
  // Tug, Race & BeAK titles use crafted custom SVG/CSS key art by default (or any Cloudinary URL set by Admin)
  tug: '',
  race: '',
  quizrace: '',
  millionaire: '',
  survival: '',
  double: '',
  mystery: '',
};
