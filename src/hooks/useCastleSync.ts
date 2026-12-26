"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AuthUser,
  CheckInRecord,
  CommunitySettings,
  Locale,
  WishlistItem,
} from "@/types/castle";
import { CASTLE_BY_ID } from "@/data/castles";
import {
  clearPendingCheckIn,
  clearPendingWishlist,
  deleteUserCheckIn,
  exportJournalBackup,
  importJournalBackup,
  loadPendingSyncQueue,
  loadUserCheckIns,
  loadUserWishlist,
  markPendingCheckInDelete,
  markPendingCheckInUpsert,
  markPendingWishlistChange,
  mergeGuestIntoNamespace,
  saveUserCheckIn,
  syncLocalCheckInsSnapshot,
  syncLocalWishlistSnapshot,
  toggleUserWishlist,
  type JournalBackupPayload,
} from "@/lib/storage/castleStore";
import {
  isFirebaseConfigured,
  signInWithGoogleFirebase,
  signOutFirebase,
  subscribeFirebaseAuth,
} from "@/lib/firebase/client";
import {
  deleteCheckInFromFirestore,
  pullCheckInsFromFirestore,
  pullWishlistFromFirestore,
  pushCheckInToFirestore,
  subscribeCheckInsFromFirestore,
  subscribeWishlistFromFirestore,
  syncWishlistItemToFirestore,
} from "@/lib/firebase/firestoreSync";
import {
  loadCommunitySettings,
  publishPublicCheckIn,
  publishPublicProfile,
  removeAllPublicData,
  removePublicCheckIn,
  republishAllPublicData,
  saveCommunitySettings,
} from "@/lib/firebase/communitySync";
import {
  cleanupCastlePhotosInCloud,
  collectCloudPhotoIds,
  hasInlineDataUrlImages,
  isPhotoCloudConfigured,
  uploadCheckInImagesToCloud,
} from "@/lib/photos/photoClient";
import { MAX_BACKUP_FILE_BYTES } from "@/lib/security";
import { UI_COPY } from "@/lib/i18n/translations";
import { getCastleName } from "@/lib/i18n/castleText";

interface UseCastleSyncOptions {
  locale: Locale;
  showToast: (
    msg: string,
    action?: { label: string; onClick: () => void }
  ) => void;
}

