import {
  claimAnonymousPrayerAdjustments, defaultPrayerAdjustmentPreferences, defaultPrayerOffsets,
  mergePrayerAdjustmentPreferences, prayerAdjustmentMessage, prayerAdjustmentPreferencesEqual, prayerAdjustmentSyncMessage,
  readAnonymousPrayerAdjustmentClaim, readPrayerAdjustmentPreferences, resetPrayerLocationAdjustments,
  setPrayerAdjustmentOffset, setPrayerAdjustmentOffsets, validatePrayerAdjustmentPreferences, validatePrayerOffsets, writePrayerAdjustmentPreferences,
} from "../../../../lib/prayerAdjustmentPreferences.js";

export function getSharedPrayerAdjustmentSession(create) {
  // Keep the singleton in the browser realm only. A module-level singleton
  // would be shared by server renders for unrelated requests.
  if (typeof window === "undefined") return create();
  const key = Symbol.for("alansar.prayer-adjustment-session");
  window[key] ||= create();
  return window[key];
}

export class PrayerAdjustmentSession {
  constructor({ storage = null, syncRemote = async () => { throw new Error("offline"); }, validateOffsets = () => true, language = "en" } = {}) {
    this.storage = storage;
    this.syncRemote = syncRemote;
    this.validateOffsets = validateOffsets;
    this.language = language;
    this.uid = null;
    this.preferences = defaultPrayerAdjustmentPreferences();
    this.ready = false;
    this.syncStatus = "local";
    this.listeners = new Set();
    this.pendingSync = null;
    this.syncing = false;
    this.generation = 0;
  }

