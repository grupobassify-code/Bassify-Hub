import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  ContentItem,
  SectionType,
  UserProfile,
  ChatMessage,
  DiscordChannel,
  ItemType,
  CommentItem,
  ReportItem,
  ReportReason,
  ModerationSettings,
  MusicAlbum,
  MusicSong,
} from '../types';
import {
  ADMIN_EMAIL,
  DEFAULT_ADMIN_USER,
  DEFAULT_GUEST_USER,
  DEFAULT_INITIAL_GUEST_USER,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_RECOVERY_PIN,
  INITIAL_CONTENT,
  CHANNELS,
  INITIAL_CHAT_MESSAGES,
  INITIAL_ALBUMS,
  INITIAL_SONGS,
} from '../data/initialData';
import { DEFAULT_ADMIN_AVATAR, DEFAULT_GUEST_AVATAR } from '../utils/avatars';
import { censorProfanity } from '../utils/moderation';
import { audio } from '../utils/audioSystem';
import { uploadViaChunks } from '../utils/mediaUpload';

interface ReportingTarget {
  type: 'content' | 'comment' | 'chat';
  id: string;
  title?: string;
  content: string;
  authorEmail?: string;
}

interface AppContextType {
  currentUser: UserProfile;
  isAdmin: boolean;
  isGuest: boolean;
  activeSection: SectionType;
  setActiveSection: (section: SectionType) => void;
  activeChannel: string;
  setActiveChannel: (channelId: string) => void;
  items: ContentItem[];
  filteredItems: ContentItem[];
  selectedItem: ContentItem | null;
  setSelectedItem: (item: ContentItem | null) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedGenre: string;
  setSelectedGenre: (genre: string) => void;
  sortBy: 'recent' | 'rating' | 'popular';
  setSortBy: (sort: 'recent' | 'rating' | 'popular') => void;

  // Modals & Navigation
  isUploadModalOpen: boolean;
  setIsUploadModalOpen: (open: boolean) => void;
  isTableModalOpen: boolean;
  setIsTableModalOpen: (open: boolean) => void;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  isProfileOpen: boolean;
  setIsProfileOpen: (open: boolean) => void;
  editingItem: ContentItem | null;
  setEditingItem: (item: ContentItem | null) => void;
  linkEditingItem: ContentItem | null;
  setLinkEditingItem: (item: ContentItem | null) => void;
  updateGameLink: (id: string, newLink: string) => Promise<void>;
  isChatSidebarOpen: boolean;
  setIsChatSidebarOpen: (open: boolean) => void;
  isMobileSidebarOpen: boolean;
  setIsMobileSidebarOpen: (open: boolean) => void;

  // Profile & Bookmarks
  toggleBookmark: (itemId: string) => void;
  isBookmarked: (itemId: string) => boolean;
  updateUserProfile: (settings: { name?: string; avatar?: string; bio?: string }) => void;
  clearAllContent: () => void;

  // Authentication & Security
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (email: string, name: string, password: string, avatar?: string) => Promise<{ success: boolean; error?: string }>;
  changeAdminPassword: (currentPassword: string, newPassword: string, recoveryPin?: string) => Promise<{ success: boolean; error?: string }>;
  resetAdminPassword: (recoveryPin: string, newPassword: string, email?: string) => Promise<{ success: boolean; error?: string }>;
  loginAs: (email: string, name?: string) => void;
  logout: () => void;
  addItem: (item: Omit<ContentItem, 'id' | 'createdAt' | 'comments' | 'likes' | 'likedBy'>) => Promise<{ success: boolean; error?: string }>;
  updateItem: (id: string, updated: Partial<ContentItem>) => Promise<{ success: boolean; error?: string }>;
  deleteItem: (id: string) => void;
  toggleLikeItem: (id: string) => void;
  toggleFeatured: (id: string) => void;
  addComment: (itemId: string, content: string, rating?: number) => void;
  deleteComment: (itemId: string, commentId: string) => void;
  likeComment: (itemId: string, commentId: string) => void;

  // Discord Chat
  channels: DiscordChannel[];
  chatMessages: ChatMessage[];
  sendMessage: (channelId: string, content: string) => void;

  // Reports & Moderation
  reportingTarget: ReportingTarget | null;
  setReportingTarget: (target: ReportingTarget | null) => void;
  reports: ReportItem[];
  submitReport: (report: Omit<ReportItem, 'id' | 'createdAt' | 'status'>) => void;
  resolveReport: (id: string, status: 'dismissed' | 'action_taken', notes?: string) => void;
  moderationSettings: ModerationSettings;
  updateModerationSettings: (newSettings: Partial<ModerationSettings>) => void;

  // Database Backup / Restore
  exportDatabase: () => void;
  importDatabase: (jsonData: any) => Promise<boolean>;

  // Music & Albums (Spotify Style)
  albums: MusicAlbum[];
  songs: MusicSong[];
  activeAlbumDetail: MusicAlbum | null;
  setActiveAlbumDetail: (album: MusicAlbum | null) => void;
  isCreateAlbumModalOpen: boolean;
  setIsCreateAlbumModalOpen: (open: boolean) => void;
  isCreateSongModalOpen: boolean;
  setIsCreateSongModalOpen: (open: boolean) => void;
  selectedAlbumForNewSong: string | null;
  setSelectedAlbumForNewSong: (albumId: string | null) => void;
  addAlbum: (albumData: Omit<MusicAlbum, 'id' | 'createdAt' | 'songsCount' | 'totalDuration'>) => Promise<{ success: boolean; error?: string }>;
  updateAlbum: (id: string, updated: Partial<MusicAlbum>) => Promise<void>;
  deleteAlbum: (id: string) => Promise<void>;
  addSong: (songData: Omit<MusicSong, 'id' | 'createdAt' | 'likes' | 'likedBy'>) => Promise<{ success: boolean; error?: string }>;
  updateSong: (id: string, updated: Partial<MusicSong>) => Promise<void>;
  deleteSong: (id: string) => Promise<void>;
  toggleLikeSong: (id: string) => void;
  setSongAsBackground: (song: MusicSong) => void;

