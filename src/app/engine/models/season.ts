import { SeasonId } from '../../core/models';

export interface Palette {
  grass: string;
  /** Hierba del pasto cercado */
  meadow: string;
  blots: [string, string, string];
  rock: string;
  track: [string, string, string];
  paved: string;
  motes: string[];
  /** Matorral: mata y flor */
  gorse: [string, string];
  heath: [string, string];
  fern: string;
  /** Copa oscura y clara de eucalipto, pino y carballo */
  woods: [[string, string], [string, string], [string, string]];
}

export const PALETTES: Record<SeasonId, Palette> = {
  primavera: {
    grass: '#a3b765', meadow: '#a9cb68', blots: ['#aabd69', '#9bb05f', '#b0bb6d'], rock: '#b9b3a6', track: ['#8d9c50', '#d3ab78', '#e7c899'], paved: '#9d9a98',
    motes: ['#fff6d8', '#f7d44c', '#f3b9cf'], gorse: ['#7d9a48', '#f8cf2c'], heath: ['#8f9a5b', '#cf9ac0'], fern: '#8cbb58',
    woods: [['#7fa58d', '#a5c4a4'], ['#55824f', '#6f9a5a'], ['#7cab4b', '#a3c862']],
  },
  verano: {
    grass: '#c2b262', meadow: '#c3c468', blots: ['#c9b869', '#baaa5c', '#cebd70'], rock: '#c4b9a6', track: ['#a89a50', '#dcb37e', '#eed2a2'], paved: '#a5a09a',
    motes: ['#fff1c4', '#e8c04a', '#d98fb5'], gorse: ['#87964a', '#d9b53c'], heath: ['#93865a', '#b765a0'], fern: '#9aaf52',
    woods: [['#7f9f88', '#a9bf9c'], ['#4f7a4c', '#6b9156'], ['#6e9546', '#93b358']],
  },
  otono: {
    grass: '#b8935a', meadow: '#b3aa5e', blots: ['#be9960', '#af8b54', '#c29f67'], rock: '#aea69b', track: ['#8d7442', '#b98c60', '#cfa679'], paved: '#8f8b8a',
    motes: ['#e9cf9a', '#d98a42', '#b9607a'], gorse: ['#7c8546', '#c9a23c'], heath: ['#8a7454', '#a05f84'], fern: '#c06a30',
    woods: [['#7a9784', '#9db497'], ['#4c7149', '#668a55'], ['#cf8234', '#e6a94a']],
  },
  invierno: {
    grass: '#a9a98e', meadow: '#a8b286', blots: ['#b2b299', '#a1a186', '#bcbcaa'], rock: '#b4b6b8', track: ['#85836a', '#a98c70', '#c0a68a'], paved: '#8b8c90',
    motes: ['#ffffff', '#e4e9ea', '#d9dcd0'], gorse: ['#768657', '#dcc04a'], heath: ['#86796a', '#9c8290'], fern: '#a3714a',
    woods: [['#7d978c', '#a6b8ac'], ['#4b6b53', '#6d8a6c'], ['#a08a6e', '#b9a587']],
  },
};
