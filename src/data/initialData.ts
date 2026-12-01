import { ContentItem, DiscordChannel, ChatMessage, UserProfile, MusicAlbum, MusicSong } from '../types';
import { DEFAULT_ADMIN_AVATAR, DEFAULT_GUEST_AVATAR, DEFAULT_FIGURE_AVATARS } from '../utils/avatars';

export const ADMIN_EMAIL = 'grupobassi@gmail.com';
export const ADMIN_EMAILS = ['grupobassi@gmail.com', 'grupobassify@gmail.com'];
export const DEFAULT_ADMIN_PASSWORD = '@bassify.group.com&2011&';
export const DEFAULT_ADMIN_PASSWORDS = ['@bassify.group.com&2011&', 'BassifyAdmin2026!'];
export const DEFAULT_ADMIN_RECOVERY_PIN = '9824';

export const DEFAULT_INITIAL_GUEST_USER: UserProfile = {
  email: 'invitado@bassify.local',
  name: 'Invitado',
  avatar: DEFAULT_FIGURE_AVATARS[6].url,
  role: 'user',
  status: 'online',
  bio: 'Visitante de la comunidad Bassify Hub. Inicia sesión para guardar favoritos y comentar.',
  joinedDate: 'Octubre 2026',
  bookmarks: [],
  isGuest: true,
};

export const DEFAULT_ADMIN_USER: UserProfile = {
  email: ADMIN_EMAIL,
  name: 'Bassify Admin',
  avatar: DEFAULT_ADMIN_AVATAR,
  role: 'admin',
  status: 'online',
  bio: 'Administrador oficial de Bassify Hub. Publicador y curador de juegos, aplicaciones, noticias y eventos.',
  joinedDate: 'Octubre 2026',
  bookmarks: [],
  isGuest: false,
};

export const CHANNELS: DiscordChannel[] = [
  {
    id: 'anuncios',
    name: 'anuncios-oficiales',
    description: 'Novedades oficiales del ecosistema Bassify Hub y lanzamientos',
    type: 'text',
  },
  {
    id: 'general',
    name: 'charla-general',
    description: 'Comunidad de videojugadores, charlas y debates de Bassify Hub',
    type: 'text',
  },
  {
    id: 'feedback-juegos',
    name: 'resenas-y-feedback',
    description: 'Comparte tus reviews y feedback de juegos y apps subidas por el admin',
    type: 'text',
  },
  {
    id: 'soporte',
    name: 'soporte-tecnico',
    description: 'Dudas sobre descargas, rendimiento e instalación en Bassify Hub',
    type: 'text',
  },
  {
    id: 'voz-chill',
    name: 'Lounge Bassify',
    description: 'Canal de voz activo para charlar',
    type: 'voice',
  },
  {
    id: 'voz-partidas',
    name: 'Squad Partidas 1',
    description: 'Canal de voz para juego cooperativo',
    type: 'voice',
  },
];

// La plataforma inicia completamente en blanco, sin contenidos de prueba ni simulados.
export const INITIAL_CONTENT: ContentItem[] = [];

export const INITIAL_CHAT_MESSAGES: ChatMessage[] = [];

export const INITIAL_ALBUMS: MusicAlbum[] = [];

export const INITIAL_SONGS: MusicSong[] = [];
