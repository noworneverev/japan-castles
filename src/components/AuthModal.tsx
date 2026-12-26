"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Download,
  Upload,
  LogOut,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
  Sun,
  Moon,
  Globe,
  Lock,
  ArrowUpRight,
} from "lucide-react";
import type {
  AuthUser,
  CommunitySettings,
  Locale,
  ThemeMode,
} from "@/types/castle";
import { LOCALES, UI_COPY } from "@/lib/i18n/translations";
import { GITHUB_REPO_URL } from "@/lib/seo";
import { GitHubIcon } from "./GitHubIcon";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  user: AuthUser | null;
  firebaseReady: boolean;
  syncingCloud: boolean;
  syncError: string | null;
  communitySettings: CommunitySettings;
  stampedCount: number;
  photoCount: number;
  locale: Locale;
  themeMode: ThemeMode;
  onChangeLocale: (loc: Locale) => void;
  onToggleTheme: () => void;
  onGoogleSignIn: () => Promise<void>;
  onLogout: () => Promise<void>;
  onToggleCommunityPublic: (nextPublic: boolean) => Promise<void>;
  onUpdatePublicNickname: (nextName: string) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (
    file: File,
    onProgress?: (done: number, total: number) => void
  ) => Promise<void>;
}

function GoogleGIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthModal({
  open,
  onClose,
  user,
  firebaseReady,
  syncingCloud,
  syncError,
  communitySettings,
  stampedCount,
  photoCount,
  locale,
  themeMode,
  onChangeLocale,
  onToggleTheme,
  onGoogleSignIn,
  onLogout,
  onToggleCommunityPublic,
  onUpdatePublicNickname,
  onExportBackup,
  onImportBackup,
}: AuthModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<"success" | "error">("success");
  const [showCloudNotice, setShowCloudNotice] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState<string | null>(null);
  const t = UI_COPY[locale];

  const currentNickname = nicknameDraft ?? communitySettings.displayName;

  const handleClose = () => {
    setNicknameDraft(null);
    setStatusMsg(null);
    setShowCloudNotice(false);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNicknameDraft(null);
        setStatusMsg(null);
        setShowCloudNotice(false);
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const handleGoogleClick = async () => {
    if (!firebaseReady) {
      setShowCloudNotice(true);
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      await onGoogleSignIn();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || "";
      setStatusTone("error");
      if (code === "auth/operation-not-allowed") {
        const msgByLocale: Record<Locale, string> = {
          "zh-TW": "尚未於後台開啟 Google 登入開關，啟用後即可登入。",
          "zh-CN": "尚未在后台开启 Google 登录开关，启用后即可登录。",
          ja: "Google ログインがまだ有効になっていません。",
          ko: "Google 로그인이 아직 활성화되지 않았습니다.",
          en: "Google sign-in is not yet enabled in project settings.",
        };
        setStatusMsg(msgByLocale[locale]);
      } else if (code === "auth/unauthorized-domain") {
        const msgByLocale: Record<Locale, string> = {
          "zh-TW": "目前網域尚未加入授權清單，請先於後台授權此網域。",
          "zh-CN": "当前域名尚未加入授权清单，请先在后台授权此域名。",
          ja: "このドメインはまだ Google ログインの許可リストに登録されていません。",
          ko: "현재 도메인이 Google 로그인 허용 목록에 등록되지 않았습니다.",
          en: "This domain is not yet authorized for Google sign-in.",
        };
        setStatusMsg(msgByLocale[locale]);
      } else {
        setStatusMsg(t.cloudReadyNotice);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      await onImportBackup(file, (done, total) => {
        setStatusTone("success");
        setStatusMsg(t.importProgressLabel(done, total));
      });
      setStatusTone("success");
      setStatusMsg(t.backupImportedMsg);
    } catch {
      setStatusTone("error");
      setStatusMsg(t.backupInvalidMsg);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="washi-surface border-washi-strong relative w-full max-w-md overflow-hidden overscroll-contain rounded-2xl border shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-washi flex items-center justify-between border-b px-6 py-4">
          <h2
            id="auth-modal-title"
            className="text-ink font-editorial text-lg font-bold"
          >
            {user ? t.accountTitleSignedIn : t.accountTitleGuest}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="text-ink-muted inline-flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-[var(--washi-tint)] hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[80dvh] space-y-5 overflow-y-auto px-6 py-5 washi-scroll">
          {user ? (
            <div className="border-washi bg-washi-base rounded-xl border p-4">
              <div className="flex items-center gap-3.5">
                {user.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.picture}
                    alt={user.name}
                    className="border-washi-strong h-12 w-12 rounded-full border object-cover"
                  />
                ) : (
                  <div className="bg-shuniku flex h-12 w-12 items-center justify-center rounded-full font-editorial text-lg font-bold text-[#FBF9F3]">
                    {user.name.slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-ink truncate font-semibold">
                      {user.name}
                    </p>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--tokiwa)]" />
                  </div>
                  <p className="text-ink-muted truncate text-xs">{user.email}</p>
                  {syncError ? (
                    <p className="mt-1 inline-flex items-center gap-1 text-[10.5px] text-[var(--kuchiba)]">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{t.accountSyncErrorBadge}</span>
                    </p>
                  ) : (
                    <p className="mt-1 inline-flex items-center gap-1 text-[10.5px] text-[var(--tokiwa)]">
                      <ShieldCheck className="h-3 w-3 shrink-0" />
                      <span>
                        {syncingCloud ? t.syncingCloudLabel : t.accountSignedInBadge}
                      </span>
                    </p>
                  )}
                </div>
              </div>

              <div className="border-washi mt-4 flex items-center justify-between border-t pt-3">
                <div className="text-ink-muted text-xs">
                  {t.accountSummary(stampedCount, photoCount)}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await onLogout();
                    handleClose();
                  }}
                  className="border-washi-strong bg-washi-card text-ink-muted inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:border-[var(--shuniku)] hover:text-shuniku"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {t.logoutBtn}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-ink-muted text-xs leading-relaxed">
                {t.accountGuestDesc}
              </p>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleClick}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#CFC5B2] bg-white px-4 py-3 text-sm font-semibold text-[#1A1916] shadow-xs transition hover:bg-[#FAF7F0] active:scale-[0.99] dark:border-[#4B453B] dark:bg-[#282520] dark:text-[#F2EDE2] dark:hover:bg-[#312D27]"
              >
                <GoogleGIcon />
                <span>{t.continueWithGoogleBtn}</span>
              </button>

              {showCloudNotice && (
                <p className="rounded-xl border border-[var(--kuchiba)]/30 bg-[var(--kuchiba-tint)] px-3.5 py-2.5 text-xs leading-relaxed text-ink-body">
                  {t.cloudReadyNotice}
                </p>
              )}
            </div>
          )}

          {/* Community Privacy & Public Nickname (Signed-in only) */}
          {user && (
            <div className="border-washi space-y-3 border-t pt-4">
              <p className="text-ink-muted text-[11px] font-semibold tracking-wider">
                {t.privacySectionTitle}
              </p>

              <div className="border-washi bg-washi-base flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-ink inline-flex items-center gap-1.5 text-xs font-semibold">
                    {communitySettings.isPublic ? (
                      <Globe className="h-3.5 w-3.5 text-[var(--tokiwa)]" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-[var(--kuchiba)]" />
                    )}
                    <span>{t.privacyToggleLabel}</span>
                  </p>
                  <p className="text-ink-soft mt-0.5 text-[11px]">
                    {communitySettings.isPublic
                      ? t.privacyToggleDesc
                      : t.privacyOffDesc}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={communitySettings.isPublic}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onToggleCommunityPublic(!communitySettings.isPublic);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                    communitySettings.isPublic
                      ? "bg-[var(--tokiwa)]"
                      : "bg-[var(--washi-line-strong)]"
                  }`}
                >
                  <span
                    className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform ${
                      communitySettings.isPublic ? "translate-x-[22px]" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>

              <div>
                <label className="text-ink-muted block text-[11px] font-medium">
                  {t.publicNicknameLabel}
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="text"
                    maxLength={24}
                    value={currentNickname}
                    onChange={(e) => setNicknameDraft(e.target.value)}
                    placeholder={user.name}
                    className="border-washi-strong bg-washi-base text-ink placeholder:text-ink-soft min-w-0 flex-1 rounded-xl border px-3 py-2 text-[16px] sm:text-xs focus:border-[var(--shuniku)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={
                      busy ||
                      !currentNickname.trim() ||
                      currentNickname.trim() === communitySettings.displayName
                    }
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onUpdatePublicNickname(currentNickname.trim());
                        setNicknameDraft(null);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="border-washi-strong bg-washi-card text-ink hover:border-[var(--shuniku)] hover:text-shuniku shrink-0 rounded-xl border px-3.5 py-2 text-xs font-medium transition disabled:opacity-45"
                  >
                    {t.publicNicknameSaveBtn}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Language & Appearance Preferences */}
          <div className="border-washi space-y-3 border-t pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider">
                <Globe className="h-3.5 w-3.5" />
                {t.langThemeSectionTitle}
              </span>
              <button
                type="button"
                onClick={onToggleTheme}
                className="border-washi-strong bg-washi-base text-ink inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition hover:border-[var(--shuniku)]"
              >
                {themeMode === "dark" ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-[#E2A354]" />
                    <span>{t.lightMode}</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-aizome" />
                    <span>{t.darkMode}</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {LOCALES.map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => onChangeLocale(loc.id)}
                  className={`rounded-lg border py-2 text-center text-xs font-semibold transition ${
                    locale === loc.id
                      ? "border-[var(--shuniku)] bg-shuniku text-[#FBF9F3]"
                      : "border-washi bg-washi-base text-ink-muted hover:text-ink"
                  }`}
                >
                  {loc.short}
                </button>
              ))}
            </div>
          </div>

          {/* Portable Backup */}
          <div className="border-washi space-y-2.5 border-t pt-4">
            <p className="text-ink-muted text-[11px] font-semibold tracking-wider">
              {t.backupSectionTitle}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await onExportBackup();
                  setStatusTone("success");
                  setStatusMsg(t.backupExportedMsg);
                  setBusy(false);
                }}
                className="border-washi-strong bg-washi-base text-ink inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition hover:bg-[var(--washi-tint)]"
              >
                <Download className="h-3.5 w-3.5" />
                {t.exportBackupBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="border-washi-strong bg-washi-base text-ink inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition hover:bg-[var(--washi-tint)]"
              >
                <Upload className="h-3.5 w-3.5" />
                {t.importBackupBtn}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImportChange}
              />
            </div>

            {statusMsg && (
              <p
                className={`rounded-lg px-3 py-2 text-xs ${
                  statusTone === "error"
                    ? "bg-shuniku-tint text-shuniku"
                    : "bg-[var(--tokiwa-tint)] text-[var(--tokiwa)]"
                }`}
              >
                {statusMsg}
              </p>
            )}
          </div>

          {/* Open Source / GitHub */}
          <div className="border-washi space-y-2 border-t pt-4">
            <p className="text-ink-muted text-[11px] font-semibold tracking-wider">
              {t.githubSectionTitle}
            </p>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="border-washi-strong bg-washi-base hover:bg-[var(--washi-tint)] group flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="border-washi bg-washi-card text-ink flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border">
                  <GitHubIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-ink truncate text-xs font-semibold">
                    noworneverev/japan-castles
                  </p>
                  <p className="text-ink-soft truncate text-[11px]">
                    {t.githubStarDesc}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="text-ink-soft group-hover:text-ink h-4 w-4 shrink-0 transition" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