  snapshot() {
    return { uid: this.uid, preferences: this.preferences, ready: this.ready, syncStatus: this.syncStatus,
      message: prayerAdjustmentSyncMessage(this.syncStatus, this.language) };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  publish() {
    const value = this.snapshot();
    for (const listener of this.listeners) listener(value);
  }

  setLanguage(language) {
    this.language = language === "kn" ? "kn" : "en";
    this.publish();
  }

  setValidator(validateOffsets) {
    this.validateOffsets = validateOffsets;
  }

  deactivate() {
    this.generation += 1;
    this.uid = null;
    this.preferences = defaultPrayerAdjustmentPreferences();
    this.ready = false;
    this.syncStatus = "local";
    this.pendingSync = null;
    this.publish();
  }

  activate(uid, remoteValue = null) {
    const scopeChanged = this.uid !== uid;
    if (scopeChanged) {
      this.generation += 1;
      this.pendingSync = null;
      this.uid = uid || null;
    }
    const generation = this.generation;
    const wasReady = this.ready;
    const previousPreferences = this.preferences;
    const local = readPrayerAdjustmentPreferences(this.uid, this.storage);
    let merged;
    let hasRemote = false;

    if (!this.uid) {
      merged = local;
      this.syncStatus = "local";
    } else {
      const remote = validatePrayerAdjustmentPreferences(remoteValue);
      hasRemote = Boolean(remote && Object.keys(remote.locations).length > 0);
      const claim = readAnonymousPrayerAdjustmentClaim(this.storage);
      if (!claim) {
        const anonymous = readPrayerAdjustmentPreferences(null, this.storage);
        merged = hasRemote
          ? mergePrayerAdjustmentPreferences(remote, local)
          : mergePrayerAdjustmentPreferences(local, anonymous);
        claimAnonymousPrayerAdjustments(this.uid, this.storage);
      } else {
        // Anonymous preferences are claimed once and are never re-imported
        // after sign-out or into another account on a shared device.
        merged = mergePrayerAdjustmentPreferences(remote, local);
      }
      this.syncStatus = "synced";
    }

    if (wasReady && !scopeChanged && prayerAdjustmentPreferencesEqual(merged, previousPreferences)) return;

    this.preferences = merged;
    this.ready = true;
    writePrayerAdjustmentPreferences(merged, this.uid, this.storage);
    this.publish();

    if (this.uid && (!hasRemote ? Object.keys(merged.locations).length > 0
      : !prayerAdjustmentPreferencesEqual(merged, remoteValue))) {
      this.enqueueSync(this.uid, merged, generation);
    }
  }

  reloadLocal() {
    if (!this.ready) return;
    const local = readPrayerAdjustmentPreferences(this.uid, this.storage);
    const merged = mergePrayerAdjustmentPreferences(this.preferences, local);
    if (!prayerAdjustmentPreferencesEqual(merged, this.preferences)) {
      this.preferences = merged;
      this.publish();
    }
  }

  setOffset(locationKey, prayerName, value) {
    if (!this.ready) return { ok: false, code: "timingsUnavailable", message: prayerAdjustmentMessage("timingsUnavailable", this.language) };
    if (!Number.isInteger(value) || value < -15 || value > 15) {
      return { ok: false, code: "invalidOffset", message: prayerAdjustmentMessage("invalidOffset", this.language) };
    }
    if (!validatePrayerOffsets({ ...defaultPrayerOffsets(), [prayerName]: value }) || !Object.hasOwn(defaultPrayerOffsets(), prayerName)) {
      return { ok: false, code: "invalidPrayer", message: prayerAdjustmentMessage("invalidPrayer", this.language) };
    }
    const current = this.preferences.locations[locationKey]?.offsetsMinutes || defaultPrayerOffsets();
    const offsets = { ...current, [prayerName]: value };
    return this.setOffsets(locationKey, offsets);
  }

  setOffsets(locationKey, offsets) {
    if (!this.ready) return { ok: false, code: "timingsUnavailable", message: prayerAdjustmentMessage("timingsUnavailable", this.language) };
    const validOffsets = validatePrayerOffsets(offsets);
    if (!validOffsets) return { ok: false, code: "invalidOffset", message: prayerAdjustmentMessage("invalidOffset", this.language) };
    if (!this.validateOffsets(locationKey, validOffsets)) {
      return { ok: false, code: "invalidChronology", message: prayerAdjustmentMessage("invalidChronology", this.language) };
    }
    this.preferences = setPrayerAdjustmentOffsets(this.preferences, locationKey, validOffsets);
    return this.commitLocal();
  }

  resetLocation(locationKey) {
    if (!this.ready) return { ok: false, code: "timingsUnavailable", message: prayerAdjustmentMessage("timingsUnavailable", this.language) };
    const offsets = defaultPrayerOffsets();
    if (!this.validateOffsets(locationKey, offsets)) {
      return { ok: false, code: "invalidChronology", message: prayerAdjustmentMessage("invalidChronology", this.language) };
    }
    this.preferences = resetPrayerLocationAdjustments(this.preferences, locationKey);
    return this.commitLocal();
  }

  commitLocal() {
    writePrayerAdjustmentPreferences(this.preferences, this.uid, this.storage);
    this.syncStatus = this.uid ? "syncing" : "local";
    this.publish();
    if (this.uid) this.enqueueSync(this.uid, this.preferences, this.generation);
    return { ok: true, preferences: this.preferences, message: prayerAdjustmentSyncMessage(this.syncStatus, this.language) };
  }

  enqueueSync(uid, preferences, generation = this.generation) {
    this.pendingSync = { uid, preferences, generation };
    this.syncStatus = "syncing";
    this.publish();
    void this.drainSyncQueue();
  }

  async drainSyncQueue() {
    if (this.syncing) return;
    this.syncing = true;
    try {
      while (this.pendingSync) {
        const job = this.pendingSync;
        this.pendingSync = null;
        let remote;
        try { remote = await this.syncRemote(job.uid, job.preferences); }
        catch {
          if (this.uid === job.uid && this.generation === job.generation) {
            const retryWasRequested = Boolean(this.pendingSync);
            this.pendingSync = { uid: job.uid, preferences: this.preferences, generation: job.generation };
            this.syncStatus = "pending";
            this.publish();
            if (retryWasRequested) continue;
            break;
          }
          continue;
        }

        const local = this.uid === job.uid && this.generation === job.generation
          ? this.preferences : readPrayerAdjustmentPreferences(job.uid, this.storage);
        const merged = mergePrayerAdjustmentPreferences(remote, local);
        writePrayerAdjustmentPreferences(merged, job.uid, this.storage);
        if (this.uid === job.uid && this.generation === job.generation) {
          this.preferences = merged;
          this.syncStatus = "synced";
          this.publish();
        }
        if (!prayerAdjustmentPreferencesEqual(merged, remote)) {
          this.pendingSync = { uid: job.uid, preferences: merged, generation: job.generation };
        } else if (this.pendingSync?.uid === job.uid) {
          const latest = mergePrayerAdjustmentPreferences(merged, this.pendingSync.preferences);
          this.pendingSync = prayerAdjustmentPreferencesEqual(latest, merged)
            ? null : { ...this.pendingSync, preferences: latest };
        }
      }
    } finally {
      this.syncing = false;
    }
  }

  retrySync() {
    if (!this.uid || !this.ready) return;
    const remote = this.pendingSync?.uid === this.uid ? this.pendingSync.preferences : this.preferences;
    this.enqueueSync(this.uid, remote, this.generation);
  }
}