export function useCastleSync({ locale, showToast }: UseCastleSyncOptions) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const firebaseReady = isFirebaseConfigured();
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [communitySettings, setCommunitySettings] = useState<CommunitySettings>(
    {
      isPublic: true,
      displayName: "",
    }
  );

  const [checkIns, setCheckIns] = useState<Record<number, CheckInRecord>>({});
  const [wishlist, setWishlist] = useState<Record<number, WishlistItem>>({});

  const checkInsRef = useRef<Record<number, CheckInRecord>>(checkIns);
  useEffect(() => {
    checkInsRef.current = checkIns;
  }, [checkIns]);

  const wishlistRef = useRef<Record<number, WishlistItem>>(wishlist);
  useEffect(() => {
    wishlistRef.current = wishlist;
  }, [wishlist]);

  const communitySettingsRef = useRef<CommunitySettings>(communitySettings);
  useEffect(() => {
    communitySettingsRef.current = communitySettings;
  }, [communitySettings]);

  const userRef = useRef<AuthUser | null>(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const localeRef = useRef<Locale>(locale);
  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  const showToastRef = useRef(showToast);
  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  const flushingRef = useRef(false);
  const storageNamespace = user?.id || "guest";

  useEffect(() => {
    const unsub = subscribeFirebaseAuth(
      (fbUser) => {
        setUser(fbUser);
      },
      (errCode) => {
        setSyncError(errCode);
        const copy = UI_COPY[localeRef.current];
        showToastRef.current(copy.authRedirectErrorToast);
      }
    );
    return () => unsub();
  }, []);

  /**
   * Flush any offline / failed check-in or wishlist operations back to Firestore
   * whenever network returns or app initializes, preventing offline stamp loss.
   */
  const flushPendingQueue = useCallback(async (namespace: string) => {
    if (
      !namespace ||
      namespace === "guest" ||
      !isFirebaseConfigured() ||
      flushingRef.current
    ) {
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;

    const queue = loadPendingSyncQueue(namespace);
    const upsertIds = Object.keys(queue.upsertCheckIns).map(Number);
    const deleteIds = Object.keys(queue.deleteCheckIns).map(Number);
    const upsertWishIds = Object.keys(queue.upsertWishlist).map(Number);
    const deleteWishIds = Object.keys(queue.deleteWishlist).map(Number);

    if (
      upsertIds.length === 0 &&
      deleteIds.length === 0 &&
      upsertWishIds.length === 0 &&
      deleteWishIds.length === 0
    ) {
      return;
    }

    flushingRef.current = true;
    try {
      const [localCheckIns, localWishlist] = await Promise.all([
        loadUserCheckIns(namespace),
        loadUserWishlist(namespace),
      ]);
      const cs = communitySettingsRef.current;
      const curUser = userRef.current;
      const pubName = cs.displayName || curUser?.name || "Traveler";
      let anyPublicChange = false;
      let anyFailure = false;

      for (const cid of upsertIds) {
        const rec = localCheckIns[cid];
        if (!rec) {
          clearPendingCheckIn(namespace, cid);
          continue;
        }
        const res = await pushCheckInToFirestore(namespace, rec);
        if (res.ok) {
          clearPendingCheckIn(namespace, cid);
          if (cs.isPublic) {
            await publishPublicCheckIn(namespace, pubName, curUser?.picture, rec);
            anyPublicChange = true;
          }
        } else {
          anyFailure = true;
          if (res.errorCode) setSyncError(res.errorCode);
        }
      }

      for (const cid of deleteIds) {
        const res = await deleteCheckInFromFirestore(namespace, cid);
        if (res.ok) {
          clearPendingCheckIn(namespace, cid);
          await removePublicCheckIn(namespace, cid).catch(() => {});
          anyPublicChange = true;
        } else {
          anyFailure = true;
          if (res.errorCode) setSyncError(res.errorCode);
        }
      }

      if (anyPublicChange && cs.isPublic) {
        await publishPublicProfile(
          namespace,
          pubName,
          curUser?.picture,
          checkInsRef.current
        ).catch(() => {});
      }

      for (const cid of upsertWishIds) {
        const item = localWishlist[cid];
        if (!item) {
          clearPendingWishlist(namespace, cid);
          continue;
        }
        const res = await syncWishlistItemToFirestore(namespace, cid, false, item);
        if (res.ok) clearPendingWishlist(namespace, cid);
        else anyFailure = true;
      }

      for (const cid of deleteWishIds) {
        const res = await syncWishlistItemToFirestore(namespace, cid, true);
        if (res.ok) clearPendingWishlist(namespace, cid);
        else anyFailure = true;
      }

      if (!anyFailure) {
        setSyncError(null);
      }
    } finally {
      flushingRef.current = false;
    }
  }, []);

  // Automatically flush offline pending sync queue whenever device comes back online
  useEffect(() => {
    if (storageNamespace === "guest") return;
    const onOnline = () => {
      flushPendingQueue(storageNamespace).catch(() => {});
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [storageNamespace, flushPendingQueue]);

  // Load local records & enable offline-safe bidirectional Cloud Firestore sync
  useEffect(() => {
    let active = true;
    let unsubCheckIns: (() => void) | null = null;
    let unsubWishlist: (() => void) | null = null;

    (async () => {
      setSyncError(null);
      let mergedGuestCheckInSet = new Set<number>();
      let mergedGuestWishlistSet = new Set<number>();
      if (storageNamespace !== "guest") {
        const mergedGuest = await mergeGuestIntoNamespace(storageNamespace);
        mergedGuestCheckInSet = new Set(mergedGuest.mergedCheckInIds);
        mergedGuestWishlistSet = new Set(mergedGuest.mergedWishlistIds);
      }
      const [localCheckIns, localWishlist] = await Promise.all([
        loadUserCheckIns(storageNamespace),
        loadUserWishlist(storageNamespace),
      ]);
      if (!active) return;
      checkInsRef.current = localCheckIns;
      wishlistRef.current = localWishlist;
      setCheckIns(localCheckIns);
      setWishlist(localWishlist);

      if (storageNamespace !== "guest" && isFirebaseConfigured()) {
        setSyncingCloud(true);
        const syncKey = `meijo_last_sync_${storageNamespace}`;
        let lastSyncAt: string | null = null;
        try {
          lastSyncAt = window.localStorage.getItem(syncKey);
        } catch {}

        try {
          const [remoteCheckInsRes, remoteWishlistRes, loadedCommunitySettings] =
            await Promise.all([
              pullCheckInsFromFirestore(storageNamespace),
              pullWishlistFromFirestore(storageNamespace),
              loadCommunitySettings(
                storageNamespace,
                userRef.current?.name || "Traveler"
              ),
            ]);
          if (!active) return;

          setCommunitySettings(loadedCommunitySettings);
          communitySettingsRef.current = loadedCommunitySettings;

          if (remoteCheckInsRes.errorCode || remoteWishlistRes.errorCode) {
            setSyncError(
              remoteCheckInsRes.errorCode ||
                remoteWishlistRes.errorCode ||
                "sync-error"
            );
            return;
          }

          const pendingQueue = loadPendingSyncQueue(storageNamespace);
          let reconciledCheckIns = localCheckIns;
          const newlyPushedCheckIns: CheckInRecord[] = [];

          if (remoteCheckInsRes.data) {
            const merged: Record<number, CheckInRecord> = {};
            const remoteById = new Map(
              remoteCheckInsRes.data.map((r) => [r.castleId, r])
            );

            for (const rec of remoteCheckInsRes.data) {
              // Respect any pending offline deletion before letting cloud resurrect it
              if (pendingQueue.deleteCheckIns[rec.castleId]) {
                const delRes = await deleteCheckInFromFirestore(
                  storageNamespace,
                  rec.castleId
                );
                if (delRes.ok) {
                  clearPendingCheckIn(storageNamespace, rec.castleId);
                  await removePublicCheckIn(storageNamespace, rec.castleId).catch(
                    () => {}
                  );
                }
                continue;
              }
              merged[rec.castleId] = rec;
            }

            for (const rec of Object.values(localCheckIns)) {
              if (pendingQueue.deleteCheckIns[rec.castleId]) continue;
              const r = remoteById.get(rec.castleId);
              const isPendingUpsert = Boolean(
                pendingQueue.upsertCheckIns[rec.castleId]
              );
              if (r) {
                if (rec.updatedAt > r.updatedAt) {
                  merged[rec.castleId] = rec;
                  const res = await pushCheckInToFirestore(storageNamespace, rec);
                  if (res.ok) {
                    clearPendingCheckIn(storageNamespace, rec.castleId);
                    newlyPushedCheckIns.push(rec);
                  } else {
                    markPendingCheckInUpsert(
                      storageNamespace,
                      rec.castleId,
                      rec.updatedAt
                    );
                    if (res.errorCode) setSyncError(res.errorCode);
                  }
                } else if (isPendingUpsert) {
                  clearPendingCheckIn(storageNamespace, rec.castleId);
                }
              } else if (
                isPendingUpsert ||
                !lastSyncAt ||
                mergedGuestCheckInSet.has(rec.castleId) ||
                rec.updatedAt > lastSyncAt
              ) {
                merged[rec.castleId] = rec;
                const res = await pushCheckInToFirestore(storageNamespace, rec);
                if (res.ok) {
                  clearPendingCheckIn(storageNamespace, rec.castleId);
                  newlyPushedCheckIns.push(rec);
                } else {
                  markPendingCheckInUpsert(
                    storageNamespace,
                    rec.castleId,
                    rec.updatedAt
                  );
                  if (res.errorCode) setSyncError(res.errorCode);
                }
              }
            }

            reconciledCheckIns = merged;
            await syncLocalCheckInsSnapshot(
              Object.values(merged),
              storageNamespace
            );
            checkInsRef.current = merged;
            if (active) setCheckIns(merged);
          }

          if (loadedCommunitySettings.isPublic) {
            const coverBackfillKey = `meijo_pub_rich_sync_v3_${storageNamespace}`;
            let needsCoverBackfill = false;
            try {
              needsCoverBackfill =
                window.localStorage.getItem(coverBackfillKey) !== "1";
            } catch {}

            const toPublishMap = new Map<number, CheckInRecord>();
            for (const rec of newlyPushedCheckIns) {
              toPublishMap.set(rec.castleId, rec);
            }
            if (needsCoverBackfill) {
              for (const rec of Object.values(reconciledCheckIns)) {
                if (
                  (rec.photos && rec.photos.length > 0) ||
                  (rec.gojoin && rec.gojoin.length > 0) ||
                  Boolean(rec.stampPhotoUrl)
                ) {
                  toPublishMap.set(rec.castleId, rec);
                }
              }
            }

            if (toPublishMap.size > 0) {
              (async () => {
                let allRichOk = true;
                for (const rec of toPublishMap.values()) {
                  if (!active) return;
                  const res = await publishPublicCheckIn(
                    storageNamespace,
                    loadedCommunitySettings.displayName,
                    userRef.current?.picture,
                    rec
                  );
                  if (!res.ok || res.usedFallback) allRichOk = false;
                }
                if (allRichOk && needsCoverBackfill) {
                  try {
                    window.localStorage.setItem(coverBackfillKey, "1");
                  } catch {}
                }
              })().catch(() => {});
            } else if (needsCoverBackfill) {
              try {
                window.localStorage.setItem(coverBackfillKey, "1");
              } catch {}
            }

            if (
              newlyPushedCheckIns.length > 0 ||
              (!lastSyncAt && Object.keys(reconciledCheckIns).length > 0)
            ) {
              publishPublicProfile(
                storageNamespace,
                loadedCommunitySettings.displayName,
                userRef.current?.picture,
                reconciledCheckIns
              ).catch(() => {});
            }
          }

          // Background Base64 -> Cloudflare D1 photo migration when configured
          if (isPhotoCloudConfigured()) {
            const toMigrate = Object.values(reconciledCheckIns).filter((rec) =>
              hasInlineDataUrlImages(rec)
            );
            if (toMigrate.length > 0) {
              (async () => {
                for (const rec of toMigrate) {
                  if (!active) return;
                  const { record: migrated, uploadedCount } =
                    await uploadCheckInImagesToCloud(rec);
                  if (!active || uploadedCount === 0) continue;
                  if (
                    checkInsRef.current[rec.castleId]?.updatedAt !==
                    rec.updatedAt
                  ) {
                    continue;
                  }
                  await saveUserCheckIn(migrated, storageNamespace);
                  const nextMap = {
                    ...checkInsRef.current,
                    [migrated.castleId]: migrated,
                  };
                  checkInsRef.current = nextMap;
                  if (active) setCheckIns(nextMap);
                  await pushCheckInToFirestore(storageNamespace, migrated);
                  if (communitySettingsRef.current.isPublic) {
                    const pubName =
                      communitySettingsRef.current.displayName ||
                      userRef.current?.name ||
                      "Traveler";
                    await publishPublicCheckIn(
                      storageNamespace,
                      pubName,
                      userRef.current?.picture,
                      migrated
                    );
                  }
                }
              })().catch(() => {});
            }
          }

          if (remoteWishlistRes.data) {
            const mergedW: Record<number, WishlistItem> = {};
            const remoteWIds = new Set(
              remoteWishlistRes.data.map((w) => w.castleId)
            );
            for (const w of remoteWishlistRes.data) {
              if (pendingQueue.deleteWishlist[w.castleId]) {
                const delRes = await syncWishlistItemToFirestore(
                  storageNamespace,
                  w.castleId,
                  true
                );
                if (delRes.ok) clearPendingWishlist(storageNamespace, w.castleId);
                continue;
              }
              mergedW[w.castleId] = w;
            }
            for (const w of Object.values(localWishlist)) {
              if (pendingQueue.deleteWishlist[w.castleId]) continue;
              if (
                !remoteWIds.has(w.castleId) &&
                (pendingQueue.upsertWishlist[w.castleId] ||
                  !lastSyncAt ||
                  mergedGuestWishlistSet.has(w.castleId))
              ) {
                mergedW[w.castleId] = w;
                const res = await syncWishlistItemToFirestore(
                  storageNamespace,
                  w.castleId,
                  false,
                  w
                );
                if (res.ok) clearPendingWishlist(storageNamespace, w.castleId);
              }
            }
            await syncLocalWishlistSnapshot(
              Object.values(mergedW),
              storageNamespace
            );
            wishlistRef.current = mergedW;
            if (active) setWishlist(mergedW);
          }

          try {
            window.localStorage.setItem(syncKey, new Date().toISOString());
          } catch {}

          if (!active) return;

          // Real-time cross-device listeners that NEVER wipe pending offline edits or resurrect pending deletes!
          unsubCheckIns = subscribeCheckInsFromFirestore(
            storageNamespace,
            (records) => {
              if (!active) return;
              const q = loadPendingSyncQueue(storageNamespace);
              const prevLocal = checkInsRef.current;
              const nextMap: Record<number, CheckInRecord> = {};

              for (const rec of records) {
                if (q.deleteCheckIns[rec.castleId]) continue;
                nextMap[rec.castleId] = rec;
              }

              // Protect every pending local upsert that hasn't landed on server yet
              for (const cidStr of Object.keys(q.upsertCheckIns)) {
                const cid = Number(cidStr);
                const localRec = prevLocal[cid];
                const cloudRec = nextMap[cid];
                if (
                  localRec &&
                  (!cloudRec || localRec.updatedAt > cloudRec.updatedAt)
                ) {
                  nextMap[cid] = localRec;
                } else if (
                  cloudRec &&
                  (!localRec || cloudRec.updatedAt >= localRec.updatedAt)
                ) {
                  clearPendingCheckIn(storageNamespace, cid);
                }
              }

              checkInsRef.current = nextMap;
              setCheckIns(nextMap);
              if (
                Object.keys(loadPendingSyncQueue(storageNamespace).upsertCheckIns)
                  .length === 0
              ) {
                setSyncError(null);
              }
              syncLocalCheckInsSnapshot(
                Object.values(nextMap),
                storageNamespace
              ).catch(() => {});
              try {
                window.localStorage.setItem(syncKey, new Date().toISOString());
              } catch {}
            },
            (errCode) => {
              if (active) setSyncError(errCode);
            }
          );

          unsubWishlist = subscribeWishlistFromFirestore(
            storageNamespace,
            (items) => {
              if (!active) return;
              const q = loadPendingSyncQueue(storageNamespace);
              const prevW = wishlistRef.current;
              const nextMap: Record<number, WishlistItem> = {};
              for (const w of items) {
                if (q.deleteWishlist[w.castleId]) continue;
                nextMap[w.castleId] = w;
              }
              for (const cidStr of Object.keys(q.upsertWishlist)) {
                const cid = Number(cidStr);
                if (prevW[cid] && !nextMap[cid]) {
                  nextMap[cid] = prevW[cid];
                }
              }
              wishlistRef.current = nextMap;
              setWishlist(nextMap);
              syncLocalWishlistSnapshot(
                Object.values(nextMap),
                storageNamespace
              ).catch(() => {});
              try {
                window.localStorage.setItem(syncKey, new Date().toISOString());
              } catch {}
            },
            (errCode) => {
              if (active) setSyncError(errCode);
            }
          );
        } finally {
          if (active) setSyncingCloud(false);
        }
      }
    })();

    return () => {
      active = false;
      unsubCheckIns?.();
      unsubWishlist?.();
    };
  }, [storageNamespace]);

  const handleSaveCheckIn = useCallback(
    async (record: CheckInRecord, silentToast = false) => {
      await saveUserCheckIn(record, storageNamespace);
      markPendingCheckInUpsert(
        storageNamespace,
        record.castleId,
        record.updatedAt
      );
      const nextAll = { ...checkInsRef.current, [record.castleId]: record };
      checkInsRef.current = nextAll;
      setCheckIns(nextAll);

      if (storageNamespace !== "guest" && isFirebaseConfigured()) {
        (async () => {
          let recordToSync = record;
          if (isPhotoCloudConfigured()) {
            const { record: cloudRecord, uploadedCount } =
              await uploadCheckInImagesToCloud(record);
            recordToSync = cloudRecord;
            if (
              uploadedCount > 0 &&
              checkInsRef.current[record.castleId]?.updatedAt ===
                record.updatedAt
            ) {
              await saveUserCheckIn(cloudRecord, storageNamespace);
              const upgradedAll = {
                ...checkInsRef.current,
                [cloudRecord.castleId]: cloudRecord,
              };
              checkInsRef.current = upgradedAll;
              setCheckIns(upgradedAll);
            }
            cleanupCastlePhotosInCloud(
              record.castleId,
              collectCloudPhotoIds(recordToSync)
            ).catch(() => {});
          }

          const pushRes = await pushCheckInToFirestore(
            storageNamespace,
            recordToSync
          );
          if (pushRes.ok) {
            clearPendingCheckIn(storageNamespace, record.castleId);
            setSyncError(null);
          } else if (pushRes.errorCode) {
            setSyncError(pushRes.errorCode);
          }

          const cs = communitySettingsRef.current;
          const curUser = userRef.current;
          if (cs.isPublic) {
            const pubName = cs.displayName || curUser?.name || "Traveler";
            const pubRes = await publishPublicCheckIn(
              storageNamespace,
              pubName,
              curUser?.picture,
              recordToSync
            );
            if (!pubRes.ok && pubRes.errorCode) setSyncError(pubRes.errorCode);

            const profRes = await publishPublicProfile(
              storageNamespace,
              pubName,
              curUser?.picture,
              checkInsRef.current
            );
            if (!profRes.ok && profRes.errorCode) setSyncError(profRes.errorCode);
          }
        })().catch(() => {});
      }

      if (!silentToast) {
        const copy = UI_COPY[localeRef.current];
        const c = CASTLE_BY_ID.get(record.castleId);
        if (c) {
          showToastRef.current(
            copy.toastSaved(c.code, getCastleName(c, localeRef.current))
          );
        }
      }
    },
    [storageNamespace]
  );

  const handleDeleteCheckIn = useCallback(
    async (castleId: number) => {
      const previousRecord = checkInsRef.current[castleId];
      await deleteUserCheckIn(castleId, storageNamespace);
      markPendingCheckInDelete(storageNamespace, castleId);
      const nextAll = { ...checkInsRef.current };
      delete nextAll[castleId];
      checkInsRef.current = nextAll;
      setCheckIns(nextAll);

      if (storageNamespace !== "guest" && isFirebaseConfigured()) {
        if (isPhotoCloudConfigured()) {
          cleanupCastlePhotosInCloud(castleId, []).catch(() => {});
        }
        deleteCheckInFromFirestore(storageNamespace, castleId).then((res) => {
          if (res.ok) {
            clearPendingCheckIn(storageNamespace, castleId);
            setSyncError(null);
          } else if (res.errorCode) {
            setSyncError(res.errorCode);
          }
        });
        removePublicCheckIn(storageNamespace, castleId).catch(() => {});
        const cs = communitySettingsRef.current;
        const curUser = userRef.current;
        if (cs.isPublic) {
          const pubName = cs.displayName || curUser?.name || "Traveler";
          publishPublicProfile(
            storageNamespace,
            pubName,
            curUser?.picture,
            nextAll
          ).catch(() => {});
        }
      }

      const copy = UI_COPY[localeRef.current];
      if (previousRecord) {
        showToastRef.current(copy.toastRevoked, {
          label: copy.undoBtn,
          onClick: () => {
            const restored: CheckInRecord = {
              ...previousRecord,
              updatedAt: new Date().toISOString(),
            };
            handleSaveCheckIn(restored, true).then(() => {
              showToastRef.current(copy.toastRestored);
            });
          },
        });
      } else {
        showToastRef.current(copy.toastRevoked);
      }
    },
    [storageNamespace, handleSaveCheckIn]
  );

  const handleToggleWishlist = useCallback(
    async (castleId: number) => {
      const exists = Boolean(wishlistRef.current[castleId]);
      await toggleUserWishlist(castleId, exists, storageNamespace);
      markPendingWishlistChange(storageNamespace, castleId, exists);
      const newItem: WishlistItem = {
        castleId,
        addedAt: new Date().toISOString().slice(0, 10),
      };
      const next = { ...wishlistRef.current };
      if (exists) delete next[castleId];
      else next[castleId] = newItem;
      wishlistRef.current = next;
      setWishlist(next);

      if (storageNamespace !== "guest" && isFirebaseConfigured()) {
        syncWishlistItemToFirestore(
          storageNamespace,
          castleId,
          exists,
          newItem
        ).then((res) => {
          if (res.ok) {
            clearPendingWishlist(storageNamespace, castleId);
            setSyncError(null);
          } else if (res.errorCode) {
            setSyncError(res.errorCode);
          }
        });
      }
      const copy = UI_COPY[localeRef.current];
      showToastRef.current(exists ? copy.toastWishRemoved : copy.toastWishAdded);
    },
    [storageNamespace]
  );

  const handleGoogleSignIn = useCallback(async () => {
    const signedIn = await signInWithGoogleFirebase();
    if (signedIn) {
      setUser(signedIn);
      showToastRef.current(UI_COPY[localeRef.current].toastSignedIn);
      return true;
    }
    return false;
  }, []);

  const handleLogout = useCallback(async () => {
    await signOutFirebase();
    setUser(null);
    showToastRef.current(UI_COPY[localeRef.current].toastSignedOut);
  }, []);

  const handleToggleCommunityPublic = useCallback(
    async (nextPublic: boolean) => {
      const curUser = userRef.current;
      if (!curUser) return;
      const nextSettings: CommunitySettings = {
        isPublic: nextPublic,
        displayName:
          communitySettingsRef.current.displayName || curUser.name || "Traveler",
      };
      setCommunitySettings(nextSettings);
      communitySettingsRef.current = nextSettings;
      await saveCommunitySettings(curUser.id, nextSettings);
      const copy = UI_COPY[localeRef.current];
      if (nextPublic) {
        await republishAllPublicData(
          curUser.id,
          nextSettings.displayName,
          curUser.picture,
          checkInsRef.current
        );
        showToastRef.current(copy.toastPrivacyPublic);
      } else {
        await removeAllPublicData(
          curUser.id,
          Object.keys(checkInsRef.current).map(Number)
        );
        showToastRef.current(copy.toastPrivacyPrivate);
      }
    },
    []
  );

  const handleUpdatePublicNickname = useCallback(async (nextName: string) => {
    const curUser = userRef.current;
    if (!curUser) return;
    const trimmed = nextName.trim();
    if (!trimmed) return;
    const nextSettings: CommunitySettings = {
      ...communitySettingsRef.current,
      displayName: trimmed,
    };
    setCommunitySettings(nextSettings);
    communitySettingsRef.current = nextSettings;
    await saveCommunitySettings(curUser.id, nextSettings);
    if (nextSettings.isPublic) {
      await republishAllPublicData(
        curUser.id,
        trimmed,
        curUser.picture,
        checkInsRef.current
      );
    }
    showToastRef.current(UI_COPY[localeRef.current].toastNicknameUpdated);
  }, []);

  const handleExportBackup = useCallback(async () => {
    const payload = await exportJournalBackup(storageNamespace);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `meijo-techo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, [storageNamespace]);

  /**
   * Batched sequential backup import (batch size = 3) prevents mobile memory spikes
   * when restoring 100+ castles with photos, while honoring newer updatedAt records.
   */
  const handleImportBackup = useCallback(
    async (file: File, onProgress?: (done: number, total: number) => void) => {
      if (file.size > MAX_BACKUP_FILE_BYTES) {
        throw new Error("Backup file too large");
      }
      const text = await file.text();
      const parsed = JSON.parse(text) as JournalBackupPayload;
      if (parsed.app !== "meijo-techo") {
        throw new Error("Invalid backup file");
      }
      await importJournalBackup(parsed, storageNamespace);
      const [nextC, nextW] = await Promise.all([
        loadUserCheckIns(storageNamespace),
        loadUserWishlist(storageNamespace),
      ]);
      checkInsRef.current = nextC;
      wishlistRef.current = nextW;
      setCheckIns(nextC);
      setWishlist(nextW);

      if (storageNamespace !== "guest" && isFirebaseConfigured()) {
        const recs = Object.values(nextC);
        const wishes = Object.values(nextW);
        const totalOps = recs.length + wishes.length;
        let completed = 0;
        const BATCH_SIZE = 3;

        for (let i = 0; i < recs.length; i += BATCH_SIZE) {
          const slice = recs.slice(i, i + BATCH_SIZE);
          await Promise.all(
            slice.map(async (rec) => {
              const res = await pushCheckInToFirestore(storageNamespace, rec);
              if (!res.ok) {
                markPendingCheckInUpsert(
                  storageNamespace,
                  rec.castleId,
                  rec.updatedAt
                );
              }
            })
          );
          completed += slice.length;
          onProgress?.(completed, totalOps);
        }

        for (let i = 0; i < wishes.length; i += 6) {
          const slice = wishes.slice(i, i + 6);
          await Promise.all(
            slice.map((w) =>
              syncWishlistItemToFirestore(storageNamespace, w.castleId, false, w)
            )
          );
          completed += slice.length;
          onProgress?.(completed, totalOps);
        }

        const cs = communitySettingsRef.current;
        const curUser = userRef.current;
        if (cs.isPublic) {
          await republishAllPublicData(
            storageNamespace,
            cs.displayName || curUser?.name || "Traveler",
            curUser?.picture,
            nextC
          );
        }
      }
      showToastRef.current(UI_COPY[localeRef.current].backupImportedMsg);
    },
    [storageNamespace]
  );

  return {
    user,
    firebaseReady,
    syncingCloud,
    syncError,
    communitySettings,
    checkIns,
    wishlist,
    handleSaveCheckIn,
    handleDeleteCheckIn,
    handleToggleWishlist,
    handleGoogleSignIn,
    handleLogout,
    handleToggleCommunityPublic,
    handleUpdatePublicNickname,
    handleExportBackup,
    handleImportBackup,
  };
}
