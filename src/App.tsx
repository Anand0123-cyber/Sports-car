import { useCallback, useEffect, useRef, useState } from 'react';
import { ApexGameEngine } from './game/engine';
import { createFreshGuestSave, DEFAULT_SAVE, loadSave, writeSave } from './game/storage';
import {
  CAR_SPECS,
  CarCustomization,
  CarId,
  CarUpgrades,
  ControlInput,
  DRIVER_SPECS,
  DriverId,
  FinishSummary,
  GameMode,
  GarageCameraPreset,
  HudSnapshot,
  PAINT_SWATCHES,
  SaveData,
  TrackId,
  UPGRADE_COSTS,
} from './game/types';
import { HomeFrontPage } from './components/HomeFrontPage';
import { GarageModal } from './components/GarageModal';
import { DriverSelectModal } from './components/DriverSelectModal';
import { StoreModal, StoreOffer, StoreTab } from './components/StoreModal';
import { SettingsModal } from './components/SettingsModal';
import { AudioSettingsModal } from './components/AudioSettingsModal';
import { Hud } from './components/Hud';
import { FinishModal } from './components/FinishModal';
import { LoadingScreen } from './components/LoadingScreen';
import { CareerLevelsModal } from './components/CareerLevelsModal';
import { initMonetizationBridge } from './game/monetization';
import { audioManager } from './utils/AudioManager.js';
import { CustomTreePackInfo } from './game/foliage';
import { CustomBuildingPackInfo } from './game/buildings';
import { UnlockCodeResult, parseAndValidateUnlockCode } from './game/payments';
import { MultiplayerLobbyModal } from './components/MultiplayerLobbyModal';
import { MultiplayerResultsModal } from './components/MultiplayerResultsModal';
import {
  buildMultiplayerLeaderboard,
  generateRoomCode,
  getMultiplayerRewardCoins,
  MultiplayerConnectionStatus,
  MultiplayerPlayerPresence,
  MultiplayerRole,
  MultiplayerSession,
  PlayerFinishPayload,
  RaceStartPayload,
  savePlayerName,
} from './game/multiplayer';
import { INITIAL_VOICE_STATE, VoiceChatManager, VoiceStateSnapshot } from './game/voiceChat';

