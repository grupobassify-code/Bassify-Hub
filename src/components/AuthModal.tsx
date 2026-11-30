import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  UserPlus,
  LogIn,
  CheckCircle,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ADMIN_EMAIL } from '../data/initialData';
import { DEFAULT_FIGURE_AVATARS } from '../utils/avatars';
import { SafeImage } from './SafeImage';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    setIsAuthModalOpen,
    currentUser,
    firebaseUser,
    loginWithGoogle,
    login,
    register,
    sendPasswordReset,
    resendVerificationEmail,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'login' | 'register' | 'recovery'>('login');

  // Login states
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  // Register states
  const [regEmail, setRegEmail] = useState('');
  const [regName, setRegName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regAvatar, setRegAvatar] = useState(DEFAULT_FIGURE_AVATARS[1].url);
  const [regError, setRegError] = useState<string | null>(null);
  const [regVerificationSent, setRegVerificationSent] = useState<string | null>(null);

  // Recovery states (Firebase Password Reset Email)
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);
  const [isResendingVerif, setIsResendingVerif] = useState(false);

  if (!isAuthModalOpen) return null;

  const isTryingAdmin =
    loginEmail.trim().toLowerCase() === 'grupobassi@gmail.com' ||
    loginEmail.trim().toLowerCase() === 'grupobassify@gmail.com' ||
    loginEmail.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const handleGoogleSignIn = async () => {
    setLoginError(null);
    setRegError(null);
    setIsGoogleLoading(true);
    const res = await loginWithGoogle();
    setIsGoogleLoading(false);
    if (res.success) {
      setIsAuthModalOpen(false);
    } else {
      const msg = res.error || 'No se pudo iniciar sesión con Google.';
      if (activeTab === 'register') {
        setRegError(msg);
      } else {
        setLoginError(msg);
      }
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (!loginEmail.trim() || !loginPassword) {
      setLoginError('Por favor completa tu correo y contraseña.');
      return;
    }

    setIsLoading(true);
    const res = await login(loginEmail.trim(), loginPassword);
    setIsLoading(false);

    if (res.success) {
      setIsAuthModalOpen(false);
      setLoginPassword('');
    } else {
      setLoginError(res.error || 'No se pudo iniciar sesión.');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegVerificationSent(null);

    if (!regEmail.trim() || !regName.trim() || !regPassword) {
      setRegError('Todos los campos son obligatorios.');
      return;
    }

    if (regPassword.length < 6) {
      setRegError('La contraseña debe tener un mínimo de 6 caracteres.');
      return;
    }

    const isRegisteringAdmin =
      regEmail.trim().toLowerCase() === 'grupobassi@gmail.com' ||
      regEmail.trim().toLowerCase() === 'grupobassify@gmail.com' ||
      regEmail.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();

    if (isRegisteringAdmin) {
      setRegError('Este correo oficial solo puede acceder con Google o en Iniciar Sesión.');
      return;
    }

    setIsLoading(true);
    const res = await register(regEmail.trim(), regName.trim(), regPassword, regAvatar);
    setIsLoading(false);

    if (res.success) {
      setRegVerificationSent(
        `¡Cuenta creada! Te enviamos un correo de verificación a ${regEmail.trim()}. Ábrelo para activar likes, chat y comentarios.`
      );
      setRegPassword('');
    } else {
      setRegError(res.error || 'Error al crear la cuenta.');
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    setRecoverySuccess(null);

    if (!recoveryEmail.trim()) {
      setRecoveryError('Ingresa el correo electrónico de tu cuenta.');
      return;
    }

    setIsLoading(true);
    const res = await sendPasswordReset(recoveryEmail.trim());
    setIsLoading(false);

    if (res.success) {
      setRecoverySuccess(
        `Enviamos un enlace de recuperación de Firebase a ${recoveryEmail.trim()}. Revisa tu bandeja de entrada o spam.`
      );
      setLoginEmail(recoveryEmail.trim());
    } else {
      setRecoveryError(res.error || 'No se pudo enviar el correo de recuperación.');
    }
  };

  const handleResendVerification = async () => {
    setIsResendingVerif(true);
    await resendVerificationEmail();
    setIsResendingVerif(false);
  };

  const GoogleButton = () => (
    <button
      type="button"
      onClick={handleGoogleSignIn}
      disabled={isGoogleLoading || isLoading}
      className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
    >
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
        />
      </svg>
      <span>{isGoogleLoading ? 'Conectando con Google...' : 'Continuar con Google'}</span>
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-lg bg-[#091326] border border-[#1b2f56] rounded-3xl overflow-hidden shadow-2xl p-5 sm:p-7 text-slate-200 my-auto">
        {/* Close Button */}
        <button
          onClick={() => setIsAuthModalOpen(false)}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800/40 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Icon & Title */}
        <div className="text-center mb-5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#003791] to-[#0070d1] flex items-center justify-center text-white mx-auto shadow-lg shadow-blue-900/40 mb-3 border border-blue-400/30">
            <KeyRound className="w-6 h-6" />
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-wide">
            Acceso Firebase Bassify Hub
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Sincronización en la nube con Firebase Auth y Firestore.
          </p>
        </div>

        {/* Unverified Email Notice if currently signed in without verification */}
        {firebaseUser && !firebaseUser.emailVerified && (
          <div className="mb-4 p-3.5 rounded-2xl bg-amber-950/40 border border-amber-500/40 text-amber-200 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Correo pendiente de verificación ({firebaseUser.email})</span>
            </div>
            <p className="text-[11px] text-amber-100/80 leading-relaxed">
              Verifica tu correo desde el enlace enviado a tu bandeja o inicia sesión con Google para habilitar publicaciones, likes y chat.
            </p>
            <div className="flex flex-wrap gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={isResendingVerif}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[11px] font-bold text-amber-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isResendingVerif ? 'Enviando...' : 'Reenviar correo'}
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Ya verifiqué, actualizar</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex rounded-2xl bg-[#060c18] p-1 border border-[#16274a] mb-5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('login');
              setLoginError(null);
            }}
            className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'login'
                ? 'bg-[#00439c] text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Iniciar Sesión</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('register');
              setRegError(null);
            }}
            className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'register'
                ? 'bg-[#00439c] text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Crear Cuenta</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('recovery');
              setRecoveryError(null);
              setRecoverySuccess(null);
            }}
            className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer ${
              activeTab === 'recovery'
                ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Restablecer contraseña vía Firebase"
          >
            <Lock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Recuperar</span>
          </button>
        </div>

        {/* TAB 1: INICIAR SESIÓN */}
        {activeTab === 'login' && (
          <div className="space-y-4">
            <GoogleButton />

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#16274a]" />
              <span className="shrink-0 mx-3 text-[11px] text-slate-500 uppercase tracking-wider font-semibold">
                o con correo y contraseña
              </span>
              <div className="flex-grow border-t border-[#16274a]" />
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              {isTryingAdmin ? (
                <div className="p-3.5 rounded-2xl bg-blue-950/60 border border-blue-500/40 text-blue-200 space-y-1.5 shadow-inner">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-xs font-bold text-white">
                      Cuenta de Administrador Oficial
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Puedes acceder directamente con <strong>Continuar con Google</strong> ({ADMIN_EMAIL}) o con tu contraseña de administrador.
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Ingresa tus credenciales de Bassify</span>
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryEmail(loginEmail);
                      setActiveTab('recovery');
                    }}
                    className="text-blue-400 hover:text-blue-300 underline font-medium cursor-pointer"
                  >
                    ¿Olvidaste tu clave?
                  </button>
                </div>
              )}

              {/* Email Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Correo Electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={e => setLoginEmail(e.target.value)}
                    placeholder="tu_correo@ejemplo.com"
                    className="w-full bg-[#060c18] border border-[#1b2f56] text-sm text-white rounded-xl pl-10 pr-3.5 py-2.5 focus:outline-none focus:border-blue-400"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Contraseña
                  </label>
                  {isTryingAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryEmail(loginEmail);
                        setActiveTab('recovery');
                      }}
                      className="text-[11px] text-blue-400 hover:text-blue-300 underline cursor-pointer"
                    >
                      Restablecer por correo
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={e => setLoginPassword(e.target.value)}
                    placeholder="Ingresa tu contraseña..."
                    className="w-full bg-[#060c18] border border-[#1b2f56] text-sm text-white rounded-xl pl-10 pr-10 py-2.5 focus:outline-none focus:border-blue-400 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {loginError && (
                <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading || isGoogleLoading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#003791] to-[#0070d1] hover:brightness-110 text-white text-xs font-bold transition-all shadow-lg shadow-blue-900/30 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{isLoading ? 'Verificando credenciales...' : 'Iniciar Sesión'}</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 2: REGISTRARSE */}
        {activeTab === 'register' && (
          <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1 scrollbar-thin">
            <GoogleButton />

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-[#16274a]" />
              <span className="shrink-0 mx-3 text-[11px] text-slate-500 uppercase tracking-wider font-semibold">
                o regístrate con correo
              </span>
              <div className="flex-grow border-t border-[#16274a]" />
            </div>

            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Nombre de Usuario o Gamertag *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={e => setRegName(e.target.value)}
                    placeholder="Ej. BassifyMaster, NeonPilot..."
                    className="w-full bg-[#060c18] border border-[#1b2f56] text-sm text-white rounded-xl pl-10 pr-3.5 py-2.5 focus:outline-none focus:border-blue-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Correo Electrónico *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={e => setRegEmail(e.target.value)}
                    placeholder="tu_correo@ejemplo.com"
                    className="w-full bg-[#060c18] border border-[#1b2f56] text-sm text-white rounded-xl pl-10 pr-3.5 py-2.5 focus:outline-none focus:border-blue-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Contraseña (Mínimo 6 caracteres) *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={regPassword}
                    onChange={e => setRegPassword(e.target.value)}
                    placeholder="Crea una contraseña segura..."
                    className="w-full bg-[#060c18] border border-[#1b2f56] text-sm text-white rounded-xl pl-10 pr-10 py-2.5 focus:outline-none focus:border-blue-400 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Geometric Figure Avatar Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                    <span>Elige tu Foto de Perfil (Figuras Minimalistas)</span>
                  </label>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 bg-[#060c18] p-2.5 rounded-2xl border border-[#16274a]">
                  {DEFAULT_FIGURE_AVATARS.slice(1).map(avatar => (
                    <button
                      key={avatar.id}
                      type="button"
                      onClick={() => setRegAvatar(avatar.url)}
                      className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all p-0.5 cursor-pointer ${
                        regAvatar === avatar.url
                          ? 'border-blue-400 scale-105 shadow-md shadow-blue-500/30'
                          : 'border-transparent opacity-70 hover:opacity-100 hover:border-slate-600'
                      }`}
                      title={avatar.name}
                    >
                      <SafeImage
                        src={avatar.url}
                        alt={avatar.name}
                        fallbackTitle={avatar.name}
                        itemType="avatar"
                        className="w-full h-full object-cover rounded-lg"
                      />
                      {regAvatar === avatar.url && (
                        <div className="absolute inset-0 bg-blue-600/25 flex items-center justify-center">
                          <CheckCircle className="w-4 h-4 text-white drop-shadow" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {regError && (
                <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{regError}</span>
                </div>
              )}

              {regVerificationSent && (
                <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{regVerificationSent}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading || isGoogleLoading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#003791] to-[#0070d1] hover:brightness-110 text-white text-xs font-bold transition-all shadow-lg shadow-blue-900/30 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{isLoading ? 'Creando cuenta...' : 'Crear Mi Cuenta'}</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: RECUPERACIÓN DE CUENTA VÍA FIREBASE */}
        {activeTab === 'recovery' && (
          <form onSubmit={handleRecoverySubmit} className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#0b1730] border border-blue-500/30 text-blue-200 space-y-1">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-400" />
                <span className="text-xs font-bold text-white">
                  Restablecer Contraseña por Correo
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Firebase enviará un enlace seguro a tu correo electrónico para configurar una nueva contraseña de acceso.
              </p>
            </div>

            {/* Email of account to recover */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Correo Electrónico de la Cuenta *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={recoveryEmail}
                  onChange={e => setRecoveryEmail(e.target.value)}
                  placeholder="tu_correo@ejemplo.com"
                  className="w-full bg-[#060c18] border border-[#1b2f56] text-sm text-white rounded-xl pl-10 pr-3.5 py-2.5 focus:outline-none focus:border-blue-400"
                />
              </div>
            </div>

            {recoveryError && (
              <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-xs flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{recoveryError}</span>
              </div>
            )}

            {recoverySuccess && (
              <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{recoverySuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#003791] to-[#0070d1] hover:brightness-110 text-white text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              <span>{isLoading ? 'Enviando enlace...' : 'Enviar Enlace de Recuperación'}</span>
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => setActiveTab('login')}
                className="text-xs text-blue-400 hover:text-blue-300 underline cursor-pointer"
              >
                Volver a Iniciar Sesión
              </button>
            </div>
          </form>
        )}

        {/* Guest Mode or current user info footer */}
        <div className="mt-5 pt-4 border-t border-[#16274a] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-400 truncate max-w-[220px]">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                firebaseUser?.emailVerified ? 'bg-emerald-500' : 'bg-blue-500'
              }`}
            />
            <span className="truncate">
              Actual: <strong className="text-white">{currentUser.name}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsAuthModalOpen(false);
            }}
            className="text-xs text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-800 px-3 py-1.5 rounded-xl transition-colors font-medium cursor-pointer"
          >
            Continuar Navegando
          </button>
        </div>
      </div>
    </div>
  );
};

