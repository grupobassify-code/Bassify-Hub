import React, { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  serverTimestamp,
  OperationType,
  handleFirestoreError,
  toIsoTimestamp,
} from '../firebase';
import {
  ContentItem,
  SectionType,
  UserProfile,
  ChatMessage,
  DiscordChannel,
  ItemType,
  CommentItem,
  ReportItem,
  ModerationSettings,
  MusicAlbum,
  MusicSong,
} from '../types';
import {
  ADMIN_EMAIL,
  ADMIN_EMAILS,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_RECOVERY_PIN,
  DEFAULT_INITIAL_GUEST_USER,
  INITIAL_CONTENT,
  CHANNELS,
  INITIAL_CHAT_MESSAGES,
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

interface RawLikeDoc {
  id: string;
  uid: string;
  targetId: string;
}

interface RawCommentDoc {
  id: string;
  itemId: string;
  authorUid: string;
  authorName: string;
  authorAvatar: string;
  authorIsAdmin: boolean;
  rating: number;
  content: string;
  timestamp: string;
  createdAt: string;
}

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

interface AppContextType {
  currentUser: UserProfile;
  firebaseUser: User | null;
  authReady: boolean;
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
  updateUserProfile: (settings: { name?: string; avatar?: string; bio?: string }) => Promise<void>;
  clearAllContent: () => void;

  // Firebase Authentication & Security
  loginWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (
    email: string,
    name: string,
    password: string,
    avatar?: string
  ) => Promise<{ success: boolean; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<{ success: boolean; error?: string }>;
  changeUserPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ success: boolean; error?: string }>;
  changeAdminPassword: (
    currentPassword: string,
    newPassword: string,
    recoveryPin?: string
  ) => Promise<{ success: boolean; error?: string }>;
  resetAdminPassword: (
    recoveryPin: string,
    newPassword: string,
    email?: string
  ) => Promise<{ success: boolean; error?: string }>;
  loginAs: (email: string, name?: string) => void;
  logout: () => Promise<void>;

  // Content CRUD
  addItem: (
    item: Omit<ContentItem, 'id' | 'createdAt' | 'comments' | 'likes' | 'likedBy'>
  ) => Promise<{ success: boolean; error?: string }>;
  updateItem: (id: string, updated: Partial<ContentItem>) => Promise<{ success: boolean; error?: string }>;
  deleteItem: (id: string) => Promise<void>;
  toggleLikeItem: (id: string) => Promise<void>;
  toggleFeatured: (id: string) => Promise<void>;
  addComment: (itemId: string, content: string, rating?: number) => Promise<void>;
  deleteComment: (itemId: string, commentId: string) => Promise<void>;
  likeComment: (itemId: string, commentId: string) => Promise<void>;

  // Discord Chat
  channels: DiscordChannel[];
  chatMessages: ChatMessage[];
  sendMessage: (channelId: string, content: string) => Promise<void>;

  // Reports & Moderation
  reportingTarget: ReportingTarget | null;
  setReportingTarget: (target: ReportingTarget | null) => void;
  reports: ReportItem[];
  submitReport: (report: Omit<ReportItem, 'id' | 'createdAt' | 'status'>) => Promise<void>;
  resolveReport: (id: string, status: 'dismissed' | 'action_taken', notes?: string) => Promise<void>;
  moderationSettings: ModerationSettings;
  updateModerationSettings: (newSettings: Partial<ModerationSettings>) => Promise<void>;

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
  addAlbum: (
    albumData: Omit<MusicAlbum, 'id' | 'createdAt' | 'songsCount' | 'totalDuration'>
  ) => Promise<{ success: boolean; error?: string }>;
  updateAlbum: (id: string, updated: Partial<MusicAlbum>) => Promise<void>;
  deleteAlbum: (id: string) => Promise<void>;
  addSong: (
    songData: Omit<MusicSong, 'id' | 'createdAt' | 'likes' | 'likedBy'>
  ) => Promise<{ success: boolean; error?: string }>;
  updateSong: (id: string, updated: Partial<MusicSong>) => Promise<void>;
  deleteSong: (id: string) => Promise<void>;
  toggleLikeSong: (id: string) => Promise<void>;
  setSongAsBackground: (song: MusicSong) => void;

  // Toast & In-App Confirmation Modal
  toastMessage: string | null;
  showToast: (msg: string) => void;
  confirmDialog: ConfirmDialogState | null;
  requestConfirm: (options: ConfirmDialogState) => void;
  closeConfirm: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const STORAGE_KEY_PENDING_REG = 'bassify_pending_reg_v1_';
const STORAGE_KEY_ADMIN_VERIFIED = 'bassify_admin_verified_v6';
const STORAGE_KEY_DEMO_CLEANED = 'bassify_demo_cleaned_v1';

const LEGACY_DEMO_ALBUM_IDS = new Set([
  'album_bassify_ost',
  'album_neon_speed',
  'album_odyssey_ambient',
]);
const LEGACY_DEMO_SONG_IDS = new Set([
  'song_the_calculated_fall',
  'song_neon_drift',
  'song_stellar_echoes',
]);
const LEGACY_DEMO_CHAT_IDS = new Set(['m1', 'm2']);

// Sanitize & clamp string helpers aligned strictly with firebase-blueprint.json & firestore.rules
const clampStr = (val: unknown, maxLen: number, fallback = ''): string => {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
};

const safeId = (raw: string, prefix = 'id'): string => {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `${prefix}_${Date.now()}`;
};

const isAdminEmail = (email?: string | null): boolean => {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return ADMIN_EMAILS.some(a => a.toLowerCase() === clean) || clean === ADMIN_EMAIL.toLowerCase();
};

const mapAuthErrorToSpanish = (err: any): string => {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Correo o contraseña incorrectos.';
    case 'auth/user-not-found':
      return 'No existe ninguna cuenta con este correo electrónico.';
    case 'auth/email-already-in-use':
      return 'Este correo ya está registrado. Intenta iniciar sesión.';
    case 'auth/weak-password':
      return 'La contraseña es muy débil (mínimo 6 caracteres).';
    case 'auth/invalid-email':
      return 'El formato del correo electrónico no es válido.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo.';
    case 'auth/popup-closed-by-user':
      return 'Se cerró la ventana de inicio de sesión con Google.';
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes e intenta de nuevo.';
    case 'auth/unauthorized-domain':
      return 'Dominio no autorizado en Firebase Auth. Agrega este dominio en Firebase Console > Authentication > Settings > Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'El inicio de sesión con correo y contraseña aún no está habilitado en Firebase Console (Authentication > Sign-in method). Puedes usar "Continuar con Google" o activarlo en tu consola de Firebase.';
    case 'auth/requires-recent-login':
      return 'Por seguridad, vuelve a iniciar sesión para cambiar tu contraseña.';
    default:
      return err?.message || 'Error de autenticación con Firebase.';
  }
};

const ensureServerMediaUrl = async (url: string | undefined, fileHint: string): Promise<string> => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed.startsWith('data:') || trimmed.length <= 1900) {
    return trimmed;
  }
  try {
    const mimeMatch = trimmed.match(/^data:([^;,]+)[;,]/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const resp = await fetch(trimmed);
    const blob = await resp.blob();
    const ext = mimeType.includes('svg')
      ? 'svg'
      : mimeType.includes('gif')
      ? 'gif'
      : mimeType.includes('png')
      ? 'png'
      : mimeType.includes('webp')
      ? 'webp'
      : mimeType.includes('mpeg') || mimeType.includes('mp3')
      ? 'mp3'
      : mimeType.includes('wav')
      ? 'wav'
      : 'jpg';
    const uploadedUrl = await uploadViaChunks(blob, `${fileHint}.${ext}`, mimeType);
    return uploadedUrl || '';
  } catch {
    return '';
  }
};