initMonetizationBridge();

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ApexGameEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSave());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [finishSummary, setFinishSummary] = useState<FinishSummary | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [showLoading, setShowLoading] = useState(true);
  const [modelStatus, setModelStatus] = useState<{
    loading: boolean;
    progress: number;
    error: string | null;
    modelName: string;
  }>({ loading: true, progress: 0, error: null, modelName: 'Bugatti EB110 SS' });

  const [storeOpen, setStoreOpen] = useState(false);
  const [storeTab, setStoreTab] = useState<StoreTab>('featured');
  const [garageOpen, setGarageOpen] = useState(false);
  const [driversOpen, setDriversOpen] = useState(false);
  const [careerOpen, setCareerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [audioMixerOpen, setAudioMixerOpen] = useState(false);
  const [customTreePack, setCustomTreePack] = useState<CustomTreePackInfo | null>(null);
  const [customBuildingPack, setCustomBuildingPack] = useState<CustomBuildingPackInfo | null>(null);
  const [rewardToast, setRewardToast] = useState<{ text: string; tone: 'reward' | 'error' } | null>(null);
  const rewardToastTimerRef = useRef<number | null>(null);

  // Real-time online multiplayer state (Supabase Realtime Broadcast + Presence)
  const mpSessionRef = useRef<MultiplayerSession | null>(null);
  const mpSessionIdRef = useRef<string>(
    `${saveRef.current.playerId}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
  );
  const mpPlayersRef = useRef<MultiplayerPlayerPresence[]>([]);
  const mpNameRef = useRef<string>(saveRef.current.playerName);
  const [mpLobbyOpen, setMpLobbyOpen] = useState(false);
  const [mpResultsOpen, setMpResultsOpen] = useState(false);
  const [mpActive, setMpActive] = useState(false);
  const [mpRole, setMpRole] = useState<MultiplayerRole | null>(null);
  const [mpRoomCode, setMpRoomCode] = useState('');
  const [mpStatus, setMpStatus] = useState<MultiplayerConnectionStatus>('idle');
  const [mpStatusMessage, setMpStatusMessage] = useState('');
  const [mpPlayers, setMpPlayers] = useState<MultiplayerPlayerPresence[]>([]);
  const [mpTrackId, setMpTrackId] = useState<TrackId>(saveRef.current.selectedTrack);
  const [mpLaps, setMpLaps] = useState<number>(3);
  const [mpPlayerName, setMpPlayerName] = useState<string>(mpNameRef.current);
  const [mpFinishRecords, setMpFinishRecords] = useState<Record<string, PlayerFinishPayload>>({});
  const mpFinishRecordsRef = useRef<Record<string, PlayerFinishPayload>>({});
  const [mpLocalRewardCoins, setMpLocalRewardCoins] = useState(0);
  const voiceManagerRef = useRef<VoiceChatManager | null>(null);
  const [voiceState, setVoiceState] = useState<VoiceStateSnapshot>(INITIAL_VOICE_STATE);
  mpPlayersRef.current = mpPlayers;
  mpNameRef.current = mpPlayerName;
  mpFinishRecordsRef.current = mpFinishRecords;

  const stopVoiceChat = useCallback(() => {
    const vm = voiceManagerRef.current;
    voiceManagerRef.current = null;
    if (vm) {
      vm.destroy();
    }
    setVoiceState(INITIAL_VOICE_STATE);
  }, []);

  const attachVoiceChatToSession = useCallback(
    (session: MultiplayerSession) => {
      stopVoiceChat();
      const vm = new VoiceChatManager(mpSessionIdRef.current, session, (nextState) => {
        setVoiceState(nextState);
      });
      const current = saveRef.current;
      vm.setOutputVolume(current.muted || current.uiVoiceMuted ? 0 : current.volume * current.uiVoiceVolume);
      voiceManagerRef.current = vm;
      if (mpPlayersRef.current.length > 0) {
        vm.syncPeers(mpPlayersRef.current.map((p) => p.playerId));
      }
      return vm;
    },
    [stopVoiceChat]
  );

  // Sync WebRTC remote voice playback level with Master & UI/Voice mixer settings
  useEffect(() => {
    const effectiveVoiceVol = save.muted || save.uiVoiceMuted ? 0 : save.volume * save.uiVoiceVolume;
    voiceManagerRef.current?.setOutputVolume(effectiveVoiceVol);
  }, [save.muted, save.uiVoiceMuted, save.uiVoiceVolume, save.volume]);

  // Automatically duck engine/car SFX (~30%) when any remote friend speaks over WebRTC
  const anyRemoteSpeaking = Object.entries(voiceState.remoteSpeaking).some(
    ([peerId, speaking]) =>
      speaking && peerId !== mpSessionIdRef.current && !voiceState.mutedPeers[peerId]
  );
  useEffect(() => {
    audioManager.setVoiceDucking(mpActive && anyRemoteSpeaking);
    return () => {
      if (!anyRemoteSpeaking) {
        audioManager.setVoiceDucking(false);
      }
    };
  }, [anyRemoteSpeaking, mpActive]);

  useEffect(() => {
    return () => {
      if (rewardToastTimerRef.current !== null) {
        window.clearTimeout(rewardToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouch(mq.matches || navigator.maxTouchPoints > 0);
    const handler = (e: MediaQueryListEvent) => setIsTouch(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Audio stays strictly silent and suspended on Main Menu/Garage/Countdown;
  // it initializes & resumes only when the player starts driving after the countdown.

  const persistSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      writeSave(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const initial = saveRef.current;
    try {
      const engine = new ApexGameEngine(
        mount,
        {
          onHudUpdate: (snapshot) => {
            setHud(snapshot);
          },
          onFinish: (rawSummary) => {
            const prev = saveRef.current;
            const trackId = prev.selectedTrack;
            let newBest = false;
            let unlockedCarName: string | null = null;
            const nextUnlocked = new Set<CarId>(prev.unlockedCars);
            const nextBestTimes = { ...prev.bestTimesMs };
            let nextBestHighway = prev.bestHighwayScore;
            let nextWins = prev.wins;

            if (rawSummary.mode === 'circuit') {
              if (rawSummary.position === 1) {
                nextWins += 1;
              }
              const existing = nextBestTimes[trackId];
              if (!existing || rawSummary.raceTimeMs < existing) {
                nextBestTimes[trackId] = rawSummary.raceTimeMs;
                newBest = true;
              }
            } else if (rawSummary.score > prev.bestHighwayScore) {
              nextBestHighway = rawSummary.score;
              newBest = true;
            }

            if (rawSummary.mode === 'circuit' && rawSummary.position === 1 && !nextUnlocked.has('hyperion')) {
              nextUnlocked.add('hyperion');
              unlockedCarName = 'Bugatti EB110 LM';
            }

            const creditsEarned = prev.vipPass
              ? rawSummary.creditsEarned * 2
              : rawSummary.creditsEarned;

            const totalXp = prev.xp + rawSummary.xpEarned;
            const levelsGained = Math.floor(totalXp / 100);
            const newLevel = prev.level + levelsGained;
            const newXp = totalXp % 100;
            const levelBonusCredits = levelsGained * 500;

            const finalSummary: FinishSummary = {
              ...rawSummary,
              creditsEarned,
              leveledUp: levelsGained > 0,
              newLevel,
              newBest,
              unlockedCarName,
            };

            // Strict sequential Career Mode unlocking (Level 1 -> 2 -> ... -> 10)
            const completedSet = new Set<number>(prev.completedCareerLevels);
            let nextUnlockedCareer = prev.unlockedCareerLevel;
            let nextSelectedCareer = Math.min(prev.unlockedCareerLevel, Math.max(1, prev.selectedCareerLevel));
            let nextChampionTrophy = prev.championTrophy;
            if (rawSummary.careerLevelId && rawSummary.careerPassed) {
              completedSet.add(rawSummary.careerLevelId);
              if (rawSummary.careerLevelId === nextUnlockedCareer && nextUnlockedCareer < 10) {
                nextUnlockedCareer = rawSummary.careerLevelId + 1;
              }
              if (rawSummary.careerLevelId < 10) {
                nextSelectedCareer = Math.min(nextUnlockedCareer, rawSummary.careerLevelId + 1);
              }
              if (rawSummary.careerAwardedTrophy) {
                nextChampionTrophy = true;
              }
            }

            persistSave((s) => ({
              ...s,
              credits: s.credits + creditsEarned + levelBonusCredits,
              wrenches: s.wrenches + rawSummary.wrenchesEarned,
              xp: newXp,
              level: newLevel,
              unlockedCars: Array.from(nextUnlocked),
              bestTimesMs: nextBestTimes,
              bestHighwayScore: nextBestHighway,
              wins: nextWins,
              unlockedCareerLevel: nextUnlockedCareer,
              selectedCareerLevel: nextSelectedCareer,
              completedCareerLevels: Array.from(completedSet).sort((a, b) => a - b),
              championTrophy: nextChampionTrophy,
            }));
            setFinishSummary(finalSummary);
          },
          onContextLost: () => setContextLost(true),
          onContextRestored: () => setContextLost(false),
          onModelStatus: (status) => setModelStatus(status),
          onLocalTelemetry: (telemetry) => {
            const session = mpSessionRef.current;
            if (!session) return;
            const current = saveRef.current;
            const paint =
              PAINT_SWATCHES.find((p) => p.id === current.selectedPaint) ?? PAINT_SWATCHES[0];
            session.broadcastTelemetry({
              playerId: mpSessionIdRef.current,
              name: mpNameRef.current || 'Racer',
              carId: current.selectedCar,
              paintHex: paint.hex,
              ...telemetry,
              ts: Date.now(),
            });
          },
          onMultiplayerFinish: (raceTimeMs) => {
            const current = saveRef.current;
            const carSpec =
              CAR_SPECS.find((c) => c.id === current.selectedCar) ?? CAR_SPECS[0];
            const driverSpec =
              DRIVER_SPECS.find((d) => d.id === current.selectedDriver) ?? DRIVER_SPECS[0];
            const paint =
              PAINT_SWATCHES.find((p) => p.id === current.selectedPaint) ?? PAINT_SWATCHES[0];
            const finishPayload: PlayerFinishPayload = {
              playerId: mpSessionIdRef.current,
              userId: current.playerId,
              name: mpNameRef.current || 'Racer',
              carId: current.selectedCar,
              carName: carSpec.name,
              driverName: driverSpec.name,
              paintHex: paint.hex,
              raceTimeMs,
              finishedAt: Date.now(),
            };
            mpSessionRef.current?.broadcastPlayerFinish(finishPayload);
            // Automatically close all mic tracks and peer connections when finishing a race
            stopVoiceChat();
            const nextRecords = {
              ...mpFinishRecordsRef.current,
              [finishPayload.playerId]: finishPayload,
            };
            mpFinishRecordsRef.current = nextRecords;
            setMpFinishRecords(nextRecords);

            const board = buildMultiplayerLeaderboard(
              mpPlayersRef.current,
              nextRecords,
              mpSessionIdRef.current
            );
            const localEntry = board.find((b) => b.isLocal);
            const reward = getMultiplayerRewardCoins(localEntry?.rank ?? 1);
            setMpLocalRewardCoins(reward);
            audioManager.unlock();
            audioManager.playCoin();
            persistSave((s) => ({
              ...s,
              credits: s.credits + reward,
              wins: localEntry?.rank === 1 ? s.wins + 1 : s.wins,
            }));
            setMpResultsOpen(true);
          },
        },
        {
          trackId: initial.selectedTrack,
          carId: initial.selectedCar,
          paintId: initial.selectedPaint,
          mode: initial.selectedMode,
          muted: initial.muted,
          volume: initial.volume,
          engineVolume: initial.engineVolume,
          engineMuted: initial.engineMuted,
          uiVoiceVolume: initial.uiVoiceVolume,
          uiVoiceMuted: initial.uiVoiceMuted,
          driverId: initial.selectedDriver,
          customization: initial.customization,
          upgrades: initial.upgrades,
        }
      );

      engine.setNitroLevel(initial.nitroLevel);
      engineRef.current = engine;
    } catch {
      setContextLost(true);
    } finally {
      setEngineReady(true);
    }

    return () => {
      stopVoiceChat();
      void mpSessionRef.current?.leave();
      mpSessionRef.current = null;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [persistSave, stopVoiceChat]);
  const handleSelectMode = useCallback(
    (mode: GameMode) => {
      persistSave((s) => ({ ...s, selectedMode: mode }));
      engineRef.current?.setSelection({ mode });
    },
    [persistSave]
  );

  const handleSelectCar = useCallback(
    (carId: CarId) => {
      persistSave((s) => ({ ...s, selectedCar: carId }));
      engineRef.current?.setSelection({ carId });
    },
    [persistSave]
  );

  const handleUnlockCar = useCallback(
    (carId: CarId) => {
      const spec = CAR_SPECS.find((c) => c.id === carId);
      if (!spec) return;
      persistSave((s) => {
        if (s.unlockedCars.includes(carId) || s.credits < spec.unlockCost) return s;
        audioManager.unlock();
        audioManager.playAirWrench();
        return {
          ...s,
          credits: s.credits - spec.unlockCost,
          unlockedCars: [...s.unlockedCars, carId],
          selectedCar: carId,
        };
      });
      engineRef.current?.setSelection({ carId });
    },
    [persistSave]
  );

  const handleSelectPaint = useCallback(
    (paintId: string) => {
      audioManager.unlock();
      audioManager.playAirWrench();
      persistSave((s) => ({ ...s, selectedPaint: paintId }));
      engineRef.current?.setSelection({ paintId });
    },
    [persistSave]
  );

  const handleSelectTrack = useCallback(
    (trackId: TrackId) => {
      persistSave((s) => ({ ...s, selectedTrack: trackId }));
      engineRef.current?.setSelection({ trackId });
    },
    [persistSave]
  );

  const handleToggleMute = useCallback(() => {
    audioManager.unlock();
    const nextMuted = engineRef.current?.toggleMute();
    if (typeof nextMuted === 'boolean') {
      persistSave((s) => ({ ...s, muted: nextMuted }));
    }
  }, [persistSave]);

  const handleChangeVolume = useCallback(
    (volume: number) => {
      audioManager.unlock();
      engineRef.current?.setVolume(volume);
      persistSave((s) => ({ ...s, volume, muted: volume <= 0 }));
    },
    [persistSave]
  );

  const handleChangeEngineVolume = useCallback(
    (engineVolume: number) => {
      audioManager.unlock();
      engineRef.current?.setEngineVolume(engineVolume);
      persistSave((s) => ({ ...s, engineVolume, engineMuted: engineVolume <= 0 }));
    },
    [persistSave]
  );

  const handleToggleEngineMute = useCallback(() => {
    audioManager.unlock();
    persistSave((s) => {
      const next = !s.engineMuted;
      engineRef.current?.setEngineMuted(next);
      return { ...s, engineMuted: next };
    });
  }, [persistSave]);

  const handleChangeUiVoiceVolume = useCallback(
    (uiVoiceVolume: number) => {
      audioManager.unlock();
      engineRef.current?.setUiVoiceVolume(uiVoiceVolume);
      persistSave((s) => ({ ...s, uiVoiceVolume, uiVoiceMuted: uiVoiceVolume <= 0 }));
    },
    [persistSave]
  );

  const handleToggleUiVoiceMute = useCallback(() => {
    audioManager.unlock();
    persistSave((s) => {
      const next = !s.uiVoiceMuted;
      engineRef.current?.setUiVoiceMuted(next);
      return { ...s, uiVoiceMuted: next };
    });
  }, [persistSave]);

  const handleOpenAudioMixer = useCallback(() => {
    audioManager.unlock();
    audioManager.playUiWhoosh();
    setAudioMixerOpen(true);
  }, []);

  const handleImportTreeGlb = useCallback(async (file: File): Promise<CustomTreePackInfo> => {
    const engine = engineRef.current;
    if (!engine) {
      throw new Error('3D engine is still initializing. Please try again in a moment.');
    }
    const info = await engine.loadCustomTreePack(file);
    setCustomTreePack(info);
    return info;
  }, []);

  const handleResetTrees = useCallback(() => {
    engineRef.current?.resetDefaultTrees();
    setCustomTreePack(null);
  }, []);

  const handleImportBuildingGlb = useCallback(async (file: File): Promise<CustomBuildingPackInfo> => {
    const engine = engineRef.current;
    if (!engine) {
      throw new Error('3D engine is still initializing. Please try again in a moment.');
    }
    const info = await engine.loadCustomBuildingPack(file);
    setCustomBuildingPack(info);
    return info;
  }, []);

  const handleResetBuildings = useCallback(() => {
    engineRef.current?.resetDefaultBuildings();
    setCustomBuildingPack(null);
  }, []);

  const showToast = useCallback((text: string, tone: 'reward' | 'error' = 'reward', durationMs = 2800) => {
    setRewardToast({ text, tone });
    if (rewardToastTimerRef.current !== null) {
      window.clearTimeout(rewardToastTimerRef.current);
    }
    rewardToastTimerRef.current = window.setTimeout(() => {
      setRewardToast(null);
      rewardToastTimerRef.current = null;
    }, durationMs);
  }, []);

  const handleUpgradeNitro = useCallback(() => {
    persistSave((s) => {
      if (s.nitroLevel >= 3) return s;
      const cost = s.nitroLevel * 800;
      if (s.credits < cost) return s;
      audioManager.unlock();
      audioManager.playAirWrench();
      const nextLevel = s.nitroLevel + 1;
      engineRef.current?.setNitroLevel(nextLevel);
      return { ...s, credits: s.credits - cost, nitroLevel: nextLevel };
    });
  }, [persistSave]);

  const handlePurchase = useCallback(
    (offer: StoreOffer) => {
      persistSave((s) => {
        const nextDiamonds =
          s.diamonds -
          (offer.priceCurrency === 'diamonds' ? offer.diamondCost ?? 0 : 0) +
          (offer.grants.diamonds ?? 0);
        const nextUnlocked = offer.grants.unlockAllCars
          ? Array.from(new Set<CarId>(CAR_SPECS.map((c) => c.id)))
          : s.unlockedCars;

        return {
          ...s,
          diamonds: Math.max(0, nextDiamonds),
          credits: s.credits + (offer.grants.credits ?? 0),
          wrenches: s.wrenches + (offer.grants.wrenches ?? 0),
          adFree: s.adFree || Boolean(offer.grants.adFree),
          vipPass: s.vipPass || Boolean(offer.grants.vipPass),
          unlockedCars: nextUnlocked,
        };
      });
    },
    [persistSave]
  );

  const handleRedeemCode = useCallback(
    (rawCode: string): UnlockCodeResult => {
      const current = saveRef.current;
      const result = parseAndValidateUnlockCode(
        rawCode,
        current.playerId,
        current.usedUnlockCodes
      );
      if (!result.ok || !result.code || !result.grants) {
        return result;
      }

      const grants = result.grants;
      const code = result.code;
      audioManager.unlock();
      audioManager.playCoin();
      persistSave((s) => {
        if (s.usedUnlockCodes.includes(code)) return s;
        return {
          ...s,
          credits: s.credits + (grants.credits ?? 0),
          diamonds: s.diamonds + (grants.diamonds ?? 0),
          vipPass: s.vipPass || Boolean(grants.vipPass),
          adFree: s.adFree || Boolean(grants.adFree),
          usedUnlockCodes: [...s.usedUnlockCodes, code],
        };
      });
      return result;
    },
    [persistSave]
  );

  const handleTrc20Verified = useCallback(
    (offer: StoreOffer, txId: string) => {
      const normalizedTx = txId.trim().toLowerCase();
      audioManager.unlock();
      audioManager.playCoin();
      persistSave((s) => {
        if (s.usedTxIds.includes(normalizedTx)) return s;
        const nextUnlocked = offer.grants.unlockAllCars
          ? Array.from(new Set<CarId>(CAR_SPECS.map((c) => c.id)))
          : s.unlockedCars;
        return {
          ...s,
          diamonds: s.diamonds + (offer.grants.diamonds ?? 0),
          credits: s.credits + (offer.grants.credits ?? 0),
          wrenches: s.wrenches + (offer.grants.wrenches ?? 0),
          adFree: s.adFree || Boolean(offer.grants.adFree),
          vipPass: s.vipPass || Boolean(offer.grants.vipPass),
          unlockedCars: nextUnlocked,
          usedTxIds: [...s.usedTxIds, normalizedTx],
        };
      });
    },
    [persistSave]
  );

  const handleResetProgress = useCallback(() => {
    const fresh = createFreshGuestSave();
    setSave(fresh);
    setMpPlayerName(fresh.playerName);
    mpNameRef.current = fresh.playerName;
    mpSessionIdRef.current = `${fresh.playerId}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    engineRef.current?.setNitroLevel(DEFAULT_SAVE.nitroLevel);
    engineRef.current?.setDriver(DEFAULT_SAVE.selectedDriver);
    engineRef.current?.setCustomization(DEFAULT_SAVE.customization);
    engineRef.current?.setUpgrades(DEFAULT_SAVE.upgrades);
    engineRef.current?.setSelection({
      trackId: DEFAULT_SAVE.selectedTrack,
      carId: DEFAULT_SAVE.selectedCar,
      paintId: DEFAULT_SAVE.selectedPaint,
      mode: DEFAULT_SAVE.selectedMode,
    });
    showToast(`New Guest Account: ${fresh.playerId}`, 'reward', 3000);
  }, [showToast]);

  const handleSelectDriver = useCallback(
    (driverId: DriverId) => {
      audioManager.unlock();
      audioManager.playUiClick();
      persistSave((s) => ({ ...s, selectedDriver: driverId }));
      engineRef.current?.setDriver(driverId);
    },
    [persistSave]
  );

  const handleOpenDrivers = useCallback(() => {
    audioManager.unlock();
    audioManager.playUiClick();
    setStoreOpen(false);
    setSettingsOpen(false);
    setGarageOpen(false);
    engineRef.current?.setGarageOpen(false);
    setDriversOpen(true);
  }, []);

  const handleOpenStore = useCallback((tab: StoreTab) => {
    setStoreTab(tab);
    setGarageOpen(false);
    setDriversOpen(false);
    engineRef.current?.setGarageOpen(false);
    setSettingsOpen(false);
    setStoreOpen(true);
  }, []);

  const handleOpenGarage = useCallback(() => {
    audioManager.unlock();
    audioManager.playUiClick();
    setStoreOpen(false);
    setDriversOpen(false);
    setSettingsOpen(false);
    setGarageOpen(true);
    engineRef.current?.setGarageOpen(true);
  }, []);

  const handleCloseGarage = useCallback(() => {
    audioManager.playUiClick();
    setGarageOpen(false);
    engineRef.current?.setGarageOpen(false);
  }, []);

  const handleUpdateCustomization = useCallback(
    (patch: Partial<CarCustomization>) => {
      audioManager.unlock();
      audioManager.playAirWrench();
      persistSave((s) => {
        const nextCustom = { ...s.customization, ...patch };
        engineRef.current?.setCustomization(nextCustom);
        return { ...s, customization: nextCustom };
      });
    },
    [persistSave]
  );

  const handlePurchaseUpgrade = useCallback(
    (stat: keyof CarUpgrades) => {
      persistSave((s) => {
        const level = s.upgrades[stat];
        if (level >= 5) return s;
        const cost = UPGRADE_COSTS[level];
        if (s.credits < cost) return s;
        audioManager.unlock();
        audioManager.playAirWrench();
        const nextUpgrades = { ...s.upgrades, [stat]: level + 1 };
        engineRef.current?.setUpgrades(nextUpgrades);
        return { ...s, credits: s.credits - cost, upgrades: nextUpgrades };
      });
    },
    [persistSave]
  );

  const handleGarageCameraPreset = useCallback((preset: GarageCameraPreset) => {
    audioManager.unlock();
    audioManager.playUiClick();
    engineRef.current?.setGarageCameraPreset(preset);
  }, []);

  const handleOpenSettings = useCallback(() => {
    setStoreOpen(false);
    setGarageOpen(false);
    engineRef.current?.setGarageOpen(false);
    setSettingsOpen(true);
  }, []);

  const handleOpenCareer = useCallback(() => {
    audioManager.unlock();
    audioManager.playUiClick();
    setStoreOpen(false);
    setGarageOpen(false);
    setDriversOpen(false);
    setSettingsOpen(false);
    setMpLobbyOpen(false);
    engineRef.current?.setGarageOpen(false);
    setCareerOpen(true);
  }, []);

  const buildLocalPresence = useCallback((isHost: boolean): MultiplayerPlayerPresence => {
    const current = saveRef.current;
    const carSpec = CAR_SPECS.find((c) => c.id === current.selectedCar) ?? CAR_SPECS[0];
    const driverSpec = DRIVER_SPECS.find((d) => d.id === current.selectedDriver) ?? DRIVER_SPECS[0];
    const paint = PAINT_SWATCHES.find((p) => p.id === current.selectedPaint) ?? PAINT_SWATCHES[0];
    const cleanedName = (mpNameRef.current || driverSpec.name.split(' ')[0]).trim().slice(0, 16) || 'Racer';
    return {
      playerId: mpSessionIdRef.current,
      userId: current.playerId,
      name: cleanedName,
      carId: current.selectedCar,
      carName: carSpec.name,
      driverId: current.selectedDriver,
      driverName: driverSpec.name,
      paintId: current.selectedPaint,
      paintHex: paint.hex,
      isHost,
      joinedAt: Date.now(),
    };
  }, []);

  const handleLeaveMultiplayerRoom = useCallback(async () => {
    stopVoiceChat();
    const prev = mpSessionRef.current;
    mpSessionRef.current = null;
    if (prev) {
      await prev.leave();
    }
    setMpRole(null);
    setMpRoomCode('');
    setMpPlayers([]);
    setMpStatus('idle');
    setMpStatusMessage('');
    setMpActive(false);
    setMpResultsOpen(false);
    setMpFinishRecords({});
    setMpLocalRewardCoins(0);
    engineRef.current?.exitMultiplayerMode();
  }, [stopVoiceChat]);

  const startSynchronizedRace = useCallback((payload: RaceStartPayload) => {
    setMpTrackId(payload.trackId);
    setMpLaps(payload.laps);
    setMpFinishRecords({});
    setMpLocalRewardCoins(0);
    setMpResultsOpen(false);
    setMpLobbyOpen(false);
    setStoreOpen(false);
    setGarageOpen(false);
    setDriversOpen(false);
    setCareerOpen(false);
    setSettingsOpen(false);
    setFinishSummary(null);
    setMpActive(true);
    engineRef.current?.startMultiplayerRace({
      trackId: payload.trackId,
      laps: payload.laps,
      players: payload.players.length > 0 ? payload.players : mpPlayersRef.current,
      localPlayerId: mpSessionIdRef.current,
      gridOrder: payload.gridOrder,
    });
  }, []);

  const connectMultiplayerSession = useCallback(
    (code: string, role: MultiplayerRole) => {
      stopVoiceChat();
      const prev = mpSessionRef.current;
      if (prev) {
        void prev.leave();
        mpSessionRef.current = null;
      }

      const localPresence = buildLocalPresence(role === 'host');
      setMpRole(role);
      setMpRoomCode(code);
      setMpPlayers([]);
      setMpFinishRecords({});
      setMpStatus('connecting');
      setMpStatusMessage(`Connecting to ${code}...`);

      const session = new MultiplayerSession(code, role, localPresence, {
        onStatusChange: (status, message) => {
          setMpStatus(status);
          setMpStatusMessage(message ?? '');
        },
        onPlayersChange: (players) => {
          setMpPlayers(players);
          engineRef.current?.syncMultiplayerLobbyPlayers(players);
          voiceManagerRef.current?.syncPeers(players.map((p) => p.playerId));
        },
        onPlayerLeave: (playerId) => {
          engineRef.current?.removeRemotePlayer(playerId);
          voiceManagerRef.current?.removePeer(playerId);
        },
        onRaceStart: (payload) => {
          startSynchronizedRace(payload);
        },
        onTelemetry: (payload) => {
          engineRef.current?.updateRemoteTelemetry(payload);
        },
        onPlayerFinish: (payload) => {
          setMpFinishRecords((prevRecs) => ({ ...prevRecs, [payload.playerId]: payload }));
        },
        onReturnToLobby: () => {
          setMpResultsOpen(false);
          setMpActive(false);
          engineRef.current?.exitMultiplayerMode();
          if (mpSessionRef.current && !voiceManagerRef.current) {
            attachVoiceChatToSession(mpSessionRef.current);
          }
          setMpLobbyOpen(true);
        },
        onWebRtcOffer: (payload) => {
          void voiceManagerRef.current?.handleOffer(payload);
        },
        onWebRtcAnswer: (payload) => {
          void voiceManagerRef.current?.handleAnswer(payload);
        },
        onWebRtcIce: (payload) => {
          void voiceManagerRef.current?.handleIce(payload);
        },
        onVoiceStatus: (payload) => {
          voiceManagerRef.current?.handleRemoteVoiceStatus(payload);
        },
      });
      mpSessionRef.current = session;
      attachVoiceChatToSession(session);
      void session.connect();
    },
    [attachVoiceChatToSession, buildLocalPresence, startSynchronizedRace, stopVoiceChat]
  );

  const handleOpenMultiplayer = useCallback(() => {
    audioManager.unlock();
    audioManager.playUiWhoosh();
    setStoreOpen(false);
    setGarageOpen(false);
    setDriversOpen(false);
    setCareerOpen(false);
    setSettingsOpen(false);
    engineRef.current?.setGarageOpen(false);
    setMpTrackId(saveRef.current.selectedTrack);
    setMpLobbyOpen(true);
  }, []);

  const handleChangeMpPlayerName = useCallback(
    (name: string) => {
      const clipped = name.slice(0, 16);
      setMpPlayerName(clipped);
      mpNameRef.current = clipped;
      savePlayerName(clipped);
      persistSave((s) => ({ ...s, playerName: clipped }));
    },
    [persistSave]
  );

  const handleCreateMultiplayerRoom = useCallback(() => {
    const code = generateRoomCode();
    connectMultiplayerSession(code, 'host');
  }, [connectMultiplayerSession]);

  const handleJoinMultiplayerRoom = useCallback(
    (code: string) => {
      connectMultiplayerSession(code, 'guest');
    },
    [connectMultiplayerSession]
  );

  const handleStartMultiplayerRace = useCallback(() => {
    const session = mpSessionRef.current;
    if (!session || mpRole !== 'host' || mpPlayersRef.current.length < 2) return;
    const players = [...mpPlayersRef.current];
    const gridOrder = players.map((p) => p.playerId);
    const payload: RaceStartPayload = {
      roomCode: session.roomCode,
      trackId: mpTrackId,
      laps: mpLaps,
      startedAt: Date.now(),
      hostId: mpSessionIdRef.current,
      gridOrder,
      players,
    };
    session.broadcastRaceStart(payload);
    startSynchronizedRace(payload);
  }, [mpLaps, mpRole, mpTrackId, startSynchronizedRace]);

  const handleBackToMultiplayerLobby = useCallback(() => {
    setMpResultsOpen(false);
    setMpActive(false);
    setMpFinishRecords({});
    setMpLocalRewardCoins(0);
    engineRef.current?.exitMultiplayerMode();
    if (mpRole === 'host') {
      mpSessionRef.current?.broadcastReturnToLobby();
    }
    if (mpSessionRef.current && !voiceManagerRef.current) {
      attachVoiceChatToSession(mpSessionRef.current);
    }
    setMpLobbyOpen(true);
  }, [attachVoiceChatToSession, mpRole]);

  const handleToggleMic = useCallback(() => {
    audioManager.unlock();
    audioManager.playMicToggle(!voiceState.micOn);
    void voiceManagerRef.current?.toggleMic();
  }, [voiceState.micOn]);

  const handleTogglePeerMute = useCallback((peerId: string) => {
    audioManager.unlock();
    audioManager.playUiClick();
    voiceManagerRef.current?.togglePeerMute(peerId);
  }, []);

  const handleClearVoiceError = useCallback(() => {
    voiceManagerRef.current?.clearError();
  }, []);

  const handleMultiplayerHome = useCallback(() => {
    void handleLeaveMultiplayerRoom();
  }, [handleLeaveMultiplayerRoom]);

  // Keep room presence updated if the player changes car/driver/paint/name while in the lobby
  useEffect(() => {
    const session = mpSessionRef.current;
    if (!session || mpActive || mpRole === null) return;
    const carSpec = CAR_SPECS.find((c) => c.id === save.selectedCar) ?? CAR_SPECS[0];
    const driverSpec = DRIVER_SPECS.find((d) => d.id === save.selectedDriver) ?? DRIVER_SPECS[0];
    const paint = PAINT_SWATCHES.find((p) => p.id === save.selectedPaint) ?? PAINT_SWATCHES[0];
    void session.updatePresence({
      userId: save.playerId,
      name: (mpPlayerName || save.playerName).trim().slice(0, 16) || 'Racer',
      carId: save.selectedCar,
      carName: carSpec.name,
      driverId: save.selectedDriver,
      driverName: driverSpec.name,
      paintId: save.selectedPaint,
      paintHex: paint.hex,
    });
  }, [mpActive, mpPlayerName, mpRole, save.playerId, save.playerName, save.selectedCar, save.selectedDriver, save.selectedPaint]);

  const handleSelectCareerLevel = useCallback(
    (levelId: number) => {
      if (levelId < 1 || levelId > saveRef.current.unlockedCareerLevel) return;
      audioManager.unlock();
      audioManager.playUiClick();
      persistSave((s) => ({
        ...s,
        selectedCareerLevel: Math.min(s.unlockedCareerLevel, Math.max(1, levelId)),
      }));
      engineRef.current?.setCareerLevel(levelId);
    },
    [persistSave]
  );

  const handleStartCareerLevel = useCallback(
    (levelId: number) => {
      if (levelId < 1 || levelId > saveRef.current.unlockedCareerLevel) return;
      audioManager.unlock();
      audioManager.playUiClick();
      persistSave((s) => ({
        ...s,
        selectedCareerLevel: Math.min(s.unlockedCareerLevel, Math.max(1, levelId)),
      }));
      setStoreOpen(false);
      setGarageOpen(false);
      setDriversOpen(false);
      setCareerOpen(false);
      setSettingsOpen(false);
      engineRef.current?.setGarageOpen(false);
      setFinishSummary(null);
      engineRef.current?.setCareerLevel(levelId);
      engineRef.current?.startRace(true);
    },
    [persistSave]
  );

  const handlePlay = useCallback(() => {
    const activeLvl = Math.min(
      saveRef.current.unlockedCareerLevel,
      Math.max(1, saveRef.current.selectedCareerLevel)
    );
    setStoreOpen(false);
    setGarageOpen(false);
    setDriversOpen(false);
    setCareerOpen(false);
    engineRef.current?.setGarageOpen(false);
    setSettingsOpen(false);
    setFinishSummary(null);
    engineRef.current?.setCareerLevel(activeLvl);
    engineRef.current?.startRace(false);
  }, []);

  const handleRestartRace = useCallback(() => {
    setFinishSummary(null);
    engineRef.current?.startRace(true);
  }, []);

  const handleReturnToMenu = useCallback(() => {
    setFinishSummary(null);
    if (mpActive) {
      void handleLeaveMultiplayerRoom();
      return;
    }
    engineRef.current?.returnToMenu();
  }, [handleLeaveMultiplayerRoom, mpActive]);

  const handlePauseToggle = useCallback(() => {
    if (!hud) return;
    engineRef.current?.setPaused(hud.phase === 'racing');
  }, [hud]);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCamera();
  }, []);

  const handleTouchInput = useCallback((patch: Partial<ControlInput>) => {
    engineRef.current?.setTouchInput(patch);
  }, []);

  const handleShiftUp = useCallback(() => {
    engineRef.current?.shiftGearUp();
  }, []);

  const handleShiftDown = useCallback(() => {
    engineRef.current?.shiftGearDown();
  }, []);

  const handleToggleTransmission = useCallback(() => {
    engineRef.current?.toggleTransmissionMode();
  }, []);

  const handleLoadingComplete = useCallback(() => {
    setShowLoading(false);
  }, []);

  const handleOrbitShowroom = useCallback((deltaRadians: number) => {
    engineRef.current?.orbitShowroom(deltaRadians);
  }, []);

  const handleShowroomDragState = useCallback((dragging: boolean) => {
    engineRef.current?.setShowroomDragging(dragging);
  }, []);

  const phase = hud?.phase ?? 'menu';

  return (
    <div className="fixed inset-0 h-dvh w-screen overflow-hidden bg-zinc-950">
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/90 p-6 text-center text-white">
          <div className="max-w-sm rounded-2xl border border-white/15 bg-zinc-900 p-6">
            <h2 className="font-display text-xl font-bold">Graphics context interrupted</h2>
            <p className="mt-2 text-sm text-zinc-400">
              Your browser reset the 3D view. Reload the page to restore the race.
            </p>
          </div>
        </div>
      )}

      {!showLoading && modelStatus.error && (
        <div
          role="alert"
          className="fixed bottom-4 left-4 z-40 max-w-xs rounded-xl border border-red-500/40 bg-zinc-950/92 px-3.5 py-2.5 text-left text-xs text-zinc-100 shadow-lg"
        >
          <div className="font-semibold text-red-400">{modelStatus.modelName} 3D model failed to load</div>
          <p className="mt-0.5 text-zinc-400">{modelStatus.error}</p>
          <button
            type="button"
            onClick={() => engineRef.current?.retryModelLoad()}
            className="mt-2 rounded-md bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-zinc-950 transition-colors hover:bg-amber-300 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}
      {!showLoading && !modelStatus.error && modelStatus.loading && (
        <div className="pointer-events-none fixed bottom-4 left-4 z-30 rounded-lg border border-white/15 bg-zinc-950/85 px-3 py-1.5 text-[11px] font-medium text-zinc-200 tabular-nums">
          Loading {modelStatus.modelName} model… {modelStatus.progress}%
        </div>
      )}

      {phase === 'menu' && !garageOpen && !driversOpen && !careerOpen && !mpLobbyOpen && (
        <HomeFrontPage
          save={save}
          onOpenSettings={handleOpenSettings}
          onOpenAudioMixer={handleOpenAudioMixer}
          onOpenStore={handleOpenStore}
          onOpenGarage={handleOpenGarage}
          onOpenDrivers={handleOpenDrivers}
          onOpenCareer={handleOpenCareer}
          onOpenMultiplayer={handleOpenMultiplayer}
          onSelectDriver={handleSelectDriver}
          onSelectTrack={handleSelectTrack}
          onUpdatePlayerName={handleChangeMpPlayerName}
          onDriveNow={handlePlay}
          onOrbitShowroom={handleOrbitShowroom}
          onShowroomDragState={handleShowroomDragState}
        />
      )}

      {phase === 'menu' && mpLobbyOpen && (
        <MultiplayerLobbyModal
          localPlayerId={mpSessionIdRef.current}
          localUserId={save.playerId}
          playerName={mpPlayerName}
          onChangePlayerName={handleChangeMpPlayerName}
          roomCode={mpRoomCode}
          role={mpRole}
          status={mpStatus}
          statusMessage={mpStatusMessage}
          players={mpPlayers}
          selectedTrackId={mpTrackId}
          onSelectTrack={setMpTrackId}
          selectedLaps={mpLaps}
          onSelectLaps={setMpLaps}
          voiceState={voiceState}
          onToggleMic={handleToggleMic}
          onTogglePeerMute={handleTogglePeerMute}
          onClearVoiceError={handleClearVoiceError}
          onCreateRoom={handleCreateMultiplayerRoom}
          onJoinRoom={handleJoinMultiplayerRoom}
          onLeaveRoom={() => void handleLeaveMultiplayerRoom()}
          onStartRace={handleStartMultiplayerRace}
          onClose={() => setMpLobbyOpen(false)}
        />
      )}

      {phase === 'menu' && careerOpen && (
        <CareerLevelsModal
          save={save}
          onSelectLevel={handleSelectCareerLevel}
          onPlayLevel={handleStartCareerLevel}
          onClose={() => setCareerOpen(false)}
        />
      )}

      {phase === 'entering' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
          <div className="h-[8vh] max-h-14 bg-gradient-to-b from-black/85 to-transparent" />
          <div className="h-[11vh] max-h-20 bg-gradient-to-t from-black/90 to-transparent flex items-center justify-center px-4 pb-3">
            <div className="font-display italic text-sm sm:text-base font-bold tracking-widest text-amber-300 uppercase">
              Entering Cockpit…
            </div>
          </div>
        </div>
      )}

      {phase === 'menu' && driversOpen && (
        <DriverSelectModal
          selectedDriver={save.selectedDriver}
          onSelectDriver={handleSelectDriver}
          onClose={() => setDriversOpen(false)}
          onDriveNow={handlePlay}
        />
      )}

      {phase === 'menu' && garageOpen && (
        <GarageModal
          save={save}
          onClose={handleCloseGarage}
          onSelectMode={handleSelectMode}
          onSelectCar={handleSelectCar}
          onUnlockCar={handleUnlockCar}
          onSelectDriver={handleSelectDriver}
          onSelectPaint={handleSelectPaint}
          onSelectTrack={handleSelectTrack}
          onUpdateCustomization={handleUpdateCustomization}
          onPurchaseUpgrade={handlePurchaseUpgrade}
          onCameraPreset={handleGarageCameraPreset}
          onToggleMute={handleToggleMute}
          onOpenSettings={handleOpenSettings}
          onDriveNow={handlePlay}
        />
      )}

      {storeOpen && (
        <StoreModal
          save={save}
          initialTab={storeTab}
          onClose={() => setStoreOpen(false)}
          onPurchase={handlePurchase}
          onUpgradeNitro={handleUpgradeNitro}
          onRedeemCode={handleRedeemCode}
          onTrc20Verified={handleTrc20Verified}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          save={save}
          customTreePack={customTreePack}
          onImportTreeGlb={handleImportTreeGlb}
          onResetTrees={handleResetTrees}
          customBuildingPack={customBuildingPack}
          onImportBuildingGlb={handleImportBuildingGlb}
          onResetBuildings={handleResetBuildings}
          onToggleMute={handleToggleMute}
          onChangeVolume={handleChangeVolume}
          onOpenAudioMixer={handleOpenAudioMixer}
          onUpdatePlayerName={handleChangeMpPlayerName}
          onResetProgress={handleResetProgress}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {audioMixerOpen && (
        <AudioSettingsModal
          masterVolume={save.volume}
          masterMuted={save.muted}
          engineVolume={save.engineVolume}
          engineMuted={save.engineMuted}
          uiVoiceVolume={save.uiVoiceVolume}
          uiVoiceMuted={save.uiVoiceMuted}
          voiceDuckingActive={mpActive && anyRemoteSpeaking}
          onChangeMasterVolume={handleChangeVolume}
          onToggleMasterMute={handleToggleMute}
          onChangeEngineVolume={handleChangeEngineVolume}
          onToggleEngineMute={handleToggleEngineMute}
          onChangeUiVoiceVolume={handleChangeUiVoiceVolume}
          onToggleUiVoiceMute={handleToggleUiVoiceMute}
          onClose={() => setAudioMixerOpen(false)}
        />
      )}

      {hud && (phase === 'countdown' || phase === 'racing' || phase === 'paused') && (
        <Hud
          hud={hud}
          coins={save.credits}
          isTouch={isTouch}
          isMultiplayer={mpActive}
          mpRoomCode={mpRoomCode}
          voiceState={voiceState}
          activeSpeakers={mpPlayers
            .filter((p) =>
              p.playerId === mpSessionIdRef.current
                ? false
                : !voiceState.mutedPeers[p.playerId] && Boolean(voiceState.remoteSpeaking[p.playerId])
            )
            .map((p) => p.name)}
          onToggleMic={handleToggleMic}
          onOpenAudioMixer={handleOpenAudioMixer}
          onPauseToggle={handlePauseToggle}
          onCycleCamera={handleCycleCamera}
          onToggleMute={handleToggleMute}
          onChangeVolume={handleChangeVolume}
          onRestart={handleRestartRace}
          onMenu={handleReturnToMenu}
          onTouchInput={handleTouchInput}
          onShiftUp={handleShiftUp}
          onShiftDown={handleShiftDown}
          onToggleTransmission={handleToggleTransmission}
        />
      )}

      {phase === 'finished' && !mpActive && finishSummary && (
        <FinishModal
          summary={finishSummary}
          onNextLevel={handleStartCareerLevel}
          onRaceAgain={handleRestartRace}
          onReturnToGarage={handleReturnToMenu}
        />
      )}

      {mpResultsOpen && mpActive && (
        <MultiplayerResultsModal
          roomCode={mpRoomCode}
          standings={buildMultiplayerLeaderboard(
            mpPlayers,
            mpFinishRecords,
            mpSessionIdRef.current
          )}
          localRewardCoins={mpLocalRewardCoins}
          canReturnToLobby={Boolean(mpSessionRef.current && mpStatus === 'connected')}
          onBackToLobby={handleBackToMultiplayerLobby}
          onHome={handleMultiplayerHome}
        />
      )}

      {rewardToast && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed left-1/2 top-5 z-50 -translate-x-1/2 flex max-w-[90vw] items-center gap-2.5 rounded-2xl border px-5 py-3 backdrop-blur-md ${
            rewardToast.tone === 'error'
              ? 'border-rose-400/70 bg-zinc-950/94 text-rose-100 shadow-[0_12px_40px_rgba(244,63,94,0.35)]'
              : 'border-amber-300/70 bg-zinc-950/92 text-amber-200 shadow-[0_12px_40px_rgba(245,158,11,0.38)] animate-bounce'
          }`}
        >
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
              rewardToast.tone === 'error'
                ? 'bg-rose-500 text-white'
                : 'bg-amber-400 text-zinc-950'
            }`}
          >
            {rewardToast.tone === 'error' ? '!' : '+'}
          </span>
          <span className="font-display text-sm sm:text-base font-bold tracking-wide text-white">
            {rewardToast.text}
          </span>
        </div>
      )}

      {showLoading && (
        <LoadingScreen
          ready={engineReady}
          onComplete={handleLoadingComplete}
        />
      )}
    </div>
  );
}