  // Toast notifications
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// Storage keys for local caching
const STORAGE_KEY_CONTENT = 'bassify_hub_content_v6_db';
const STORAGE_KEY_USER = 'bassify_hub_user_v6';
const STORAGE_KEY_CHAT = 'bassify_hub_chat_v6';
const STORAGE_KEY_REPORTS = 'bassify_hub_reports_v6';
const STORAGE_KEY_MODERATION = 'bassify_hub_moderation_v6';
const STORAGE_KEY_AUTH_LOCAL = 'bassify_hub_auth_v6';
const STORAGE_KEY_ADMIN_VERIFIED = 'bassify_admin_verified_v6';
const STORAGE_KEY_ALBUMS = 'bassify_hub_albums_v6';
const STORAGE_KEY_SONGS = 'bassify_hub_songs_v6';

const safeStorageGet = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const stripHeavyDataUrls = (value: any): any => {
  if (typeof value === 'string') {
    if (value.startsWith('data:') && value.length > 60000) {
      return '';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(stripHeavyDataUrls);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const key of Object.keys(value)) {
      out[key] = stripHeavyDataUrls(value[key]);
    }
    return out;
  }
  return value;
};

const safeStorageSet = (key: string, value: any) => {
  try {
    const sanitized = stripHeavyDataUrls(value);
    const serialized = JSON.stringify(sanitized);
    if (serialized.length > 2.5 * 1024 * 1024) {
      return;
    }
    localStorage.setItem(key, serialized);
  } catch (err) {
    // Prevent QuotaExceededError from ever crashing React into a white screen
    console.warn(`LocalStorage quota reached for ${key}:`, err);
  }
};

const ensureServerMediaUrl = async (url: string | undefined, fileHint: string): Promise<string> => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed.startsWith('data:') || trimmed.length <= 45000) {
    return trimmed;
  }
  try {
    const mimeMatch = trimmed.match(/^data:([^;]+);/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const resp = await fetch(trimmed);
    const blob = await resp.blob();
    const ext = mimeType.includes('png')
      ? 'png'
      : mimeType.includes('webp')
      ? 'webp'
      : mimeType.includes('mpeg') || mimeType.includes('mp3')
      ? 'mp3'
      : mimeType.includes('wav')
      ? 'wav'
      : 'jpg';
    const uploadedUrl = await uploadViaChunks(blob, `${fileHint}.${ext}`, mimeType);
    return uploadedUrl || trimmed;
  } catch {
    return trimmed;
  }
};

const fetchWithRetry = async (
  url: string,
  options: RequestInit,
  retries = 2
): Promise<Response> => {
  let lastErr: any;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, options);
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)) {
        return res;
      }
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    if (attempt < retries) {
      await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw lastErr;
};

