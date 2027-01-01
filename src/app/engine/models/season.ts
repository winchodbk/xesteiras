import { SeasonId } from '../../core/models';
import { Land } from '../terrain';

export interface Palette {
  grass: string;
  /** Color del suelo según lo que lo cubre, en tres tonos */
  lands: Record<Land, [string, string, string]>;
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
    grass: '#a3b765', lands: { monte: ['#7d8f52', '#74864c', '#8a9659'], toxo: ['#93a558', '#889b50', '#a0ad60'], helecho: ['#a89a5c', '#b08e58', '#9aa45c'], roza: ['#bdb088', '#b1a47c', '#c8bc98'], prado: ['#9fd066', '#93c65c', '#aad872'], pasto: ['#a9cb68', '#9fc15f', '#b3d172'] },
    blots: ['#aabd69', '#9bb05f', '#b0bb6d'], rock: '#b9b3a6', track: ['#8d9c50', '#d3ab78', '#e7c899'], paved: '#9d9a98',
    motes: ['#fff6d8', '#f7d44c', '#f3b9cf'], gorse: ['#7d9a48', '#f8cf2c'], heath: ['#8f9a5b', '#cf9ac0'], fern: '#8cbb58',
    woods: [['#7fa58d', '#a5c4a4'], ['#55824f', '#6f9a5a'], ['#7cab4b', '#a3c862']],
  },
  verano: {
    grass: '#c2b262', lands: { monte: ['#8c8d53', '#82844c', '#98965b'], toxo: ['#a3a15a', '#979751', '#b0aa63'], helecho: ['#b8a05c', '#bd935a', '#aaa45c'], roza: ['#cdbb8e', '#c0ae82', '#d6c69e'], prado: ['#b4cf6a', '#a8c460', '#bdd676'], pasto: ['#c3c468', '#b9ba60', '#cdca74'] },
    blots: ['#c9b869', '#baaa5c', '#cebd70'], rock: '#c4b9a6', track: ['#a89a50', '#dcb37e', '#eed2a2'], paved: '#a5a09a',
    motes: ['#fff1c4', '#e8c04a', '#d98fb5'], gorse: ['#87964a', '#d9b53c'], heath: ['#93865a', '#b765a0'], fern: '#9aaf52',
    woods: [['#7f9f88', '#a9bf9c'], ['#4f7a4c', '#6b9156'], ['#6e9546', '#93b358']],
  },
  otono: {
    grass: '#b8935a', lands: { monte: ['#85784a', '#7b7045', '#918152'], toxo: ['#97894f', '#8c8049', '#a39257'], helecho: ['#b0683c', '#a66038', '#ba7646'], roza: ['#b8a283', '#ac9677', '#c3ae90'], prado: ['#a0bb5c', '#95b054', '#abc466'], pasto: ['#b3aa5e', '#a9a056', '#bcb269'] },
    blots: ['#be9960', '#af8b54', '#c29f67'], rock: '#aea69b', track: ['#8d7442', '#b98c60', '#cfa679'], paved: '#8f8b8a',
    motes: ['#e9cf9a', '#d98a42', '#b9607a'], gorse: ['#7c8546', '#c9a23c'], heath: ['#8a7454', '#a05f84'], fern: '#c06a30',
    woods: [['#7a9784', '#9db497'], ['#4c7149', '#668a55'], ['#cf8234', '#e6a94a']],
  },
  invierno: {
    grass: '#a9a98e', lands: { monte: ['#7f8868', '#767f61', '#8b9272'], toxo: ['#929a76', '#88906d', '#9da482'], helecho: ['#a07d64', '#98755d', '#aa896f'], roza: ['#b6b1a2', '#aaa596', '#c1bdb0'], prado: ['#a3bd80', '#98b276', '#aec68c'], pasto: ['#a8b286', '#9ea87d', '#b2bb91'] },
    blots: ['#b2b299', '#a1a186', '#bcbcaa'], rock: '#b4b6b8', track: ['#85836a', '#a98c70', '#c0a68a'], paved: '#8b8c90',
    motes: ['#ffffff', '#e4e9ea', '#d9dcd0'], gorse: ['#768657', '#dcc04a'], heath: ['#86796a', '#9c8290'], fern: '#a3714a',
    woods: [['#7d978c', '#a6b8ac'], ['#4b6b53', '#6d8a6c'], ['#a08a6e', '#b9a587']],
  },
};