const safeMediaField = (resolved: string, raw: string | undefined, fallback = ''): string => {
  const candidate = resolved || (raw && !raw.trim().startsWith('data:') ? raw.trim() : raw && raw.trim().length <= 1900 ? raw.trim() : '');
  return clampStr(candidate, 2000, fallback);
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [hasAdminDoc, setHasAdminDoc] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<UserProfile>(DEFAULT_INITIAL_GUEST_USER);

  const isVerifiedEmailUser = !!firebaseUser && !!firebaseUser.emailVerified;
  const isAdmin =
    !currentUser.isGuest &&
    isVerifiedEmailUser &&
    (isAdminEmail(firebaseUser?.email) || hasAdminDoc);
  const isGuest = !!currentUser.isGuest || !firebaseUser;

  const [activeSection, setActiveSection] = useState<SectionType>('games');
  const [activeChannel, setActiveChannel] = useState<string>('anuncios');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'rating' | 'popular'>('recent');

  // Raw Firestore states
  const [rawItems, setRawItems] = useState<ContentItem[]>(INITIAL_CONTENT);
  const [rawItemLikes, setRawItemLikes] = useState<RawLikeDoc[]>([]);
  const [rawItemComments, setRawItemComments] = useState<RawCommentDoc[]>([]);
  const [rawCommentLikes, setRawCommentLikes] = useState<RawLikeDoc[]>([]);

  const [rawAlbums, setRawAlbums] = useState<MusicAlbum[]>([]);
  const [albumsLoadedFromDb, setAlbumsLoadedFromDb] = useState<boolean>(false);
  const [rawSongs, setRawSongs] = useState<MusicSong[]>([]);
  const [songsLoadedFromDb, setSongsLoadedFromDb] = useState<boolean>(false);
  const [rawSongLikes, setRawSongLikes] = useState<RawLikeDoc[]>([]);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(INITIAL_CHAT_MESSAGES);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [moderationSettings, setModerationSettings] = useState<ModerationSettings>({
    autoCensorProfanity: true,
    blockOffensiveSubmission: false,
    customBadWords: [],
  });

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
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
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const [activeAlbumId, setActiveAlbumId] = useState<string | null>(null);
  const [isCreateAlbumModalOpen, setIsCreateAlbumModalOpen] = useState<boolean>(false);
  const [isCreateSongModalOpen, setIsCreateSongModalOpen] = useState<boolean>(false);
  const [selectedAlbumForNewSong, setSelectedAlbumForNewSong] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(prev => (prev === msg ? null : prev));
    }, 3800);
  };

  const requestConfirm = (options: ConfirmDialogState) => {
    setConfirmDialog(options);
  };

  const closeConfirm = () => {
    setConfirmDialog(null);
  };

  const commitBatchedDeletes = async (refs: ReturnType<typeof doc>[]) => {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const ref of refs.slice(i, i + CHUNK_SIZE)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  };

  // ==========================================
  // 1. FIREBASE AUTH STATE & USER PROFILE SYNC
  // ==========================================
  useEffect(() => {
    let unsubUserDoc: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async fbUser => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }

      setFirebaseUser(fbUser);
      setAuthReady(true);

      if (!fbUser) {
        setHasAdminDoc(false);
        sessionStorage.removeItem(STORAGE_KEY_ADMIN_VERIFIED);
        setCurrentUser(DEFAULT_INITIAL_GUEST_USER);
        return;
      }

      const cleanEmail = (fbUser.email || '').trim().toLowerCase();
      let pendingMeta: { name?: string; avatar?: string } = {};
      try {
        const raw = localStorage.getItem(STORAGE_KEY_PENDING_REG + fbUser.uid);
        if (raw) pendingMeta = JSON.parse(raw);
      } catch {
        // ignore storage parse
      }

      // Check /admins/{uid} marker doc safely
      let adminMarkerExists = false;
      try {
        const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
        adminMarkerExists = adminSnap.exists();
      } catch {
        adminMarkerExists = false;
      }
      setHasAdminDoc(adminMarkerExists);

      const userIsAdmin =
        !!fbUser.emailVerified && (isAdminEmail(cleanEmail) || adminMarkerExists);

      if (userIsAdmin) {
        sessionStorage.setItem(STORAGE_KEY_ADMIN_VERIFIED, 'true');
      }

      const defaultName =
        fbUser.displayName?.trim() ||
        pendingMeta.name?.trim() ||
        (userIsAdmin ? 'Bassify Admin' : cleanEmail.split('@')[0] || 'Usuario');
      const defaultAvatar =
        fbUser.photoURL?.trim() ||
        pendingMeta.avatar?.trim() ||
        (userIsAdmin ? DEFAULT_ADMIN_AVATAR : DEFAULT_GUEST_AVATAR);
      const defaultJoined = new Date().toLocaleDateString('es-ES', {
        month: 'long',
        year: 'numeric',
      });

      const baseProfile: UserProfile = {
        uid: fbUser.uid,
        email: cleanEmail,
        emailVerified: fbUser.emailVerified,
        name: defaultName,
        avatar: defaultAvatar,
        role: userIsAdmin ? 'admin' : 'user',
        status: 'online',
        bio: userIsAdmin
          ? 'Administrador oficial de Bassify Hub.'
          : 'Miembro de la comunidad Bassify Hub.',
        joinedDate: defaultJoined,
        bookmarks: [],
        isGuest: false,
      };
      setCurrentUser(baseProfile);

      // Sync /users/{uid} in Firestore when email is verified (required by firestore.rules)
      if (fbUser.emailVerified) {
        const userRef = doc(db, 'users', fbUser.uid);
        try {
          const existingSnap = await getDoc(userRef);
          if (!existingSnap.exists()) {
            await setDoc(userRef, {
              uid: fbUser.uid,
              email: fbUser.email || cleanEmail,
              name: clampStr(defaultName, 80, 'Usuario'),
              avatar: clampStr(defaultAvatar, 2000, ''),
              bio: clampStr(baseProfile.bio, 500, ''),
              role: 'user', // Rule requires role == 'user' on user-created profiles
              status: 'online',
              joinedDate: clampStr(defaultJoined, 60, '2026'),
              bookmarks: [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            try {
              localStorage.removeItem(STORAGE_KEY_PENDING_REG + fbUser.uid);
            } catch {
              // ignore
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${fbUser.uid}`);
        }

        unsubUserDoc = onSnapshot(
          userRef,
          snap => {
            if (!snap.exists()) return;
            const d = snap.data();
            setCurrentUser(prev => ({
              ...prev,
              uid: fbUser.uid,
              email: cleanEmail,
              emailVerified: fbUser.emailVerified,
              name: d.name || prev.name,
              avatar: d.avatar || prev.avatar,
              bio: d.bio ?? prev.bio,
              role: userIsAdmin ? 'admin' : d.role === 'admin' ? 'admin' : 'user',
              status: d.status || 'online',
              joinedDate: d.joinedDate || prev.joinedDate,
              bookmarks: Array.isArray(d.bookmarks) ? d.bookmarks : [],
              isGuest: false,
            }));
          },
          err => {
            handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
          }
        );
      }
    });

    return () => {
      if (unsubUserDoc) unsubUserDoc();
      unsubAuth();
    };
  }, []);

  // ==========================================
  // 2. REAL-TIME PUBLIC FIRESTORE LISTENERS
  // ==========================================
  useEffect(() => {
    const itemsQuery = query(collection(db, 'items'), where('visibility', '==', 'public'));
    const unsubItems = onSnapshot(
      itemsQuery,
      snapshot => {
        const loaded: ContentItem[] = snapshot.docs.map(d => {
          const data = d.data();
          return {
            id: data.id || d.id,
            type: data.type || 'game',
            status: data.status || 'published',
            title: data.title || '',
            developer: data.developer || 'Bassify Studios',
            genre: data.genre || 'General',
            shortDescription: data.shortDescription || '',
            description: data.description || '',
            logoUrl: data.logoUrl || '',
            bannerUrl: data.bannerUrl || '',
            screenshots: Array.isArray(data.screenshots) ? data.screenshots : [],
            downloadUrl: data.downloadUrl || '#',
            fileSize: data.fileSize || '100 MB',
            version: data.version || 'v1.0.0',
            rating: typeof data.rating === 'number' ? data.rating : 5.0,
            reviewCount: typeof data.reviewCount === 'number' ? data.reviewCount : 0,
            downloadsCount: data.downloadsCount || '1.000+',
            releaseDate: data.releaseDate || '',
            eventDate: data.eventDate || undefined,
            eventLocation: data.eventLocation || undefined,
            updateNotes: data.updateNotes || undefined,
            isOfficialBassify: !!data.isOfficialBassify,
            isFeatured: !!data.isFeatured,
            authorUid: data.authorUid || '',
            authorEmail: ADMIN_EMAIL,
            createdAt: toIsoTimestamp(data.createdAt),
            comments: [],
            likes: 0,
            likedBy: [],
          };
        });
        setRawItems(loaded);
      },
      err => {
        handleFirestoreError(err, OperationType.LIST, 'items');
      }
    );

    const itemLikesQuery = query(collection(db, 'itemLikes'), where('visibility', '==', 'public'));
    const unsubItemLikes = onSnapshot(
      itemLikesQuery,
      snapshot => {
        setRawItemLikes(
          snapshot.docs.map(d => ({
            id: d.id,
            uid: String(d.data().uid || ''),
            targetId: String(d.data().itemId || ''),
          }))
        );
      },
      err => {
        handleFirestoreError(err, OperationType.LIST, 'itemLikes');
      }
    );

    const itemCommentsQuery = query(collection(db, 'itemComments'), where('visibility', '==', 'public'));
    const unsubItemComments = onSnapshot(
      itemCommentsQuery,
      snapshot => {
        const list: RawCommentDoc[] = snapshot.docs.map(d => {
          const data = d.data();
          return {
            id: data.id || d.id,
            itemId: String(data.itemId || ''),
            authorUid: String(data.authorUid || ''),
            authorName: String(data.authorName || 'Usuario'),
            authorAvatar: String(data.authorAvatar || ''),
            authorIsAdmin: !!data.authorIsAdmin,
            rating: typeof data.rating === 'number' ? data.rating : 5,
            content: String(data.content || ''),
            timestamp: String(data.timestamp || 'Justo ahora'),
            createdAt: toIsoTimestamp(data.createdAt),
          };
        });
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setRawItemComments(list);
      },
      err => {
        handleFirestoreError(err, OperationType.LIST, 'itemComments');
      }
    );

    const commentLikesQuery = query(collection(db, 'commentLikes'), where('visibility', '==', 'public'));
    const unsubCommentLikes = onSnapshot(
      commentLikesQuery,
      snapshot => {
        setRawCommentLikes(
          snapshot.docs.map(d => ({
            id: d.id,
            uid: String(d.data().uid || ''),
            targetId: String(d.data().commentId || ''),
          }))
        );
      },
      err => {
        handleFirestoreError(err, OperationType.LIST, 'commentLikes');
      }
    );

    const albumsQuery = query(collection(db, 'albums'), where('visibility', '==', 'public'));
    const unsubAlbums = onSnapshot(
      albumsQuery,
      snapshot => {
        setAlbumsLoadedFromDb(true);
        if (snapshot.empty) {
          setRawAlbums([]);
          return;
        }
        const loaded: MusicAlbum[] = snapshot.docs.map(d => {
          const data = d.data();
          return {
            id: data.id || d.id,
            title: data.title || '',
            artist: data.artist || '',
            description: data.description || '',
            coverUrl: data.coverUrl || '',
            genre: data.genre || 'Varios',
            releaseYear: data.releaseYear || '2026',
            songsCount: typeof data.songsCount === 'number' ? data.songsCount : 0,
            totalDuration: typeof data.totalDuration === 'number' ? data.totalDuration : 0,
            authorUid: data.authorUid || '',
            authorEmail: ADMIN_EMAIL,
            isOfficial: !!data.isOfficial,
            createdAt: toIsoTimestamp(data.createdAt),
          };
        });
        loaded.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setRawAlbums(loaded);
      },
      err => {
        handleFirestoreError(err, OperationType.LIST, 'albums');
      }
    );

    const songsQuery = query(collection(db, 'songs'), where('visibility', '==', 'public'));
    const unsubSongs = onSnapshot(
      songsQuery,
      snapshot => {
        setSongsLoadedFromDb(true);
        if (snapshot.empty) {
          setRawSongs([]);
          return;
        }
        const loaded: MusicSong[] = snapshot.docs.map(d => {
          const data = d.data();
          return {
            id: data.id || d.id,
            title: data.title || '',
            artist: data.artist || '',
            albumId: data.albumId || '',
            albumTitle: data.albumTitle || '',
            coverUrl: data.coverUrl || '',
            audioUrl: data.audioUrl || '',
            duration: typeof data.duration === 'number' ? data.duration : 180,
            durationFormatted: data.durationFormatted || '3:00',
            authorUid: data.authorUid || '',
            createdAt: toIsoTimestamp(data.createdAt),
            likes: 0,
            likedBy: [],
          };
        });
        loaded.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setRawSongs(loaded);
      },
      err => {
        handleFirestoreError(err, OperationType.LIST, 'songs');
      }
    );

    const songLikesQuery = query(collection(db, 'songLikes'), where('visibility', '==', 'public'));
    const unsubSongLikes = onSnapshot(
      songLikesQuery,
      snapshot => {
        setRawSongLikes(
          snapshot.docs.map(d => ({
            id: d.id,
            uid: String(d.data().uid || ''),
            targetId: String(d.data().songId || ''),
          }))
        );
      },
      err => {
        handleFirestoreError(err, OperationType.LIST, 'songLikes');
      }
    );

    const chatQuery = query(collection(db, 'chatMessages'), where('visibility', '==', 'public'));
    const unsubChat = onSnapshot(
      chatQuery,
      snapshot => {
        if (snapshot.empty) {
          setChatMessages([]);
          return;
        }
        const msgs = snapshot.docs.map(d => {
          const data = d.data();
          return {
            id: data.id || d.id,
            channelId: data.channelId || 'general',
            authorUid: data.authorUid || '',
            authorEmail: data.isAdmin ? ADMIN_EMAIL : String(data.authorUid || 'miembro'),
            authorName: data.authorName || 'Usuario',
            authorAvatar: data.authorAvatar || DEFAULT_GUEST_AVATAR,
            isAdmin: !!data.isAdmin,
            content: data.content || '',
            timestamp: data.timestamp || '',
            _createdMs: new Date(toIsoTimestamp(data.createdAt)).getTime(),
          };
        });
        msgs.sort((a, b) => a._createdMs - b._createdMs);
        setChatMessages(msgs.map(({ _createdMs: _, ...m }) => m));
      },
      err => {
        handleFirestoreError(err, OperationType.LIST, 'chatMessages');
      }
    );

    const unsubModeration = onSnapshot(
      doc(db, 'settings', 'moderation'),
      snap => {
        if (snap.exists()) {
          const data = snap.data();
          setModerationSettings({
            autoCensorProfanity: data.autoCensorProfanity !== false,
            blockOffensiveSubmission: !!data.blockOffensiveSubmission,
            customBadWords: Array.isArray(data.customBadWords) ? data.customBadWords : [],
          });
        }
      },
      err => {
        handleFirestoreError(err, OperationType.GET, 'settings/moderation');
      }
    );

    return () => {
      unsubItems();
      unsubItemLikes();
      unsubItemComments();
      unsubCommentLikes();
      unsubAlbums();
      unsubSongs();
      unsubSongLikes();
      unsubChat();
      unsubModeration();
    };
  }, []);

  // ==========================================
  // 3. PROTECTED REPORTS LISTENER (AUTH-GATED)
  // ==========================================
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      setReports([]);
      return;
    }

    const reportsQuery = isAdmin
      ? collection(db, 'reports')
      : query(collection(db, 'reports'), where('reportedByUid', '==', firebaseUser.uid));

    const unsubReports = onSnapshot(
      reportsQuery,
      snapshot => {
        const list: ReportItem[] = snapshot.docs.map(d => {
          const data = d.data();
          return {
            id: data.id || d.id,
            targetType: data.targetType || 'content',
            targetId: data.targetId || '',
            targetTitle: data.targetTitle || undefined,
            reportedContent: data.reportedContent || '',
            authorEmail: 'Comunidad',
            reportedByUid: data.reportedByUid || '',
            reportedByEmail: data.reportedByUid === firebaseUser.uid ? currentUser.email : data.reportedByName || 'Usuario',
            reportedByName: data.reportedByName || 'Usuario',
            reason: data.reason || 'other',
            reasonText: data.reasonText || 'Otro motivo',
            details: data.details || undefined,
            status: data.status || 'pending',
            actionTakenNotes: data.actionTakenNotes || undefined,
            createdAt: toIsoTimestamp(data.createdAt),
          };
        });
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setReports(list);
      },
      err => {
        handleFirestoreError(err, OperationType.LIST, 'reports');
      }
    );

    return () => unsubReports();
  }, [authReady, firebaseUser, isAdmin, currentUser.email]);

  // ==========================================
  // 4. ONE-TIME CLEANUP OF LEGACY DEMO RECORDS WHEN ADMIN CONNECTS
  // ==========================================
  const cleanedLegacyDemoRef = useRef(false);
  useEffect(() => {
    if (!isAdmin || !firebaseUser?.emailVerified || !albumsLoadedFromDb || !songsLoadedFromDb) return;
    if (cleanedLegacyDemoRef.current) return;

    try {
      if (localStorage.getItem(STORAGE_KEY_DEMO_CLEANED) === 'true') {
        cleanedLegacyDemoRef.current = true;
        return;
      }
    } catch {
      // ignore storage errors
    }

    const cleanupLegacyDemoDocs = async () => {
      cleanedLegacyDemoRef.current = true;
      try {
        const refsToDelete = [
          ...rawAlbums
            .filter(a => LEGACY_DEMO_ALBUM_IDS.has(a.id))
            .map(a => doc(db, 'albums', a.id)),
          ...rawSongs
            .filter(s => LEGACY_DEMO_SONG_IDS.has(s.id))
            .map(s => doc(db, 'songs', s.id)),
          ...rawSongLikes
            .filter(sl => LEGACY_DEMO_SONG_IDS.has(sl.targetId))
            .map(sl => doc(db, 'songLikes', sl.id)),
          ...chatMessages
            .filter(m => LEGACY_DEMO_CHAT_IDS.has(m.id))
            .map(m => doc(db, 'chatMessages', m.id)),
        ];

        if (refsToDelete.length > 0) {
          await commitBatchedDeletes(refsToDelete);
        }

        try {
          localStorage.setItem(STORAGE_KEY_DEMO_CLEANED, 'true');
        } catch {
          // ignore
        }
      } catch (err) {
        console.warn('No se pudieron limpiar registros demo previos:', err);
      }
    };

    cleanupLegacyDemoDocs();
  }, [isAdmin, firebaseUser, albumsLoadedFromDb, songsLoadedFromDb, rawAlbums, rawSongs, rawSongLikes, chatMessages]);

  // ==========================================
  // 5. MERGE INTERACTION COLLECTIONS INTO ITEMS & SONGS
  // ==========================================
  const items: ContentItem[] = useMemo(() => {
    const likesByItem = new Map<string, string[]>();
    for (const l of rawItemLikes) {
      const list = likesByItem.get(l.targetId) || [];
      if (firebaseUser && l.uid === firebaseUser.uid) {
        list.push(currentUser.email);
      } else {
        list.push(l.uid);
      }
      likesByItem.set(l.targetId, list);
    }

    const commentLikesByComment = new Map<string, string[]>();
    for (const l of rawCommentLikes) {
      const list = commentLikesByComment.get(l.targetId) || [];
      if (firebaseUser && l.uid === firebaseUser.uid) {
        list.push(currentUser.email);
      } else {
        list.push(l.uid);
      }
      commentLikesByComment.set(l.targetId, list);
    }

    const commentsByItem = new Map<string, CommentItem[]>();
    for (const c of rawItemComments) {
      const cLikes = commentLikesByComment.get(c.id) || [];
      const mappedEmail =
        firebaseUser && c.authorUid === firebaseUser.uid
          ? currentUser.email
          : c.authorIsAdmin
          ? ADMIN_EMAIL
          : c.authorUid;
      const mappedComment: CommentItem = {
        id: c.id,
        itemId: c.itemId,
        authorUid: c.authorUid,
        authorEmail: mappedEmail,
        authorName: c.authorName,
        authorAvatar: c.authorAvatar,
        authorIsAdmin: c.authorIsAdmin,
        rating: c.rating,
        content: c.content,
        timestamp: c.timestamp,
        likes: cLikes.length,
        likedBy: cLikes,
      };
      const arr = commentsByItem.get(c.itemId) || [];
      arr.push(mappedComment);
      commentsByItem.set(c.itemId, arr);
    }

    return rawItems.map(item => {
      const itemLikedBy = likesByItem.get(item.id) || [];
      const itemComments = commentsByItem.get(item.id) || [];
      const computedRating =
        itemComments.length > 0
          ? Number(
              (
                itemComments.reduce((sum, c) => sum + (Number(c.rating) || 5), 0) /
                itemComments.length
              ).toFixed(1)
            )
          : item.rating || 5.0;

      return {
        ...item,
        likes: itemLikedBy.length,
        likedBy: itemLikedBy,
        comments: itemComments,
        reviewCount: itemComments.length,
        rating: computedRating,
      };
    });
  }, [rawItems, rawItemLikes, rawItemComments, rawCommentLikes, firebaseUser, currentUser.email]);

  const songs: MusicSong[] = useMemo(() => {
    const likesBySong = new Map<string, string[]>();
    for (const l of rawSongLikes) {
      const list = likesBySong.get(l.targetId) || [];
      if (firebaseUser && l.uid === firebaseUser.uid) {
        list.push(currentUser.email);
      } else {
        list.push(l.uid);
      }
      likesBySong.set(l.targetId, list);
    }

    return rawSongs.map(song => {
      const sLikes = likesBySong.get(song.id) || [];
      return {
        ...song,
        likes: sLikes.length,
        likedBy: sLikes,
      };
    });
  }, [rawSongs, rawSongLikes, firebaseUser, currentUser.email]);

  const albums: MusicAlbum[] = useMemo(() => {
    return rawAlbums.map(album => {
      const albumSongs = songs.filter(s => s.albumId === album.id);
      const totalDur = albumSongs.reduce((acc, s) => acc + (s.duration || 180), 0);
      return {
        ...album,
        songsCount: albumSongs.length > 0 ? albumSongs.length : album.songsCount || 0,
        totalDuration: albumSongs.length > 0 ? totalDur : album.totalDuration || 0,
      };
    });
  }, [rawAlbums, songs]);

  const selectedItem = useMemo(
    () => (selectedItemId ? items.find(i => i.id === selectedItemId) || null : null),
    [items, selectedItemId]
  );
  const setSelectedItem = (item: ContentItem | null) => {
    setSelectedItemId(item ? item.id : null);
  };

  const activeAlbumDetail = useMemo(
    () => (activeAlbumId ? albums.find(a => a.id === activeAlbumId) || null : null),
    [albums, activeAlbumId]
  );
  const setActiveAlbumDetail = (album: MusicAlbum | null) => {
    setActiveAlbumId(album ? album.id : null);
  };

  // ==========================================
  // 6. AUTHENTICATION ACTIONS (FIREBASE AUTH)
  // ==========================================
  const loginWithGoogle = async (): Promise<{ success: boolean; error?: string }> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const cleanEmail = (cred.user.email || '').trim().toLowerCase();
      const adminUser = isAdminEmail(cleanEmail);
      showToast(
        adminUser
          ? '¡Bienvenido Administrador Bassify (Firebase)!'
          : `Sesión iniciada con Google como ${cred.user.displayName || cleanEmail}.`
      );
      return { success: true };
    } catch (err: any) {
      return { success: false, error: mapAuthErrorToSpanish(err) };
    }
  };

  const login = async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    const tryingAdmin = isAdminEmail(cleanEmail);

    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      if (!cred.user.emailVerified) {
        sendEmailVerification(cred.user).catch(() => {});
        showToast('Sesión iniciada. Verifica tu correo electrónico para habilitar publicaciones y likes.');
      } else {
        showToast(
          tryingAdmin
            ? '¡Bienvenido Administrador Bassify!'
            : `Sesión iniciada como ${cred.user.displayName || cleanEmail}.`
        );
      }
      return { success: true };
    } catch (err: any) {
      // If admin uses the verified master password and Firebase Email/Password account hasn't been created yet,
      // try provisioning it once in Firebase Auth automatically.
      if (
        tryingAdmin &&
        (err?.code === 'auth/user-not-found' || err?.code === 'auth/invalid-credential') &&
        (password === DEFAULT_ADMIN_PASSWORD || password === 'BassifyAdmin2026!')
      ) {
        try {
          const created = await createUserWithEmailAndPassword(auth, cleanEmail, password);
          await updateProfile(created.user, { displayName: 'Bassify Admin' });
          await sendEmailVerification(created.user).catch(() => {});
          showToast(
            'Cuenta admin creada en Firebase. Verifica tu correo o inicia sesión con Google para activar todos los permisos.'
          );
          return { success: true };
        } catch (regErr: any) {
          return { success: false, error: mapAuthErrorToSpanish(regErr) };
        }
      }
      return { success: false, error: mapAuthErrorToSpanish(err) };
    }
  };

  const register = async (
    email: string,
    name: string,
    password: string,
    avatar?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();

    if (isAdminEmail(cleanEmail)) {
      return {
        success: false,
        error: 'Este correo está reservado para el Administrador oficial. Inicia sesión con Google o contraseña.',
      };
    }

    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      const cleanName = clampStr(name, 80, cleanEmail.split('@')[0] || 'Usuario');
      const safeAvatar = await ensureServerMediaUrl(avatar || DEFAULT_GUEST_AVATAR, 'avatar');
      const cleanAvatar = safeMediaField(safeAvatar, avatar, DEFAULT_GUEST_AVATAR);

      try {
        localStorage.setItem(
          STORAGE_KEY_PENDING_REG + cred.user.uid,
          JSON.stringify({ name: cleanName, avatar: cleanAvatar })
        );
      } catch {
        // ignore storage error
      }

      await updateProfile(cred.user, {
        displayName: cleanName,
      }).catch(() => {});

      await sendEmailVerification(cred.user).catch(() => {});
      showToast(`¡Cuenta creada en Firebase! Revisa ${cleanEmail} para verificar tu correo.`);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: mapAuthErrorToSpanish(err) };
    }
  };

  const sendPasswordReset = async (email: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { success: false, error: 'Ingresa tu correo electrónico.' };
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      showToast(`Correo de restablecimiento enviado a ${cleanEmail}.`);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: mapAuthErrorToSpanish(err) };
    }
  };

  const resendVerificationEmail = async (): Promise<{ success: boolean; error?: string }> => {
    if (!auth.currentUser) {
      return { success: false, error: 'Debes iniciar sesión primero.' };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      showToast('Correo de verificación reenviado. Revisa tu bandeja de entrada.');
      return { success: true };
    } catch (err: any) {
      return { success: false, error: mapAuthErrorToSpanish(err) };
    }
  };

  const changeUserPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!auth.currentUser || !auth.currentUser.email) {
      return { success: false, error: 'Debes iniciar sesión primero.' };
    }
    try {
      if (currentPassword) {
        const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
        await reauthenticateWithCredential(auth.currentUser, cred);
      }
      await updatePassword(auth.currentUser, newPassword.trim());
      showToast('¡Contraseña actualizada correctamente en Firebase!');
      return { success: true };
    } catch (err: any) {
      return { success: false, error: mapAuthErrorToSpanish(err) };
    }
  };

  const changeAdminPassword = async (
    currentPassword: string,
    newPassword: string,
    _recoveryPin?: string
  ): Promise<{ success: boolean; error?: string }> => {
    return changeUserPassword(currentPassword, newPassword);
  };

  const resetAdminPassword = async (
    recoveryPin: string,
    newPassword: string,
    email?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const targetEmail = (email || ADMIN_EMAIL).trim();
    if (isAdminEmail(targetEmail) && recoveryPin === DEFAULT_ADMIN_RECOVERY_PIN && newPassword) {
      return sendPasswordReset(targetEmail);
    }
    return sendPasswordReset(targetEmail);
  };

  const loginAs = (email: string, _name?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (isAdminEmail(cleanEmail)) {
      setIsAuthModalOpen(true);
      showToast('La cuenta oficial está protegida. Inicia sesión con Google o contraseña.');
      return;
    }
    setIsAuthModalOpen(true);
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    sessionStorage.removeItem(STORAGE_KEY_ADMIN_VERIFIED);
    setCurrentUser(DEFAULT_INITIAL_GUEST_USER);
    showToast('Sesión cerrada. Ahora estás en modo Invitado.');
  };

  // ==========================================
  // 7. USER PROFILE & BOOKMARKS (FIRESTORE)
  // ==========================================
  const requireVerifiedAuth = (actionLabel: string): boolean => {
    if (!firebaseUser) {
      showToast(`Inicia sesión para ${actionLabel}.`);
      setIsAuthModalOpen(true);
      return false;
    }
    if (!firebaseUser.emailVerified) {
      showToast('Verifica tu correo electrónico (o usa Google) para guardar cambios en la nube.');
      return false;
    }
    return true;
  };

  const updateUserProfile = async (settings: { name?: string; avatar?: string; bio?: string }) => {
    const newName = clampStr(settings.name || currentUser.name, 80, currentUser.name);
    const resolvedAvatar =
      settings.avatar !== undefined
        ? await ensureServerMediaUrl(settings.avatar, 'avatar')
        : currentUser.avatar;
    const newAvatar = safeMediaField(resolvedAvatar, settings.avatar, currentUser.avatar);
    const newBio = clampStr(
      settings.bio !== undefined ? settings.bio : currentUser.bio || '',
      500,
      ''
    );

    setCurrentUser(prev => ({
      ...prev,
      name: newName,
      avatar: newAvatar,
      bio: newBio,
    }));

    if (firebaseUser && firebaseUser.emailVerified) {
      const userPath = `users/${firebaseUser.uid}`;
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          name: newName,
          avatar: newAvatar,
          bio: newBio,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    }
    showToast('Perfil de usuario actualizado correctamente.');
  };

  const isBookmarked = (itemId: string) => {
    return (currentUser.bookmarks || []).includes(itemId);
  };

  const toggleBookmark = async (itemId: string) => {
    if (!requireVerifiedAuth('guardar en favoritos')) return;
    const currentBookmarks = currentUser.bookmarks || [];
    const hasBookmark = currentBookmarks.includes(itemId);
    const updatedBookmarks = (
      hasBookmark
        ? currentBookmarks.filter(id => id !== itemId)
        : [...currentBookmarks, itemId]
    ).slice(0, 200);

    setCurrentUser(prev => ({
      ...prev,
      bookmarks: updatedBookmarks,
    }));

    if (firebaseUser && firebaseUser.emailVerified) {
      const userPath = `users/${firebaseUser.uid}`;
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          bookmarks: updatedBookmarks,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    }

    showToast(hasBookmark ? 'Eliminado de tus guardados.' : 'Guardado en tu perfil de Firebase.');
  };

  const clearAllContent = async () => {
    if (!isAdmin || !firebaseUser) {
      showToast('Solo el administrador verificado puede reiniciar los contenidos.');
      return;
    }
    try {
      const refsToDelete = [
        ...rawItems.map(item => doc(db, 'items', item.id)),
        ...rawItemLikes.map(like => doc(db, 'itemLikes', like.id)),
        ...rawItemComments.map(c => doc(db, 'itemComments', c.id)),
        ...rawCommentLikes.map(cl => doc(db, 'commentLikes', cl.id)),
        ...rawAlbums.map(alb => doc(db, 'albums', alb.id)),
        ...rawSongs.map(s => doc(db, 'songs', s.id)),
        ...rawSongLikes.map(sl => doc(db, 'songLikes', sl.id)),
        ...chatMessages.map(m => doc(db, 'chatMessages', m.id)),
      ];
      await commitBatchedDeletes(refsToDelete);
      if ((currentUser.bookmarks || []).length > 0 && firebaseUser.emailVerified) {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          bookmarks: [],
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      setSelectedItemId(null);
      setEditingItem(null);
      setLinkEditingItem(null);
      setActiveAlbumId(null);
      showToast('Toda la plataforma ha sido vaciada permanentemente en Firebase.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'items');
    }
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
      if (selectedGenre !== 'all' && item.genre !== selectedGenre) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.developer.toLowerCase().includes(q) ||
          item.genre.toLowerCase().includes(q) ||
          item.shortDescription.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'popular') return b.likes - a.likes;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  // ==========================================
  // 8. CONTENT ITEMS CRUD (FIRESTORE)
  // ==========================================
  const addItem = async (
    itemData: Omit<ContentItem, 'id' | 'createdAt' | 'comments' | 'likes' | 'likedBy'>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin || !firebaseUser) {
      const err = 'Acceso denegado: Inicia sesión con la cuenta de administrador verificada en Firebase.';
      showToast(err);
      return { success: false, error: err };
    }

    const safeLogo = await ensureServerMediaUrl(itemData.logoUrl, 'logo');
    const safeBanner = await ensureServerMediaUrl(itemData.bannerUrl, 'banner');
    const safeScreenshots = await Promise.all(
      (itemData.screenshots || []).slice(0, 15).map((s, idx) => ensureServerMediaUrl(s, `shot_${idx + 1}`))
    );

    const itemId = safeId(`${itemData.type}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);
    const payload = {
      id: itemId,
      type: itemData.type,
      status: itemData.status || 'published',
      title: clampStr(itemData.title, 160, 'Sin título'),
      developer: clampStr(itemData.developer, 120, 'Bassify Studios'),
      genre: clampStr(itemData.genre, 80, 'General'),
      shortDescription: clampStr(itemData.shortDescription, 300, ''),
      description: clampStr(itemData.description, 8000, 'Descripción'),
      logoUrl: safeMediaField(safeLogo, itemData.logoUrl, ''),
      bannerUrl: safeMediaField(safeBanner, itemData.bannerUrl, ''),
      screenshots: safeScreenshots.filter(Boolean).slice(0, 15).map(s => clampStr(s, 2000)),
      downloadUrl: clampStr(itemData.downloadUrl, 2000, '#'),
      fileSize: clampStr(itemData.fileSize, 60, '100 MB'),
      version: clampStr(itemData.version, 60, 'v1.0.0'),
      rating: typeof itemData.rating === 'number' ? Math.min(5, Math.max(0, itemData.rating)) : 5.0,
      reviewCount: 0,
      downloadsCount: clampStr(itemData.downloadsCount, 40, '1.000+'),
      releaseDate: clampStr(itemData.releaseDate, 60, ''),
      eventDate: clampStr(itemData.eventDate, 60, ''),
      eventLocation: clampStr(itemData.eventLocation, 200, ''),
      updateNotes: clampStr(itemData.updateNotes, 1000, ''),
      isOfficialBassify: itemData.isOfficialBassify !== false,
      isFeatured: !!itemData.isFeatured,
      authorUid: firebaseUser.uid,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'items', itemId), payload);
    } catch (err: any) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `items/${itemId}`);
      } catch (wrappedErr: any) {
        const msg = 'No se pudo guardar el contenido en Firestore.';
        showToast(msg);
        return { success: false, error: wrappedErr?.message || msg };
      }
    }

    const targetSectionMap: Record<ItemType, SectionType> = {
      app: 'apps',
      game: 'games',
      news: 'news',
      event: 'events',
    };
    const matchesCurrentSection =
      (activeSection === 'featured' && payload.isFeatured) ||
      (activeSection === 'in_development' && payload.status === 'in_development') ||
      (activeSection === 'updates' && payload.status === 'update') ||
      activeSection === targetSectionMap[payload.type];

    if (!matchesCurrentSection) {
      setActiveSection(targetSectionMap[payload.type]);
    }
    setSelectedGenre('all');
    setSearchQuery('');

    showToast(`"${payload.title}" publicado y guardado en Firebase.`);
    setIsUploadModalOpen(false);

    // Auto post announcement in Firestore chat
    const msgId = safeId(`m_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`);
    setDoc(doc(db, 'chatMessages', msgId), {
      id: msgId,
      channelId: 'anuncios',
      authorUid: firebaseUser.uid,
      authorName: clampStr(currentUser.name || 'Bassify Admin', 80),
      authorAvatar: clampStr(currentUser.avatar, 2000),
      isAdmin: true,
      content: clampStr(`🚀 Nuevo contenido en Bassify Hub: [${payload.title}] (${payload.genre}). ¡Ya disponible!`, 1500),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      visibility: 'public',
      createdAt: serverTimestamp(),
    }).catch(() => {});

    return { success: true };
  };

  const updateItem = async (
    id: string,
    updated: Partial<ContentItem>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin || !firebaseUser) {
      const err = 'Acceso denegado: Solo el administrador puede editar contenido.';
      showToast(err);
      return { success: false, error: err };
    }

    const updatePayload: Record<string, any> = {
      updatedAt: serverTimestamp(),
    };

    if (updated.type !== undefined) updatePayload.type = updated.type;
    if (updated.status !== undefined) updatePayload.status = updated.status;
    if (updated.title !== undefined) updatePayload.title = clampStr(updated.title, 160, 'Sin título');
    if (updated.developer !== undefined) updatePayload.developer = clampStr(updated.developer, 120, 'Bassify Studios');
    if (updated.genre !== undefined) updatePayload.genre = clampStr(updated.genre, 80, 'General');
    if (updated.shortDescription !== undefined) updatePayload.shortDescription = clampStr(updated.shortDescription, 300, '');
    if (updated.description !== undefined) updatePayload.description = clampStr(updated.description, 8000, '');
    if (updated.logoUrl !== undefined) {
      const safeLogo = await ensureServerMediaUrl(updated.logoUrl, 'logo');
      updatePayload.logoUrl = safeMediaField(safeLogo, updated.logoUrl, '');
    }
    if (updated.bannerUrl !== undefined) {
      const safeBanner = await ensureServerMediaUrl(updated.bannerUrl, 'banner');
      updatePayload.bannerUrl = safeMediaField(safeBanner, updated.bannerUrl, '');
    }
    if (Array.isArray(updated.screenshots)) {
      const safeShots = await Promise.all(
        updated.screenshots.slice(0, 15).map((s, idx) => ensureServerMediaUrl(s, `shot_${idx + 1}`))
      );
      updatePayload.screenshots = safeShots.filter(Boolean).slice(0, 15).map(s => clampStr(s, 2000));
    }
    if (updated.downloadUrl !== undefined) updatePayload.downloadUrl = clampStr(updated.downloadUrl, 2000, '#');
    if (updated.fileSize !== undefined) updatePayload.fileSize = clampStr(updated.fileSize, 60, '');
    if (updated.version !== undefined) updatePayload.version = clampStr(updated.version, 60, '');
    if (updated.releaseDate !== undefined) updatePayload.releaseDate = clampStr(updated.releaseDate, 60, '');
    if (updated.eventDate !== undefined) updatePayload.eventDate = clampStr(updated.eventDate, 60, '');
    if (updated.eventLocation !== undefined) updatePayload.eventLocation = clampStr(updated.eventLocation, 200, '');
    if (updated.updateNotes !== undefined) updatePayload.updateNotes = clampStr(updated.updateNotes, 1000, '');
    if (updated.isOfficialBassify !== undefined) updatePayload.isOfficialBassify = !!updated.isOfficialBassify;
    if (updated.isFeatured !== undefined) updatePayload.isFeatured = !!updated.isFeatured;

    try {
      await updateDoc(doc(db, 'items', id), updatePayload);
    } catch (err: any) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `items/${id}`);
      } catch (wrappedErr: any) {
        const msg = 'No se pudieron guardar los cambios en Firestore.';
        showToast(msg);
        return { success: false, error: wrappedErr?.message || msg };
      }
    }

    showToast('Contenido actualizado en Firebase.');
    setEditingItem(null);
    return { success: true };
  };

  const updateGameLink = async (id: string, newLink: string) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador oficial puede cambiar links.');
      return;
    }
    await updateItem(id, { downloadUrl: newLink.trim() });
    showToast('¡Enlace del juego actualizado con éxito!');
    setLinkEditingItem(null);
  };

  const toggleFeatured = async (id: string) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador puede gestionar destacados.');
      return;
    }
    const target = items.find(i => i.id === id);
    if (!target) return;
    const nextVal = !target.isFeatured;
    await updateItem(id, { isFeatured: nextVal });
    showToast(
      nextVal
        ? `"${target.title}" marcado como Destacado.`
        : `"${target.title}" retirado de Destacados.`
    );
  };

  const deleteItem = async (id: string) => {
    if (!isAdmin || !firebaseUser) {
      showToast('Acceso denegado: Solo el administrador puede eliminar contenido.');
      return;
    }
    try {
      const commentIds = new Set(
        rawItemComments.filter(c => c.itemId === id).map(c => c.id)
      );
      const refsToDelete = [
        doc(db, 'items', id),
        ...rawItemLikes.filter(l => l.targetId === id).map(l => doc(db, 'itemLikes', l.id)),
        ...Array.from(commentIds).map(cid => doc(db, 'itemComments', cid)),
        ...rawCommentLikes
          .filter(cl => commentIds.has(cl.targetId))
          .map(cl => doc(db, 'commentLikes', cl.id)),
      ];
      await commitBatchedDeletes(refsToDelete);

      if ((currentUser.bookmarks || []).includes(id) && firebaseUser.emailVerified) {
        const nextBookmarks = (currentUser.bookmarks || []).filter(b => b !== id);
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          bookmarks: nextBookmarks,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      if (selectedItemId === id) setSelectedItemId(null);
      if (editingItem?.id === id) setEditingItem(null);
      if (linkEditingItem?.id === id) setLinkEditingItem(null);
      showToast('Contenido eliminado permanentemente de Firebase.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `items/${id}`);
    }
  };

  const toggleLikeItem = async (id: string) => {
    if (!requireVerifiedAuth('dar Me Gusta')) return;
    const uid = firebaseUser!.uid;
    const likeId = `${id}_${uid}`;
    const alreadyLiked = rawItemLikes.some(l => l.id === likeId);

    try {
      if (alreadyLiked) {
        await deleteDoc(doc(db, 'itemLikes', likeId));
      } else {
        await setDoc(doc(db, 'itemLikes', likeId), {
          id: likeId,
          uid,
          itemId: id,
          visibility: 'public',
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        alreadyLiked ? OperationType.DELETE : OperationType.CREATE,
        `itemLikes/${likeId}`
      );
    }
  };

  const addComment = async (itemId: string, content: string, rating: number = 5) => {
    if (!content.trim()) return;
    if (!requireVerifiedAuth('publicar reseñas')) return;

    const modResult = censorProfanity(content.trim(), moderationSettings.customBadWords);
    if (modResult.hasProfanity && moderationSettings.blockOffensiveSubmission) {
      showToast('⚠️ Tu comentario contiene palabras ofensivas y fue bloqueado.');
      return;
    }

    const commentId = safeId(`comment_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);
    try {
      await setDoc(doc(db, 'itemComments', commentId), {
        id: commentId,
        itemId,
        authorUid: firebaseUser!.uid,
        authorName: clampStr(currentUser.name, 80, 'Usuario'),
        authorAvatar: clampStr(currentUser.avatar, 2000, ''),
        authorIsAdmin: isAdmin,
        rating: Math.min(5, Math.max(1, Math.round(rating))),
        content: clampStr(modResult.censoredText, 1500),
        timestamp: 'Justo ahora',
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `itemComments/${commentId}`);
    }

    if (modResult.hasProfanity) {
      showToast('Comentario guardado en Firebase (censurado con ####).');
    } else {
      showToast('Tu reseña ha sido guardada en Firebase.');
    }
  };

  const deleteComment = async (itemId: string, commentId: string) => {
    if (!requireVerifiedAuth('eliminar comentarios')) return;
    try {
      const refsToDelete = [
        doc(db, 'itemComments', commentId),
        ...rawCommentLikes
          .filter(cl => cl.targetId === commentId)
          .map(cl => doc(db, 'commentLikes', cl.id)),
      ];
      await commitBatchedDeletes(refsToDelete);
      showToast(`Comentario eliminado de Firebase (${itemId}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `itemComments/${commentId}`);
    }
  };

  const likeComment = async (itemId: string, commentId: string) => {
    if (!requireVerifiedAuth('dar Me Gusta a comentarios')) return;
    const uid = firebaseUser!.uid;
    const likeId = `${commentId}_${uid}`;
    const alreadyLiked = rawCommentLikes.some(l => l.id === likeId);

    try {
      if (alreadyLiked) {
        await deleteDoc(doc(db, 'commentLikes', likeId));
      } else {
        await setDoc(doc(db, 'commentLikes', likeId), {
          id: likeId,
          uid,
          itemId,
          commentId,
          visibility: 'public',
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        alreadyLiked ? OperationType.DELETE : OperationType.CREATE,
        `commentLikes/${likeId}`
      );
    }
  };

  // ==========================================
  // 9. CHAT MESSAGES (FIRESTORE)
  // ==========================================
  const sendMessage = async (channelId: string, content: string) => {
    if (!content.trim()) return;
    if (!requireVerifiedAuth('enviar mensajes al chat')) return;

    const modResult = censorProfanity(content.trim(), moderationSettings.customBadWords);
    if (modResult.hasProfanity && moderationSettings.blockOffensiveSubmission) {
      showToast('⚠️ Mensaje bloqueado por contener términos ofensivos.');
      return;
    }

    const msgId = safeId(`msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);
    try {
      await setDoc(doc(db, 'chatMessages', msgId), {
        id: msgId,
        channelId: safeId(channelId, 'general'),
        authorUid: firebaseUser!.uid,
        authorName: clampStr(currentUser.name, 80, 'Usuario'),
        authorAvatar: clampStr(currentUser.avatar, 2000, ''),
        isAdmin,
        content: clampStr(modResult.censoredText, 1500),
        timestamp: 'Hoy a las ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chatMessages/${msgId}`);
    }

    if (modResult.hasProfanity) {
      showToast('Mensaje enviado (se aplicó censura #### a palabras ofensivas).');
    }
  };

  // ==========================================
  // 10. REPORTS & MODERATION (FIRESTORE)
  // ==========================================
  const submitReport = async (reportData: Omit<ReportItem, 'id' | 'createdAt' | 'status'>) => {
    if (!requireVerifiedAuth('enviar denuncias')) return;
    const reportId = safeId(`rep_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);

    try {
      await setDoc(doc(db, 'reports', reportId), {
        id: reportId,
        targetType: reportData.targetType,
        targetId: safeId(reportData.targetId),
        targetTitle: clampStr(reportData.targetTitle || '', 200, ''),
        reportedContent: clampStr(reportData.reportedContent, 1500, 'Contenido'),
        reportedByUid: firebaseUser!.uid,
        reportedByName: clampStr(currentUser.name, 80, 'Usuario'),
        reason: reportData.reason,
        reasonText: clampStr(reportData.reasonText, 200, 'Reporte'),
        details: clampStr(reportData.details || '', 1000, ''),
        status: 'pending',
        actionTakenNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
    }

    showToast('¡Denuncia enviada a Firebase! Gracias por mantener Bassify Hub seguro.');
  };

  const resolveReport = async (id: string, status: 'dismissed' | 'action_taken', notes?: string) => {
    if (!isAdmin) {
      showToast('Solo el administrador puede gestionar denuncias.');
      return;
    }
    try {
      await updateDoc(doc(db, 'reports', id), {
        status,
        actionTakenNotes: clampStr(notes || '', 1000, ''),
        updatedAt: serverTimestamp(),
      });
      showToast(status === 'action_taken' ? 'Medida aplicada a la denuncia.' : 'Denuncia desestimada.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${id}`);
    }
  };

  const updateModerationSettings = async (newSettings: Partial<ModerationSettings>) => {
    if (!isAdmin) {
      showToast('Solo el administrador puede cambiar los ajustes de moderación.');
      return;
    }
    const merged = { ...moderationSettings, ...newSettings };
    setModerationSettings(merged);
    try {
      await setDoc(doc(db, 'settings', 'moderation'), {
        autoCensorProfanity: !!merged.autoCensorProfanity,
        blockOffensiveSubmission: !!merged.blockOffensiveSubmission,
        customBadWords: (merged.customBadWords || []).slice(0, 200).map(w => clampStr(w, 60)),
        visibility: 'public',
        updatedAt: serverTimestamp(),
      });
      showToast('Ajustes de moderación guardados en Firebase.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/moderation');
    }
  };

  // ==========================================
  // 11. MUSIC & ALBUMS (FIRESTORE)
  // ==========================================
  const addAlbum = async (
    albumData: Omit<MusicAlbum, 'id' | 'createdAt' | 'songsCount' | 'totalDuration'>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin || !firebaseUser) {
      const err = 'Acceso denegado: Solo el administrador verificado puede crear álbumes.';
      showToast(err);
      return { success: false, error: err };
    }

    const safeCoverUrl = await ensureServerMediaUrl(albumData.coverUrl, 'album_cover');
    const albumId = safeId(`album_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);

    const payload = {
      id: albumId,
      title: clampStr(albumData.title, 160, 'Nuevo Álbum'),
      artist: clampStr(albumData.artist, 120, 'Bassify Sound Studio'),
      description: clampStr(albumData.description, 2000, ''),
      coverUrl: safeMediaField(safeCoverUrl, albumData.coverUrl, '/assets/images/ps_app_soundwave_studio_1792032421478.jpg'),
      genre: clampStr(albumData.genre, 80, 'Varios'),
      releaseYear: clampStr(albumData.releaseYear, 20, '2026'),
      songsCount: 0,
      totalDuration: 0,
      authorUid: firebaseUser.uid,
      isOfficial: albumData.isOfficial !== false,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'albums', albumId), payload);
    } catch (err: any) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `albums/${albumId}`);
      } catch (wrappedErr: any) {
        const msg = 'No se pudo guardar el álbum en Firebase.';
        showToast(msg);
        return { success: false, error: wrappedErr?.message || msg };
      }
    }

    setIsCreateAlbumModalOpen(false);
    showToast(`Álbum "${payload.title}" guardado en Firebase.`);
    return { success: true };
  };

  const updateAlbum = async (id: string, updated: Partial<MusicAlbum>) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador puede editar álbumes.');
      return;
    }
    const payload: Record<string, any> = { updatedAt: serverTimestamp() };
    if (updated.title !== undefined) payload.title = clampStr(updated.title, 160);
    if (updated.artist !== undefined) payload.artist = clampStr(updated.artist, 120);
    if (updated.description !== undefined) payload.description = clampStr(updated.description, 2000);
    if (updated.coverUrl !== undefined) {
      const safeCover = await ensureServerMediaUrl(updated.coverUrl, 'album_cover');
      payload.coverUrl = safeMediaField(safeCover, updated.coverUrl, '/assets/images/ps_app_soundwave_studio_1792032421478.jpg');
    }
    if (updated.genre !== undefined) payload.genre = clampStr(updated.genre, 80);
    if (updated.releaseYear !== undefined) payload.releaseYear = clampStr(updated.releaseYear, 20);
    if (updated.songsCount !== undefined) payload.songsCount = updated.songsCount;
    if (updated.totalDuration !== undefined) payload.totalDuration = updated.totalDuration;
    if (updated.isOfficial !== undefined) payload.isOfficial = !!updated.isOfficial;

    try {
      await updateDoc(doc(db, 'albums', id), payload);
      showToast('Álbum actualizado en Firebase.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `albums/${id}`);
    }
  };

  const deleteAlbum = async (id: string) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador puede eliminar álbumes.');
      return;
    }
    try {
      const albumSongs = rawSongs.filter(song => song.albumId === id);
      const songIds = new Set(albumSongs.map(s => s.id));
      const refsToDelete = [
        doc(db, 'albums', id),
        ...albumSongs.map(s => doc(db, 'songs', s.id)),
        ...rawSongLikes.filter(sl => songIds.has(sl.targetId)).map(sl => doc(db, 'songLikes', sl.id)),
      ];
      await commitBatchedDeletes(refsToDelete);
      if (activeAlbumId === id) setActiveAlbumId(null);
      showToast('Álbum y sus canciones eliminados permanentemente de Firebase.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `albums/${id}`);
    }
  };

  const addSong = async (
    songData: Omit<MusicSong, 'id' | 'createdAt' | 'likes' | 'likedBy'>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin || !firebaseUser) {
      const err = 'Acceso denegado: Solo el administrador verificado puede subir canciones.';
      showToast(err);
      return { success: false, error: err };
    }

    const targetAlbum = albums.find(a => a.id === songData.albumId);
    const duration = Math.min(7200, Math.max(1, Math.round(songData.duration || 182)));
    const mins = Math.floor(duration / 60);
    const secs = Math.floor(duration % 60);
    const durationFormatted = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

    const safeCover = await ensureServerMediaUrl(songData.coverUrl, 'song_cover');
    const safeAudio = await ensureServerMediaUrl(songData.audioUrl, 'song_audio');
    const songId = safeId(`song_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);

    try {
      const batch = writeBatch(db);
      // Ensure parent album exists in Firestore before creating child song (Master Gate check)
      const albumRef = doc(db, 'albums', songData.albumId);
      const albumSnap = await getDoc(albumRef);
      if (!albumSnap.exists() && targetAlbum) {
        batch.set(albumRef, {
          id: targetAlbum.id,
          title: clampStr(targetAlbum.title, 160),
          artist: clampStr(targetAlbum.artist, 120),
          description: clampStr(targetAlbum.description, 2000),
          coverUrl: clampStr(targetAlbum.coverUrl, 2000),
          genre: clampStr(targetAlbum.genre, 80),
          releaseYear: clampStr(targetAlbum.releaseYear, 20),
          songsCount: 1,
          totalDuration: duration,
          authorUid: firebaseUser.uid,
          isOfficial: true,
          visibility: 'public',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (albumSnap.exists()) {
        const prevData = albumSnap.data();
        batch.update(albumRef, {
          songsCount: (prevData.songsCount || 0) + 1,
          totalDuration: (prevData.totalDuration || 0) + duration,
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'songs', songId), {
        id: songId,
        title: clampStr(songData.title, 160, 'Sin título'),
        artist: clampStr(songData.artist, 120, 'Bassify Sound Studio'),
        albumId: safeId(songData.albumId),
        albumTitle: clampStr(targetAlbum ? targetAlbum.title : 'Colección', 160),
        coverUrl: safeMediaField(safeCover, songData.coverUrl, '/assets/images/ps_game_scifi_odyssey_1792032420390.jpg'),
        audioUrl: safeMediaField(safeAudio, songData.audioUrl, '/assets/aistudio/The_Calculated_Fall_2c310fa9.mp3'),
        duration,
        durationFormatted,
        authorUid: firebaseUser.uid,
        visibility: 'public',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
    } catch (err: any) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `songs/${songId}`);
      } catch (wrappedErr: any) {
        const msg = 'No se pudo guardar la canción en Firebase.';
        showToast(msg);
        return { success: false, error: wrappedErr?.message || msg };
      }
    }

    setIsCreateSongModalOpen(false);
    showToast(`Canción "${songData.title}" guardada en Firebase.`);
    return { success: true };
  };

  const updateSong = async (id: string, updated: Partial<MusicSong>) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador puede editar canciones.');
      return;
    }
    const payload: Record<string, any> = { updatedAt: serverTimestamp() };
    if (updated.title !== undefined) payload.title = clampStr(updated.title, 160);
    if (updated.artist !== undefined) payload.artist = clampStr(updated.artist, 120);
    if (updated.albumId !== undefined) payload.albumId = safeId(updated.albumId);
    if (updated.albumTitle !== undefined) payload.albumTitle = clampStr(updated.albumTitle, 160);
    if (updated.coverUrl !== undefined) {
      const safeCover = await ensureServerMediaUrl(updated.coverUrl, 'song_cover');
      payload.coverUrl = safeMediaField(safeCover, updated.coverUrl, '/assets/images/ps_game_scifi_odyssey_1792032420390.jpg');
    }
    if (updated.audioUrl !== undefined) {
      const safeAudio = await ensureServerMediaUrl(updated.audioUrl, 'song_audio');
      payload.audioUrl = safeMediaField(safeAudio, updated.audioUrl, '/assets/aistudio/The_Calculated_Fall_2c310fa9.mp3');
    }
    if (updated.duration !== undefined) payload.duration = updated.duration;
    if (updated.durationFormatted !== undefined) payload.durationFormatted = clampStr(updated.durationFormatted, 20);

    try {
      await updateDoc(doc(db, 'songs', id), payload);
      showToast('Canción actualizada en Firebase.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `songs/${id}`);
    }
  };

  const deleteSong = async (id: string) => {
    if (!isAdmin) {
      showToast('Acceso denegado: Solo el administrador puede eliminar canciones.');
      return;
    }
    const target = songs.find(s => s.id === id);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'songs', id));
      for (const sl of rawSongLikes.filter(l => l.targetId === id)) {
        batch.delete(doc(db, 'songLikes', sl.id));
      }
      if (target?.albumId) {
        const alb = albums.find(a => a.id === target.albumId);
        if (alb) {
          batch.update(doc(db, 'albums', target.albumId), {
            songsCount: Math.max(0, (alb.songsCount || 1) - 1),
            totalDuration: Math.max(0, (alb.totalDuration || 180) - (target.duration || 180)),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      showToast('Canción eliminada permanentemente de Firebase.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `songs/${id}`);
    }
  };

  const toggleLikeSong = async (id: string) => {
    if (!requireVerifiedAuth('dar Me Gusta a canciones')) return;
    const uid = firebaseUser!.uid;
    const likeId = `${id}_${uid}`;
    const alreadyLiked = rawSongLikes.some(l => l.id === likeId);

    try {
      if (alreadyLiked) {
        await deleteDoc(doc(db, 'songLikes', likeId));
      } else {
        await setDoc(doc(db, 'songLikes', likeId), {
          id: likeId,
          uid,
          songId: id,
          visibility: 'public',
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        alreadyLiked ? OperationType.DELETE : OperationType.CREATE,
        `songLikes/${likeId}`
      );
    }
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

  // ==========================================
  // 12. EXPORT / IMPORT DATABASE
  // ==========================================
  const exportDatabase = () => {
    const exportData = {
      version: '2.0.0-firebase',
      exportedAt: new Date().toISOString(),
      items,
      albums,
      songs,
      reports,
      chatMessages,
      moderationSettings,
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bassify_hub_firebase_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Copia de seguridad descargada exitosamente.');
  };

  const importDatabase = async (jsonData: any): Promise<boolean> => {
    if (!isAdmin || !firebaseUser) {
      showToast('Solo el administrador puede importar respaldos a Firebase.');
      return false;
    }
    try {
      if (!jsonData || !Array.isArray(jsonData.items)) {
        showToast('El archivo de respaldo no es un formato válido de Bassify Hub.');
        return false;
      }

      const batch = writeBatch(db);
      for (const item of jsonData.items) {
        const itemId = safeId(item.id || `item_${Date.now()}`);
        batch.set(doc(db, 'items', itemId), {
          id: itemId,
          type: item.type || 'game',
          status: item.status || 'published',
          title: clampStr(item.title, 160, 'Sin título'),
          developer: clampStr(item.developer, 120, 'Bassify Studios'),
          genre: clampStr(item.genre, 80, 'General'),
          shortDescription: clampStr(item.shortDescription, 300, ''),
          description: clampStr(item.description, 8000, 'Contenido'),
          logoUrl: clampStr(item.logoUrl, 2000, ''),
          bannerUrl: clampStr(item.bannerUrl, 2000, ''),
          screenshots: Array.isArray(item.screenshots)
            ? item.screenshots.slice(0, 15).map((s: string) => clampStr(s, 2000))
            : [],
          downloadUrl: clampStr(item.downloadUrl, 2000, '#'),
          fileSize: clampStr(item.fileSize, 60, '100 MB'),
          version: clampStr(item.version, 60, 'v1.0.0'),
          rating: typeof item.rating === 'number' ? Math.min(5, Math.max(0, item.rating)) : 5.0,
          reviewCount: 0,
          downloadsCount: clampStr(item.downloadsCount, 40, '1.000+'),
          releaseDate: clampStr(item.releaseDate, 60, ''),
          eventDate: clampStr(item.eventDate, 60, ''),
          eventLocation: clampStr(item.eventLocation, 200, ''),
          updateNotes: clampStr(item.updateNotes, 1000, ''),
          isOfficialBassify: item.isOfficialBassify !== false,
          isFeatured: !!item.isFeatured,
          authorUid: firebaseUser.uid,
          visibility: 'public',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      showToast(`¡Respaldo importado a Firebase! Se cargaron ${jsonData.items.length} publicaciones.`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'items');
    }
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        firebaseUser,
        authReady,
        isAdmin,
        isGuest,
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
        loginWithGoogle,
        login,
        register,
        sendPasswordReset,
        resendVerificationEmail,
        changeUserPassword,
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
        confirmDialog,
        requestConfirm,
        closeConfirm,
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