const normalizeClientItem = (item: any): ContentItem => ({
  ...item,
  comments: Array.isArray(item?.comments) ? item.comments : [],
  likedBy: Array.isArray(item?.likedBy) ? item.likedBy : [],
  screenshots: Array.isArray(item?.screenshots) ? item.screenshots : [],
  likes: typeof item?.likes === 'number' ? item.likes : 0,
  rating: typeof item?.rating === 'number' ? item.rating : 5.0,
  reviewCount: typeof item?.reviewCount === 'number' ? item.reviewCount : (Array.isArray(item?.comments) ? item.comments.length : 0),
});

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Current user state (defaults to safe Guest mode, never admin by default)
  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_USER);
      if (saved) {
        const parsed = JSON.parse(saved);
        // CRITICAL SECURITY: If the saved profile is an admin account,
        // it MUST have been validated via password in this browser session.
        const isTargetAdmin =
          parsed.email?.toLowerCase() === 'grupobassi@gmail.com' ||
          parsed.email?.toLowerCase() === 'grupobassify@gmail.com' ||
          parsed.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

        if (isTargetAdmin) {
          const isVerified = sessionStorage.getItem(STORAGE_KEY_ADMIN_VERIFIED) === 'true';
          if (!isVerified) {
            // Not verified with password in active session -> fall back to Guest!
            return DEFAULT_INITIAL_GUEST_USER;
          }
        }
        if (!parsed.avatar || parsed.avatar.includes('unsplash') || parsed.avatar.includes('photo-')) {
          parsed.avatar = isTargetAdmin
            ? DEFAULT_ADMIN_AVATAR
            : DEFAULT_GUEST_AVATAR;
        }
        return parsed;
      }
    } catch {
      // fallback
    }
    // All visitors start as Guest
    return DEFAULT_INITIAL_GUEST_USER;
  });

  const isAdmin =
    (currentUser.email.toLowerCase() === 'grupobassi@gmail.com' ||
     currentUser.email.toLowerCase() === 'grupobassify@gmail.com' ||
     currentUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) &&
    !currentUser.isGuest;
  const isGuest = !!currentUser.isGuest || currentUser.email === 'invitado@bassify.local';

  const [activeSection, setActiveSection] = useState<SectionType>('games');
  const [activeChannel, setActiveChannel] = useState<string>('anuncios');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'rating' | 'popular'>('recent');

  // Items state: starts clean or hydrates from server DB
  const [items, setItems] = useState<ContentItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CONTENT);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return INITIAL_CONTENT;
  });

  // Chat messages
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CHAT);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return INITIAL_CHAT_MESSAGES;
  });

  // Reports (denuncias)
  const [reports, setReports] = useState<ReportItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_REPORTS);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return [];
  });

  // Moderation settings (auto #### censor, block mode, custom bad words)
  const [moderationSettings, setModerationSettings] = useState<ModerationSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_MODERATION);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return {
      autoCensorProfanity: true,
      blockOffensiveSubmission: false,
      customBadWords: [],
    };
  });

  const [selectedItem, setSelectedItem] = useState<ContentItem | null>(null);
  const [editingItem, setEditingItem] = useState<ContentItem | null>(null);
  const [linkEditingItem, setLinkEditingItem] = useState<ContentItem | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [isTableModalOpen, setIsTableModalOpen] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isProfileOpen, setIsProfileOpen] = useState<boolean>(false);
  const [isChatSidebarOpen, setIsChatSidebarOpen] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [reportingTarget, setReportingTarget] = useState<ReportingTarget | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Albums & Songs (Spotify Style)
  const [albums, setAlbums] = useState<MusicAlbum[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ALBUMS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return INITIAL_ALBUMS;
  });

  const [songs, setSongs] = useState<MusicSong[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SONGS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return INITIAL_SONGS;
  });

  const [activeAlbumDetail, setActiveAlbumDetail] = useState<MusicAlbum | null>(null);
  const [isCreateAlbumModalOpen, setIsCreateAlbumModalOpen] = useState<boolean>(false);
  const [isCreateSongModalOpen, setIsCreateSongModalOpen] = useState<boolean>(false);
  const [selectedAlbumForNewSong, setSelectedAlbumForNewSong] = useState<string | null>(null);

  // Sync state to LocalStorage safely (never crashes on quota overflow)
  useEffect(() => {
    safeStorageSet(STORAGE_KEY_CONTENT, items);
  }, [items]);

  useEffect(() => {
    safeStorageSet(STORAGE_KEY_USER, currentUser);
  }, [currentUser]);

  useEffect(() => {
    safeStorageSet(STORAGE_KEY_CHAT, chatMessages);
  }, [chatMessages]);

  useEffect(() => {
    safeStorageSet(STORAGE_KEY_REPORTS, reports);
  }, [reports]);

  useEffect(() => {
    safeStorageSet(STORAGE_KEY_MODERATION, moderationSettings);
  }, [moderationSettings]);

  useEffect(() => {
    safeStorageSet(STORAGE_KEY_ALBUMS, albums);
  }, [albums]);

  useEffect(() => {
    safeStorageSet(STORAGE_KEY_SONGS, songs);
  }, [songs]);

  const selectedItemIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedItemIdRef.current = selectedItem?.id || null;
  }, [selectedItem]);

  const activeAlbumIdRef = useRef<string | null>(null);
  useEffect(() => {
    activeAlbumIdRef.current = activeAlbumDetail?.id || null;
  }, [activeAlbumDetail]);

  const syncFromServer = useCallback(async () => {
    try {
      const res = await fetch('/api/db', { cache: 'no-store' });
      if (!res.ok) return;
      const dbData = await res.json();

      if (Array.isArray(dbData.items)) {
        const normalized = dbData.items.map(normalizeClientItem);
        setItems(normalized);
        if (selectedItemIdRef.current) {
          const updatedSelected = normalized.find((i: ContentItem) => i.id === selectedItemIdRef.current);
          setSelectedItem(updatedSelected || null);
        }
      }
      if (Array.isArray(dbData.reports)) {
        setReports(dbData.reports);
      }
      if (Array.isArray(dbData.chatMessages) && dbData.chatMessages.length > 0) {
        setChatMessages(dbData.chatMessages);
      }
      if (Array.isArray(dbData.albums) && dbData.albums.length > 0) {
        setAlbums(dbData.albums);
        if (activeAlbumIdRef.current) {
          const updatedAlbum = dbData.albums.find((a: MusicAlbum) => a.id === activeAlbumIdRef.current);
          setActiveAlbumDetail(updatedAlbum || null);
        }
      }
      if (Array.isArray(dbData.songs) && dbData.songs.length > 0) {
        setSongs(dbData.songs);
      }
      if (dbData.moderationSettings) {
        setModerationSettings(dbData.moderationSettings);
      }
    } catch {
      // Running in pure client preview or offline
    }
  }, []);

  // HYDRATE FROM SERVER DATABASE ON LOAD + LIVE SSE SYNC FOR ALL USERS
  useEffect(() => {
    syncFromServer();

    let eventSource: EventSource | null = null;
    let hasDisconnected = false;

    try {
      eventSource = new EventSource('/api/events');

      eventSource.addEventListener('connected', () => {
        if (hasDisconnected) {
          hasDisconnected = false;
          syncFromServer();
        }
      });

      eventSource.addEventListener('db_update', (event: MessageEvent) => {
        try {
          const msg = JSON.parse(event.data);
          const { type, payload } = msg || {};

          if (type === 'item:created' && payload?.id) {
            const incoming = normalizeClientItem(payload);
            setItems(prev => {
              if (prev.some(i => i.id === incoming.id)) {
                return prev.map(i => (i.id === incoming.id ? incoming : i));
              }
              return [incoming, ...prev];
            });
          } else if (type === 'item:updated' && payload?.id) {
            const incoming = normalizeClientItem(payload);
            setItems(prev => prev.map(i => (i.id === incoming.id ? incoming : i)));
            if (selectedItemIdRef.current === incoming.id) {
              setSelectedItem(incoming);
            }
          } else if (type === 'item:deleted' && payload?.id) {
            setItems(prev => prev.filter(i => i.id !== payload.id));
            if (selectedItemIdRef.current === payload.id) {
              setSelectedItem(null);
            }
          } else if (type === 'album:created' && payload?.id) {
            setAlbums(prev => {
              if (prev.some(a => a.id === payload.id)) {
                return prev.map(a => (a.id === payload.id ? payload : a));
              }
              return [payload, ...prev];
            });
          } else if (type === 'album:updated' && payload?.id) {
            setAlbums(prev => prev.map(a => (a.id === payload.id ? payload : a)));
            if (activeAlbumIdRef.current === payload.id) {
              setActiveAlbumDetail(payload);
            }
          } else if (type === 'album:deleted' && payload?.id) {
            setAlbums(prev => prev.filter(a => a.id !== payload.id));
            setSongs(prev => prev.filter(s => s.albumId !== payload.id));
            if (activeAlbumIdRef.current === payload.id) {
              setActiveAlbumDetail(null);
            }
          } else if (type === 'song:created' && payload?.id) {
            setSongs(prev => {
              if (prev.some(s => s.id === payload.id)) return prev;
              if (payload.albumId) {
                setAlbums(albPrev =>
                  albPrev.map(a =>
                    a.id === payload.albumId
                      ? {
                          ...a,
                          songsCount: (a.songsCount || 0) + 1,
                          totalDuration: (a.totalDuration || 0) + (payload.duration || 180),
                        }
                      : a
                  )
                );
              }
              return [payload, ...prev];
            });
          } else if (type === 'song:updated' && payload?.id) {
            setSongs(prev => prev.map(s => (s.id === payload.id ? payload : s)));
          } else if (type === 'song:deleted' && payload?.id) {
            setSongs(prev => prev.filter(s => s.id !== payload.id));
            if (payload.albumId) {
              setAlbums(albPrev =>
                albPrev.map(a =>
                  a.id === payload.albumId
                    ? {
                        ...a,
                        songsCount: Math.max(0, (a.songsCount || 1) - 1),
                        totalDuration: Math.max(0, (a.totalDuration || 180) - (payload.duration || 180)),
                      }
                    : a
                )
              );
            }
          } else if (type === 'chat:created' && payload?.id) {
            setChatMessages(prev => (prev.some(m => m.id === payload.id) ? prev : [...prev, payload]));
          } else if (type === 'report:created' && payload?.id) {
            setReports(prev => (prev.some(r => r.id === payload.id) ? prev : [payload, ...prev]));
          } else if (type === 'report:updated' && payload?.id) {
            setReports(prev => prev.map(r => (r.id === payload.id ? payload : r)));
          } else if (type === 'moderation:updated' && payload) {
            setModerationSettings(payload);
          } else if (type === 'db:reset') {
            setItems([]);
            setSelectedItem(null);
          } else if (type === 'db:imported') {
            syncFromServer();
          }
        } catch {
          // ignore malformed SSE payload
        }
      });

      eventSource.onerror = () => {
        hasDisconnected = true;
      };
    } catch {
      // EventSource unsupported or offline
    }

    // Re-sync when user returns to tab/window
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncFromServer();
      }
    };
    window.addEventListener('focus', syncFromServer);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      eventSource?.close();
      window.removeEventListener('focus', syncFromServer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [syncFromServer]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => (prev === msg ? null : prev));
    }, 3500);
  };

  // Helper to read local auth store
  const getLocalAuth = () => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_AUTH_LOCAL);
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    return {
      adminPassword: DEFAULT_ADMIN_PASSWORD,
      adminRecoveryPin: DEFAULT_ADMIN_RECOVERY_PIN,
      users: [] as any[],
    };
  };

  const saveLocalAuth = (data: any) => {
    try {
      localStorage.setItem(STORAGE_KEY_AUTH_LOCAL, JSON.stringify(data));
    } catch {
      // ignore
    }
  };

  // Secure Login
  const login = async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    const isAdminAccount =
      cleanEmail === 'grupobassi@gmail.com' ||
      cleanEmail === 'grupobassify@gmail.com' ||
      cleanEmail === ADMIN_EMAIL.toLowerCase();

    // 1. Try server API first
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Credenciales inválidas.' };
      }

      const authenticatedUser: UserProfile = {
        ...data.user,
        avatar: data.user.avatar || (isAdminAccount ? DEFAULT_ADMIN_AVATAR : DEFAULT_GUEST_AVATAR),
        isGuest: false,
      };

      if (isAdminAccount) {
        sessionStorage.setItem(STORAGE_KEY_ADMIN_VERIFIED, 'true');
      }

      setCurrentUser(authenticatedUser);
      showToast(isAdminAccount ? '¡Bienvenido Administrador Bassify!' : `Sesión iniciada como ${authenticatedUser.name}.`);
      return { success: true };
    } catch {
      // 2. Client-side fallback if server is offline / standalone
      const localAuth = getLocalAuth();
      if (isAdminAccount) {
        const isPasswordValid =
          password === '@bassify.group.com&2011&' ||
          password === localAuth.adminPassword ||
          password === 'BassifyAdmin2026!';

        if (!isPasswordValid) {
          return {
            success: false,
            error: 'Contraseña de administrador incorrecta. La cuenta oficial está blindada.',
          };
        }

        sessionStorage.setItem(STORAGE_KEY_ADMIN_VERIFIED, 'true');
        setCurrentUser({
          email: cleanEmail,
          name: 'Bassify Admin',
          avatar: DEFAULT_ADMIN_AVATAR,
          role: 'admin',
          status: 'online',
          bio: 'Administrador oficial de Bassify Hub.',
          joinedDate: 'Octubre 2026',
          isGuest: false,
        });
        showToast('¡Bienvenido Administrador Bassify!');
        return { success: true };
      }

      const foundUser = localAuth.users.find((u: any) => u.email.toLowerCase() === cleanEmail);
      if (!foundUser) {
        return { success: false, error: 'No se encontró cuenta con este correo. Puedes registrarte ahora.' };
      }
      if (foundUser.password !== password) {
        return { success: false, error: 'Contraseña incorrecta.' };
      }

      const { password: _, ...safeUser } = foundUser;
      setCurrentUser({ ...safeUser, isGuest: false });
      showToast(`Sesión iniciada como ${safeUser.name}.`);
      return { success: true };
    }
  };

  // Secure Register
  const register = async (email: string, name: string, password: string, avatar?: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();

    const isRestrictedAdmin =
      cleanEmail === 'grupobassi@gmail.com' ||
      cleanEmail === 'grupobassify@gmail.com' ||
      cleanEmail === ADMIN_EMAIL.toLowerCase();

    if (isRestrictedAdmin) {
      return {
        success: false,
        error: 'Este correo está reservado para el Administrador oficial. Por favor inicia sesión.',
      };
    }

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, name, password, avatar }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Error al crear la cuenta.' };
      }

      const newUser: UserProfile = {
        ...data.user,
        isGuest: false,
      };
      setCurrentUser(newUser);
      showToast(`¡Cuenta creada con éxito! Bienvenido, ${newUser.name}.`);
      return { success: true };
    } catch {
      // Local fallback
      const localAuth = getLocalAuth();
      if (localAuth.users.some((u: any) => u.email.toLowerCase() === cleanEmail)) {
        return { success: false, error: 'Ya existe una cuenta con este correo.' };
      }

      const newUser = {
        email: cleanEmail,
        name: name.trim(),
        password: password.trim(),
        avatar: avatar || DEFAULT_GUEST_AVATAR,
        role: 'user' as const,
        status: 'online' as const,
        joinedDate: new Date().toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }),
        bio: 'Miembro de la comunidad Bassify Hub.',
        bookmarks: [],
        isGuest: false,
      };

      localAuth.users.push(newUser);
      saveLocalAuth(localAuth);

      const { password: _, ...safeUser } = newUser;
      setCurrentUser(safeUser);
      showToast(`¡Cuenta creada con éxito! Bienvenido, ${safeUser.name}.`);
      return { success: true };
    }
  };

  // Change Admin Password
  const changeAdminPassword = async (
    currentPassword: string,
    newPassword: string,
    recoveryPin?: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/change-admin-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, recoveryPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Error al cambiar la contraseña.' };
      }
      // Also update local
      const localAuth = getLocalAuth();
      localAuth.adminPassword = newPassword.trim();
      saveLocalAuth(localAuth);
      showToast('¡Contraseña de administrador actualizada con éxito!');
      return { success: true };
    } catch {
      const localAuth = getLocalAuth();
      const isCurrentValid = currentPassword && currentPassword === localAuth.adminPassword;
      const isPinValid = recoveryPin && recoveryPin === localAuth.adminRecoveryPin;

      if (!isCurrentValid && !isPinValid) {
        return { success: false, error: 'La contraseña actual o el PIN maestro son incorrectos.' };
      }

      localAuth.adminPassword = newPassword.trim();
      saveLocalAuth(localAuth);
      showToast('¡Contraseña de administrador actualizada con éxito!');
      return { success: true };
    }
  };

  // Reset Account / Admin Password using recovery PIN
  const resetAdminPassword = async (
    recoveryPin: string,
    newPassword: string,
    email?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const targetEmail = (email || ADMIN_EMAIL).trim().toLowerCase();
    try {
      const res = await fetch('/api/auth/reset-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recoveryPin, newPassword, email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Error al restablecer la contraseña.' };
      }
      if (targetEmail === ADMIN_EMAIL.toLowerCase()) {
        const localAuth = getLocalAuth();
        localAuth.adminPassword = newPassword.trim();
        saveLocalAuth(localAuth);
      } else {
        const localAuth = getLocalAuth();
        const uIdx = (localAuth.users || []).findIndex((u: any) => u.email.toLowerCase() === targetEmail);
        if (uIdx !== -1) {
          localAuth.users[uIdx].password = newPassword.trim();
          saveLocalAuth(localAuth);
        }
      }
      showToast('¡Contraseña restablecida con éxito!');
      return { success: true };
    } catch {
      const localAuth = getLocalAuth();
      if (targetEmail === ADMIN_EMAIL.toLowerCase()) {
        if (recoveryPin !== localAuth.adminRecoveryPin) {
          return { success: false, error: 'El PIN de seguridad de recuperación es incorrecto.' };
        }
        localAuth.adminPassword = newPassword.trim();
        saveLocalAuth(localAuth);
        showToast('¡Contraseña restablecida con éxito!');
        return { success: true };
      } else {
        const uIdx = (localAuth.users || []).findIndex((u: any) => u.email.toLowerCase() === targetEmail);
        if (uIdx !== -1) {
          localAuth.users[uIdx].password = newPassword.trim();
          saveLocalAuth(localAuth);
          showToast('¡Contraseña restablecida con éxito!');
          return { success: true };
        }
        return { success: false, error: 'No se encontró una cuenta con ese correo.' };
      }
    }
  };

  const loginAs = (email: string, name?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    // CRITICAL: Block unauthorized login as admin through loginAs!
    const isAdminAccount =
      cleanEmail === 'grupobassi@gmail.com' ||
      cleanEmail === 'grupobassify@gmail.com' ||
      cleanEmail === ADMIN_EMAIL.toLowerCase();

    if (isAdminAccount) {
      setIsAuthModalOpen(true);
      showToast('La cuenta oficial está protegida. Ingresa tu contraseña.');
      return;
    }

    const newUser: UserProfile = {
      email: cleanEmail,
      name: name?.trim() || cleanEmail.split('@')[0],
      avatar: DEFAULT_GUEST_AVATAR,
      role: 'user',
      status: 'online',
      bio: 'Miembro de la comunidad Bassify Hub',
      joinedDate: 'Octubre 2026',
      bookmarks: [],
      isGuest: false,
    };
    setCurrentUser(newUser);
    showToast(`Sesión iniciada como ${newUser.name}.`);
  };

  const logout = () => {
    sessionStorage.removeItem(STORAGE_KEY_ADMIN_VERIFIED);
    setCurrentUser(DEFAULT_INITIAL_GUEST_USER);
    showToast('Sesión cerrada. Ahora estás en modo Invitado.');
  };

  // Profile Update
  const updateUserProfile = (settings: { name?: string; avatar?: string; bio?: string }) => {
    setCurrentUser(prev => ({
      ...prev,
      name: settings.name?.trim() || prev.name,
      avatar: settings.avatar?.trim() || prev.avatar,
      bio: settings.bio !== undefined ? settings.bio.trim() : prev.bio,
    }));
    showToast('Perfil de usuario actualizado correctamente.');
  };

  // Bookmarks Management
  const isBookmarked = (itemId: string) => {
    return (currentUser.bookmarks || []).includes(itemId);
  };

  const toggleBookmark = (itemId: string) => {
    const currentBookmarks = currentUser.bookmarks || [];
    const hasBookmark = currentBookmarks.includes(itemId);
    const updatedBookmarks = hasBookmark
      ? currentBookmarks.filter(id => id !== itemId)
      : [...currentBookmarks, itemId];

    setCurrentUser(prev => ({
      ...prev,
      bookmarks: updatedBookmarks,
    }));

    showToast(hasBookmark ? 'Eliminado de tus guardados.' : 'Guardado en tu perfil.');
  };

  // Clear all content (admin action)
  const clearAllContent = async () => {
    if (!isAdmin) {
      showToast('Solo el administrador puede reiniciar los contenidos.');
      return;
    }
    setItems([]);
    setSelectedItem(null);

    try {
      await fetch('/api/db/reset', { method: 'POST' });
    } catch {
      // offline fallback
    }

    showToast('Todos los contenidos han sido eliminados de la base de datos.');
  };

  // Content Filtering logic
  const filteredItems = items
    .filter(item => {
      let matchesSection = false;
      if (activeSection === 'apps') matchesSection = item.type === 'app';
      else if (activeSection === 'games') matchesSection = item.type === 'game';
      else if (activeSection === 'news') matchesSection = item.type === 'news';
      else if (activeSection === 'events') matchesSection = item.type === 'event';
      else if (activeSection === 'featured') matchesSection = item.isFeatured === true;
      else if (activeSection === 'in_development') matchesSection = item.status === 'in_development';
      else if (activeSection === 'updates') matchesSection = item.status === 'update';

      if (!matchesSection) return false;

      // Genre filter
      if (selectedGenre !== 'all' && item.genre !== selectedGenre) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(query) ||
          item.developer.toLowerCase().includes(query) ||
          item.genre.toLowerCase().includes(query) ||
          item.shortDescription.toLowerCase().includes(query)
        );
      }

      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'popular') return b.likes - a.likes;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  // Admin Actions: ADD ITEM
  const addItem = async (
    itemData: Omit<ContentItem, 'id' | 'createdAt' | 'comments' | 'likes' | 'likedBy'>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin) {
      const err = 'Acceso denegado: Solo grupobassify@gmail.com puede subir contenidos.';
      showToast(err);
      return { success: false, error: err };
    }

    // Ensure any inline large base64 images are uploaded as /uploads/... files first
    const safeLogo = await ensureServerMediaUrl(itemData.logoUrl, 'logo');
    const safeBanner = await ensureServerMediaUrl(itemData.bannerUrl, 'banner');
    const safeScreenshots = await Promise.all(
      (itemData.screenshots || []).map((s, idx) => ensureServerMediaUrl(s, `shot_${idx + 1}`))
    );

    const newItem: ContentItem = normalizeClientItem({
      ...itemData,
      logoUrl: safeLogo || itemData.logoUrl,
      bannerUrl: safeBanner || itemData.bannerUrl,
      screenshots: safeScreenshots.filter(Boolean),
      id: `${itemData.type}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
      comments: [],
      likes: 0,
      likedBy: [],
    });

    let savedItem = newItem;

    // Save to server database with automatic retries on transient errors
    try {
      const res = await fetchWithRetry('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newItem),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData.error || `Error del servidor (${res.status}) al subir el contenido.`;
        showToast(errMsg);
        return { success: false, error: errMsg };
      }
      const serverItem = await res.json();
      savedItem = normalizeClientItem(serverItem);
    } catch (e: any) {
      console.error('Error al subir al servidor:', e);
      const errMsg = 'No se pudo conectar con el servidor para guardar el contenido. Inténtalo de nuevo.';
      showToast(errMsg);
      return { success: false, error: errMsg };
    }

    setItems(prev => {
      if (prev.some(i => i.id === savedItem.id)) {
        return prev.map(i => (i.id === savedItem.id ? savedItem : i));
      }
      return [savedItem, ...prev];
    });

    // Ensure the user immediately sees the newly uploaded item in the active view
    const targetSectionMap: Record<ItemType, SectionType> = {
      app: 'apps',
      game: 'games',
      news: 'news',
      event: 'events',
    };
    const matchesCurrentSection =
      (activeSection === 'featured' && !!savedItem.isFeatured) ||
      (activeSection === 'in_development' && savedItem.status === 'in_development') ||
      (activeSection === 'updates' && savedItem.status === 'update') ||
      activeSection === targetSectionMap[savedItem.type];

    if (!matchesCurrentSection) {
      setActiveSection(targetSectionMap[savedItem.type]);
    }
    setSelectedGenre('all');
    setSearchQuery('');

    showToast(`"${savedItem.title}" publicado y sincronizado para todos los usuarios.`);
    setIsUploadModalOpen(false);

    // Auto post an announcement message in Discord & persist to server
    const announceMsg: ChatMessage = {
      id: `m-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      channelId: 'anuncios',
      authorEmail: ADMIN_EMAIL,
      authorName: 'Bassify Admin',
      authorAvatar: currentUser.avatar,
      isAdmin: true,
      content: `🚀 Nuevo contenido en Bassify Hub: [${savedItem.title}] (${savedItem.genre}). ¡Ya disponible!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setChatMessages(prev => (prev.some(m => m.id === announceMsg.id) ? prev : [...prev, announceMsg]));
    fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(announceMsg),
    }).catch(() => {});

    return { success: true };
  };

  const updateItem = async (
    id: string,
    updated: Partial<ContentItem>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin) {
      const err = 'Acceso denegado: Solo el administrador puede editar contenido.';
      showToast(err);
      return { success: false, error: err };
    }

    const cleanUpdated: Partial<ContentItem> = { ...updated };
    if (cleanUpdated.logoUrl) {
      cleanUpdated.logoUrl = await ensureServerMediaUrl(cleanUpdated.logoUrl, 'logo');
    }
    if (cleanUpdated.bannerUrl) {
      cleanUpdated.bannerUrl = await ensureServerMediaUrl(cleanUpdated.bannerUrl, 'banner');
    }
    if (Array.isArray(cleanUpdated.screenshots)) {
      cleanUpdated.screenshots = await Promise.all(
        cleanUpdated.screenshots.map((s, idx) => ensureServerMediaUrl(s, `shot_${idx + 1}`))
      );
    }

    try {
      const res = await fetchWithRetry(`/api/items/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanUpdated),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData.error || `Error del servidor (${res.status}) al actualizar el contenido.`;
        showToast(errMsg);
        return { success: false, error: errMsg };
      }
      const serverItem = normalizeClientItem(await res.json());
      setItems(prev => prev.map(item => (item.id === id ? serverItem : item)));
      if (selectedItem && selectedItem.id === id) {
        setSelectedItem(serverItem);
      }
    } catch (e) {
      console.error('Error al actualizar en servidor:', e);
      const errMsg = 'No se pudo conectar con el servidor para guardar los cambios.';
      showToast(errMsg);
      return { success: false, error: errMsg };
    }

    showToast('Contenido guardado y actualizado para todos.');
    setEditingItem(null);
    return { success: true };
  };

  // Dedicated Quick Game Link Update (Admin)
  const updateGameLink = async (id: string, newLink: string) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador oficial puede cambiar links.');
      return;
    }
    const cleanLink = newLink.trim();
    await updateItem(id, { downloadUrl: cleanLink });
    showToast('¡Enlace del juego actualizado con éxito!');
    setLinkEditingItem(null);
  };

  const toggleFeatured = async (id: string) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo grupobassify@gmail.com puede gestionar destacados.');
      return;
    }

    let targetFeatured = false;
    setItems(prev =>
      prev.map(item => {
        if (item.id !== id) return item;
        const newFeatured = !item.isFeatured;
        targetFeatured = newFeatured;
        showToast(
          newFeatured
            ? `"${item.title}" marcado como Destacado por el Admin.`
            : `"${item.title}" retirado de Destacados.`
        );
        return { ...item, isFeatured: newFeatured };
      })
    );

    if (selectedItem && selectedItem.id === id) {
      setSelectedItem(prev => (prev ? { ...prev, isFeatured: !prev.isFeatured } : null));
    }

    try {
      await fetch(`/api/items/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isFeatured: targetFeatured }),
      });
    } catch {
      // offline
    }
  };

  const deleteItem = async (id: string) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador puede eliminar contenido.');
      return;
    }

    setItems(prev => prev.filter(item => item.id !== id));
    if (selectedItem && selectedItem.id === id) {
      setSelectedItem(null);
    }

    try {
      await fetch(`/api/items/${id}`, { method: 'DELETE' });
    } catch {
      // offline
    }

    showToast('Contenido eliminado de la base de datos.');
  };

  const toggleLikeItem = async (id: string) => {
    setItems(prev =>
      prev.map(item => {
        if (item.id !== id) return item;
        const likedBy = item.likedBy || [];
        const hasLiked = likedBy.includes(currentUser.email);
        const newLikedBy = hasLiked
          ? likedBy.filter(e => e !== currentUser.email)
          : [...likedBy, currentUser.email];
        return {
          ...item,
          likes: hasLiked ? Math.max(0, item.likes - 1) : item.likes + 1,
          likedBy: newLikedBy,
        };
      })
    );

    if (selectedItem && selectedItem.id === id) {
      const likedBy = selectedItem.likedBy || [];
      const hasLiked = likedBy.includes(currentUser.email);
      setSelectedItem(prev =>
        prev
          ? {
              ...prev,
              likes: hasLiked ? Math.max(0, prev.likes - 1) : prev.likes + 1,
              likedBy: hasLiked
                ? likedBy.filter(e => e !== currentUser.email)
                : [...likedBy, currentUser.email],
            }
          : null
      );
    }

    try {
      await fetch(`/api/items/${id}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail: currentUser.email }),
      });
    } catch {
      // offline
    }
  };

  // ADD COMMENT WITH AUTOMATIC "####" CENSORSHIP & BLOCKING OF OFFENSIVE LANGUAGE
  const addComment = async (itemId: string, content: string, rating: number = 5) => {
    if (!content.trim()) return;

    // Check and censor profanity
    const modResult = censorProfanity(content.trim(), moderationSettings.customBadWords);

    // If block mode enabled and offensive words found, reject comment
    if (modResult.hasProfanity && moderationSettings.blockOffensiveSubmission) {
      showToast('⚠️ Tu comentario contiene palabras ofensivas y fue bloqueado.');
      return;
    }

    const finalContent = modResult.censoredText;

    const newComment: CommentItem = {
      id: `comment-${Date.now()}`,
      authorEmail: currentUser.email,
      authorName: currentUser.name,
      authorAvatar: currentUser.avatar,
      rating,
      content: finalContent,
      timestamp: 'Justo ahora',
      likes: 0,
      likedBy: [],
    };

    setItems(prev =>
      prev.map(item => {
        if (item.id !== itemId) return item;
        const newComments = [newComment, ...item.comments];
        const newRating = Number(
          (
            (item.rating * item.reviewCount + rating) /
            (item.reviewCount + 1)
          ).toFixed(1)
        );
        return {
          ...item,
          comments: newComments,
          reviewCount: item.reviewCount + 1,
          rating: newRating,
        };
      })
    );

    if (selectedItem && selectedItem.id === itemId) {
      setSelectedItem(prev =>
        prev
          ? {
              ...prev,
              comments: [newComment, ...prev.comments],
              reviewCount: prev.reviewCount + 1,
            }
          : null
      );
    }

    // Persist to server database
    try {
      await fetch(`/api/items/${itemId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newComment),
      });
    } catch {
      // offline
    }

    if (modResult.hasProfanity) {
      showToast('Comentario guardado (se censuraron palabras ofensivas con ####).');
    } else {
      showToast('Tu reseña ha sido guardada en la base de datos.');
    }
  };

  // DELETE COMMENT (Admin or Author can remove)
  const deleteComment = async (itemId: string, commentId: string) => {
    setItems(prev =>
      prev.map(item => {
        if (item.id !== itemId) return item;
        const remaining = item.comments.filter(c => c.id !== commentId);
        return {
          ...item,
          comments: remaining,
          reviewCount: remaining.length,
        };
      })
    );

    if (selectedItem && selectedItem.id === itemId) {
      setSelectedItem(prev =>
        prev
          ? {
              ...prev,
              comments: prev.comments.filter(c => c.id !== commentId),
              reviewCount: Math.max(0, prev.reviewCount - 1),
            }
          : null
      );
    }

    try {
      await fetch(`/api/items/${itemId}/comments/${commentId}`, { method: 'DELETE' });
    } catch {
      // offline
    }

    showToast('Comentario eliminado de la base de datos.');
  };

  const likeComment = async (itemId: string, commentId: string) => {
    setItems(prev =>
      prev.map(item => {
        if (item.id !== itemId) return item;
        const updatedComments = (item.comments || []).map(c => {
          if (c.id !== commentId) return c;
          const likedBy = c.likedBy || [];
          const hasLiked = likedBy.includes(currentUser.email);
          return {
            ...c,
            likes: hasLiked ? Math.max(0, c.likes - 1) : c.likes + 1,
            likedBy: hasLiked
              ? likedBy.filter(e => e !== currentUser.email)
              : [...likedBy, currentUser.email],
          };
        });
        return { ...item, comments: updatedComments };
      })
    );

    if (selectedItem && selectedItem.id === itemId) {
      setSelectedItem(prev => {
        if (!prev) return null;
        const updatedComments = (prev.comments || []).map(c => {
          if (c.id !== commentId) return c;
          const likedBy = c.likedBy || [];
          const hasLiked = likedBy.includes(currentUser.email);
          return {
            ...c,
            likes: hasLiked ? Math.max(0, c.likes - 1) : c.likes + 1,
            likedBy: hasLiked
              ? likedBy.filter(e => e !== currentUser.email)
              : [...likedBy, currentUser.email],
          };
        });
        return { ...prev, comments: updatedComments };
      });
    }

    try {
      await fetch(`/api/items/${itemId}/comments/${commentId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail: currentUser.email }),
      });
    } catch {
      // offline
    }
  };

  // SEND CHAT MESSAGE WITH AUTOMATIC "####" CENSORSHIP
  const sendMessage = async (channelId: string, content: string) => {
    if (!content.trim()) return;

    const modResult = censorProfanity(content.trim(), moderationSettings.customBadWords);

    if (modResult.hasProfanity && moderationSettings.blockOffensiveSubmission) {
      showToast('⚠️ Mensaje bloqueado por contener términos ofensivos.');
      return;
    }

    const finalContent = modResult.censoredText;

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      channelId,
      authorEmail: currentUser.email,
      authorName: currentUser.name,
      authorAvatar: currentUser.avatar,
      isAdmin,
      content: finalContent,
      timestamp: 'Hoy a las ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setChatMessages(prev => [...prev, newMsg]);

    try {
      await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMsg),
      });
    } catch {
      // offline
    }

    if (modResult.hasProfanity) {
      showToast('Mensaje enviado (se aplicó censura #### a palabras ofensivas).');
    }
  };

  // SUBMIT REPORT (DENUNCIA)
  const submitReport = async (reportData: Omit<ReportItem, 'id' | 'createdAt' | 'status'>) => {
    const newReport: ReportItem = {
      ...reportData,
      id: `rep-${Date.now()}`,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    setReports(prev => [newReport, ...prev]);

    try {
      await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newReport),
      });
    } catch {
      // offline
    }

    showToast('¡Denuncia enviada! Gracias por ayudar a mantener Bassify Hub seguro.');
  };

  // RESOLVE REPORT (ADMIN ACTION)
  const resolveReport = async (id: string, status: 'dismissed' | 'action_taken', notes?: string) => {
    if (!isAdmin) {
      showToast('Solo el administrador puede gestionar denuncias.');
      return;
    }

    setReports(prev =>
      prev.map(r => (r.id === id ? { ...r, status, actionTakenNotes: notes } : r))
    );

    try {
      await fetch(`/api/reports/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, actionTakenNotes: notes }),
      });
    } catch {
      // offline
    }

    showToast(status === 'action_taken' ? 'Medida aplicada a la denuncia.' : 'Denuncia desestimada.');
  };

  // UPDATE MODERATION SETTINGS
  const updateModerationSettings = async (newSettings: Partial<ModerationSettings>) => {
    const merged = { ...moderationSettings, ...newSettings };
    setModerationSettings(merged);
    showToast('Ajustes de moderación y filtro actualizados.');
    try {
      await fetch('/api/moderation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(merged),
      });
    } catch {
      // offline
    }
  };

  // ==========================================
  // MUSIC & ALBUM ACTIONS (SPOTIFY STYLE)
  // ==========================================

  const addAlbum = async (
    albumData: Omit<MusicAlbum, 'id' | 'createdAt' | 'songsCount' | 'totalDuration'>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin) {
      const err = 'Acceso denegado: Solo el administrador puede crear álbumes.';
      showToast(err);
      return { success: false, error: err };
    }
    const safeCoverUrl = await ensureServerMediaUrl(albumData.coverUrl, 'album_cover');
    const newAlbum: MusicAlbum = {
      ...albumData,
      coverUrl: safeCoverUrl || albumData.coverUrl,
      id: 'album_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      songsCount: 0,
      totalDuration: 0,
      createdAt: new Date().toISOString(),
      authorEmail: currentUser.email,
    };

    let savedAlbum = newAlbum;
    try {
      const res = await fetchWithRetry('/api/albums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAlbum),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData.error || `No se pudo guardar el álbum en el servidor (${res.status}).`;
        showToast(errMsg);
        return { success: false, error: errMsg };
      }
      savedAlbum = await res.json();
    } catch (e) {
      console.error('Error al crear álbum en servidor:', e);
      const errMsg = 'No se pudo conectar con el servidor para guardar el álbum.';
      showToast(errMsg);
      return { success: false, error: errMsg };
    }

    setAlbums(prev => (prev.some(a => a.id === savedAlbum.id) ? prev : [savedAlbum, ...prev]));
    setIsCreateAlbumModalOpen(false);
    showToast(`Álbum "${savedAlbum.title}" creado y visible para todos.`);
    return { success: true };
  };

  const updateAlbum = async (id: string, updated: Partial<MusicAlbum>) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador puede editar álbumes.');
      return;
    }
    setAlbums(prev => prev.map(a => a.id === id ? { ...a, ...updated } : a));
    if (activeAlbumDetail && activeAlbumDetail.id === id) {
      setActiveAlbumDetail(prev => prev ? { ...prev, ...updated } : null);
    }
    showToast('Álbum actualizado correctamente.');
    try {
      await fetchWithRetry(`/api/albums/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
    } catch {}
  };

  const deleteAlbum = async (id: string) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador puede eliminar álbumes.');
      return;
    }
    setAlbums(prev => prev.filter(a => a.id !== id));
    setSongs(prev => prev.filter(s => s.albumId !== id));
    if (activeAlbumDetail && activeAlbumDetail.id === id) {
      setActiveAlbumDetail(null);
    }
    showToast('Álbum y sus canciones eliminados.');
    try {
      await fetch(`/api/albums/${id}`, { method: 'DELETE' });
    } catch {}
  };

  const addSong = async (
    songData: Omit<MusicSong, 'id' | 'createdAt' | 'likes' | 'likedBy'>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin) {
      const err = 'Acceso denegado: Solo el administrador puede subir canciones.';
      showToast(err);
      return { success: false, error: err };
    }
    const targetAlbum = albums.find(a => a.id === songData.albumId);
    const duration = songData.duration || 182;
    const mins = Math.floor(duration / 60);
    const secs = Math.floor(duration % 60);
    const durationFormatted = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

    const safeCover = await ensureServerMediaUrl(songData.coverUrl, 'song_cover');
    const safeAudio = await ensureServerMediaUrl(songData.audioUrl, 'song_audio');

    const newSong: MusicSong = {
      ...songData,
      coverUrl: safeCover || songData.coverUrl,
      audioUrl: safeAudio || songData.audioUrl,
      id: 'song_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      albumTitle: targetAlbum ? targetAlbum.title : 'Sencillo / Colección',
      duration,
      durationFormatted,
      createdAt: new Date().toISOString(),
      likes: 0,
      likedBy: [],
    };

    let savedSong = newSong;
    try {
      const res = await fetchWithRetry('/api/songs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSong),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData.error || `No se pudo subir la canción al servidor (${res.status}).`;
        showToast(errMsg);
        return { success: false, error: errMsg };
      }
      savedSong = await res.json();
    } catch (e) {
      console.error('Error al guardar canción en servidor:', e);
      const errMsg = 'No se pudo conectar con el servidor para subir la canción.';
      showToast(errMsg);
      return { success: false, error: errMsg };
    }

    const alreadyExists = songs.some(s => s.id === savedSong.id);
    if (!alreadyExists) {
      setSongs(prev => (prev.some(s => s.id === savedSong.id) ? prev : [savedSong, ...prev]));
      if (savedSong.albumId) {
        setAlbums(albPrev =>
          albPrev.map(a => {
            if (a.id !== savedSong.albumId) return a;
            return {
              ...a,
              songsCount: (a.songsCount || 0) + 1,
              totalDuration: (a.totalDuration || 0) + duration,
            };
          })
        );
        if (activeAlbumDetail && activeAlbumDetail.id === savedSong.albumId) {
          setActiveAlbumDetail(albPrev =>
            albPrev
              ? {
                  ...albPrev,
                  songsCount: (albPrev.songsCount || 0) + 1,
                  totalDuration: (albPrev.totalDuration || 0) + duration,
                }
              : null
          );
        }
      }
    }

    setIsCreateSongModalOpen(false);
    showToast(`Canción "${savedSong.title}" añadida y visible para todos.`);
    return { success: true };
  };

  const updateSong = async (id: string, updated: Partial<MusicSong>) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador puede editar canciones.');
      return;
    }
    setSongs(prev => prev.map(s => s.id === id ? { ...s, ...updated } : s));
    showToast('Canción actualizada.');
    try {
      await fetch(`/api/songs/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
    } catch {}
  };

  const deleteSong = async (id: string) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador puede eliminar canciones.');
      return;
    }
    const songToDelete = songs.find(s => s.id === id);
    setSongs(prev => prev.filter(s => s.id !== id));

    if (songToDelete && songToDelete.albumId) {
      setAlbums(prev => prev.map(a => {
        if (a.id !== songToDelete.albumId) return a;
        return {
          ...a,
          songsCount: Math.max(0, (a.songsCount || 1) - 1),
          totalDuration: Math.max(0, (a.totalDuration || 180) - (songToDelete.duration || 180)),
        };
      }));
    }

    showToast('Canción eliminada del álbum.');
    try {
      await fetch(`/api/songs/${id}`, { method: 'DELETE' });
    } catch {}
  };

  const toggleLikeSong = async (id: string) => {
    const userEmail = currentUser.email;
    setSongs(prev => prev.map(s => {
      if (s.id !== id) return s;
      const likedBy = s.likedBy || [];
      const hasLiked = likedBy.includes(userEmail);
      const newLikedBy = hasLiked ? likedBy.filter(e => e !== userEmail) : [...likedBy, userEmail];
      return {
        ...s,
        likes: hasLiked ? Math.max(0, s.likes - 1) : s.likes + 1,
        likedBy: newLikedBy,
      };
    }));

    try {
      await fetch(`/api/songs/${id}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail }),
      });
    } catch {}
  };

  const setSongAsBackground = (song: MusicSong) => {
    audio.playSong({
      id: song.id,
      title: song.title,
      artist: song.artist,
      audioUrl: song.audioUrl,
      coverUrl: song.coverUrl,
      albumTitle: song.albumTitle,
      duration: song.duration,
    });
    showToast(`🎵 "${song.title}" establecida como música de fondo de la app.`);
  };

  // EXPORT FULL DATABASE
  const exportDatabase = () => {
    const exportData = {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      items,
      reports,
      chatMessages,
      moderationSettings,
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bassify_hub_database_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Copia de seguridad descargada exitosamente.');
  };

  // IMPORT DATABASE
  const importDatabase = async (jsonData: any): Promise<boolean> => {
    try {
      if (!jsonData || !Array.isArray(jsonData.items)) {
        showToast('El archivo de respaldo no es un formato válido de Bassify Hub.');
        return false;
      }

      setItems(jsonData.items);
      if (Array.isArray(jsonData.reports)) setReports(jsonData.reports);
      if (Array.isArray(jsonData.chatMessages)) setChatMessages(jsonData.chatMessages);
      if (jsonData.moderationSettings) setModerationSettings(jsonData.moderationSettings);

      try {
        await fetch('/api/db/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(jsonData),
        });
      } catch {
        // offline
      }

      showToast(`¡Base de datos restaurada! Se cargaron ${jsonData.items.length} publicaciones.`);
      return true;
    } catch {
      showToast('Error al importar la base de datos.');
      return false;
    }
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        isAdmin,
        activeSection,
        setActiveSection,
        activeChannel,
        setActiveChannel,
        items,
        filteredItems,
        selectedItem,
        setSelectedItem,
        searchQuery,
        setSearchQuery,
        selectedGenre,
        setSelectedGenre,
        sortBy,
        setSortBy,
        isUploadModalOpen,
        setIsUploadModalOpen,
        isTableModalOpen,
        setIsTableModalOpen,
        isAuthModalOpen,
        setIsAuthModalOpen,
        isProfileOpen,
        setIsProfileOpen,
        editingItem,
        setEditingItem,
        linkEditingItem,
        setLinkEditingItem,
        updateGameLink,
        isChatSidebarOpen,
        setIsChatSidebarOpen,
        isMobileSidebarOpen,
        setIsMobileSidebarOpen,
        toggleBookmark,
        isBookmarked,
        updateUserProfile,
        clearAllContent,
        isGuest,
        login,
        register,
        changeAdminPassword,
        resetAdminPassword,
        loginAs,
        logout,
        addItem,
        updateItem,
        deleteItem,
        toggleLikeItem,
        toggleFeatured,
        addComment,
        deleteComment,
        likeComment,
        channels: CHANNELS,
        chatMessages,
        sendMessage,
        reportingTarget,
        setReportingTarget,
        reports,
        submitReport,
        resolveReport,
        moderationSettings,
        updateModerationSettings,
        exportDatabase,
        importDatabase,
        // Music & Albums
        albums,
        songs,
        activeAlbumDetail,
        setActiveAlbumDetail,
        isCreateAlbumModalOpen,
        setIsCreateAlbumModalOpen,
        isCreateSongModalOpen,
        setIsCreateSongModalOpen,
        selectedAlbumForNewSong,
        setSelectedAlbumForNewSong,
        addAlbum,
        updateAlbum,
        deleteAlbum,
        addSong,
        updateSong,
        deleteSong,
        toggleLikeSong,
        setSongAsBackground,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
