import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileArchive,
  Link2,
  MessageSquareText,
  QrCode,
  Share2,
  X,
} from 'lucide-react';
import { ControlDeck } from './components/ControlDeck';
import { DesktopStage } from './components/DesktopStage';
import { SnowCanvasHandle } from './components/SnowCanvas';
import { WindowsExportModal } from './components/WindowsExportModal';
import { AppUpdater } from './AppUpdater';
import {
  AppTheme,
  DesktopWindowState,
  FlakeShape,
  PresetId,
  SnowConfig,
  SnowTelemetry,
  WallpaperOption,
} from './types/snow';
import { winterAudio } from './utils/snowAudio';
import {
  buildShareMessage,
  buildShareUrl,
  decodeSnowConfig,
  downloadDirectBat,
  downloadWindowsZip,
  encodeSnowConfig,
} from './utils/shareUtils';
import alpineWallpaper from './assets/images/wallpaper_alpine_night_1795888168898.jpg';
import autumnWallpaper from './assets/images/wallpaper_autumn_canopy_1795939168859.jpg';
import cabinWallpaper from './assets/images/wallpaper_nordic_cabin_1795888170345.jpg';
import frostedWallpaper from './assets/images/wallpaper_frosted_glass_1795888170709.jpg';

const STORAGE_KEY = 'frostscreen_config_v3';

const PRESETS: Record<PresetId, Partial<SnowConfig>> = {
  gentle: {
    snowEnabled: true,
    flakeCount: 220,
    fallSpeed: 1.0,
    windSpeed: 1.5,
    turbulence: 35,
    flakeSize: 6,
    flakeShape: 'circle',
    mixedShapes: false,
    accumulate: true,
    paused: false,
  },
  alpine: {
    snowEnabled: true,
    flakeCount: 340,
    fallSpeed: 1.3,
    windSpeed: -2.0,
    turbulence: 45,
    flakeSize: 7,
    flakeShape: 'circle',
    mixedShapes: true,
    enabledShapes: ['circle', 'star', 'crystal'],
    accumulate: true,
    paused: false,
  },
  blizzard: {
    snowEnabled: true,
    flakeCount: 680,
    fallSpeed: 2.9,
    windSpeed: 7.5,
    turbulence: 85,
    flakeSize: 6,
    flakeShape: 'circle',
    mixedShapes: false,
    accumulate: true,
    paused: false,
  },
  crystal: {
    snowEnabled: true,
    flakeCount: 190,
    fallSpeed: 0.9,
    windSpeed: 0.5,
    turbulence: 25,
    flakeSize: 10,
    flakeShape: 'crystal',
    mixedShapes: true,
    enabledShapes: ['crystal', 'star', 'geometric'],
    accumulate: true,
    paused: false,
  },
};

const INITIAL_WALLPAPERS: WallpaperOption[] = [
  {
    id: 'alpine',
    name: 'Alpine Night',
    src: alpineWallpaper,
    fallbackGradient: 'linear-gradient(160deg, #0b132b 0%, #1c2541 55%, #3a506b 100%)',
  },
  {
    id: 'autumn',
    name: 'Autumn Canopy',
    src: autumnWallpaper,
    fallbackGradient: 'linear-gradient(160deg, #1f1209 0%, #3d210f 55%, #7c3a14 100%)',
  },
  {
    id: 'cabin',
    name: 'Nordic Cabin',
    src: cabinWallpaper,
    fallbackGradient: 'linear-gradient(160deg, #10192b 0%, #1e2d44 50%, #374b68 100%)',
  },
  {
    id: 'frosted',
    name: 'Frosted Glass',
    src: frostedWallpaper,
    fallbackGradient: 'linear-gradient(160deg, #0f172a 0%, #1e293b 50%, #334155 100%)',
  },
];

const INITIAL_WINDOWS: DesktopWindowState[] = [
  {
    id: 'notes',
    title: 'Winter Notes.txt - Notepad',
    x: 168,
    y: 52,
    width: 344,
    height: 222,
    isOpen: true,
    isMinimized: false,
    isMaximized: false,
    zIndex: 12,
  },
  {
    id: 'weather',
    title: 'Weather Monitor',
    x: 538,
    y: 106,
    width: 314,
    height: 248,
    isOpen: true,
    isMinimized: false,
    isMaximized: false,
    zIndex: 11,
  },
  {
    id: 'audio',
    title: 'Winter Chimes',
    x: 240,
    y: 296,
    width: 314,
    height: 224,
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
  },
];

const DEFAULT_SNOW_CONFIG: SnowConfig = {
  theme: 'winter',
  snowEnabled: true,
  flakeCount: 680,
  fallSpeed: 2.9,
  windSpeed: 7.5,
  turbulence: 85,
  flakeSize: 6,
  flakeShape: 'circle',
  mixedShapes: false,
  enabledShapes: ['circle', 'star', 'geometric', 'crystal'],
  accumulate: true,
  cursorWake: true,
  cursorMode: 'wake',
  penguinTimerMinutes: 0,
  penguinDuo: true,
  showSnowman: true,
  paused: false,
};

export default function App() {
  const canvasRef = useRef<SnowCanvasHandle | null>(null);

  const [config, setConfig] = useState<SnowConfig>(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('s');
    if (token) {
      return decodeSnowConfig(token, DEFAULT_SNOW_CONFIG);
    }
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return decodeSnowConfig(saved, DEFAULT_SNOW_CONFIG);
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_SNOW_CONFIG;
  });

  const [activePreset, setActivePreset] = useState<PresetId | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('s') ? null : 'blizzard';
  });
  const [windows, setWindows] = useState<DesktopWindowState[]>(INITIAL_WINDOWS);
  const [wallpapers, setWallpapers] = useState<WallpaperOption[]>(INITIAL_WALLPAPERS);
  const [selectedWallpaperId, setSelectedWallpaperId] = useState<string>(() =>
    config.theme === 'autumn' ? 'autumn' : 'alpine'
  );
  const [telemetry, setTelemetry] = useState<SnowTelemetry>({
    activeFlakes: 680,
    accumulatedMm: 0,
    fps: 60,
  });

  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.35);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [msgCopied, setMsgCopied] = useState(false);
  const [nextSweepSeconds, setNextSweepSeconds] = useState<number | null>(null);

  // Persist user tweaks cleanly in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, encodeSnowConfig(config));
    } catch {
      // Ignore storage errors
    }
  }, [config]);

  // Trigger automatic Windows app download or friendly banner when opening a shared link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('dl') === '1') {
      downloadWindowsZip(config);
      setDownloadNotice(
        'FrostScreen-Windows.zip downloaded! Extract it and double-click FrostScreen.bat to open FrostScreen right away.'
      );
    } else if (params.has('s')) {
      setDownloadNotice(
        'Opened a shared FrostScreen setup — preview it live on Windows 11 below or click Get Windows App.'
      );
    }
    // Run once on initial mount for shared download links
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync wind slider to WebAudio wind filter
  useEffect(() => {
    winterAudio.setWindIntensity(config.windSpeed);
  }, [config.windSpeed]);

  // Penguin auto-sweep timer countdown
  useEffect(() => {
    if (config.penguinTimerMinutes === 0) {
      setNextSweepSeconds(null);
      return;
    }

    const totalSec = config.penguinTimerMinutes * 60;
    setNextSweepSeconds(totalSec);

    const intervalId = window.setInterval(() => {
      setNextSweepSeconds((prev) => {
        if (prev === null) return null;
        if (config.paused) return prev;
        if (prev <= 1) {
          canvasRef.current?.sweepWithPenguin();
          return totalSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(intervalId);
  }, [config.penguinTimerMinutes, config.paused]);

  // Clean up audio on unmount
  useEffect(() => {
    return () => {
      winterAudio.stop();
    };
  }, []);

  const handleToggleAudio = () => {
    if (audioPlaying) {
      winterAudio.stop();
      setAudioPlaying(false);
    } else {
      winterAudio.start(audioVolume);
      winterAudio.setWindIntensity(config.windSpeed);
      setAudioPlaying(true);
    }
  };

  const handleAudioVolumeChange = (val: number) => {
    setAudioVolume(val);
    winterAudio.setVolume(val);
  };

  const handleApplyPreset = (presetId: PresetId) => {
    setActivePreset(presetId);
    setConfig((prev) => ({
      ...prev,
      ...PRESETS[presetId],
    }));
  };

  const handleConfigChange: React.Dispatch<React.SetStateAction<SnowConfig>> = (updater) => {
    setActivePreset(null);
    setConfig(updater);
  };

  const handleThemeChange = (theme: AppTheme) => {
    setConfig((prev) => ({ ...prev, theme }));
    setSelectedWallpaperId((prevId) => {
      if (prevId.startsWith('custom-')) return prevId;
      return theme === 'autumn' ? 'autumn' : 'alpine';
    });
  };

  const handleResetDefaults = () => {
    setActivePreset('blizzard');
    setConfig(DEFAULT_SNOW_CONFIG);
    setSelectedWallpaperId('alpine');
  };

  const handleShuffleShapes = () => {
    const allShapes: FlakeShape[] = ['circle', 'star', 'geometric', 'crystal', 'pixel', 'bokeh'];
    setActivePreset(null);
    setConfig((prev) => {
      if (!prev.mixedShapes) {
        const shuffled = [...allShapes].sort(() => Math.random() - 0.5).slice(0, 3);
        return {
          ...prev,
          mixedShapes: true,
          flakeShape: shuffled[0],
          enabledShapes: shuffled,
        };
      }
      const nextEnabled =
        prev.enabledShapes.length >= 2
          ? prev.enabledShapes
          : [...allShapes].sort(() => Math.random() - 0.5).slice(0, 3);
      return {
        ...prev,
        mixedShapes: true,
        enabledShapes: nextEnabled,
      };
    });
    window.requestAnimationFrame(() => {
      canvasRef.current?.randomizeShapes();
    });
  };

  const handleUploadWallpaper = (dataUrl: string, fileName: string) => {
    const customId = `custom-${Date.now()}`;
    const customOption: WallpaperOption = {
      id: customId,
      name: fileName,
      src: dataUrl,
      fallbackGradient: 'linear-gradient(160deg, #0f172a 0%, #1e293b 100%)',
    };
    setWallpapers((prev) => [...prev.slice(0, 4), customOption]);
    setSelectedWallpaperId(customId);
  };

  const openOrFocusWindow = (id: DesktopWindowState['id']) => {
    setWindows((prev) => {
      const maxZ = Math.max(10, ...prev.map((w) => w.zIndex));
      return prev.map((w) =>
        w.id === id ? { ...w, isOpen: true, isMinimized: false, zIndex: maxZ + 1 } : w
      );
    });
  };

  const handlePrimaryWindowsDownload = () => {
    downloadWindowsZip(config);
    setDownloadNotice(
      'FrostScreen-Windows.zip downloaded — extract it and double-click FrostScreen.bat to open FrostScreen directly.'
    );
  };

  const handleCopyAutoDownloadLink = async () => {
    const shareUrl = buildShareUrl(config, true);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2200);
    } catch {
      setExportModalOpen(true);
    }
  };

  const handleCopyShareMessage = async () => {
    try {
      await navigator.clipboard.writeText(buildShareMessage(config));
      setMsgCopied(true);
      window.setTimeout(() => setMsgCopied(false), 2200);
    } catch {
      setExportModalOpen(true);
    }
  };

  const handleNativeShare = async () => {
    const shareUrl = buildShareUrl(config, true);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'FrostScreen — Windows 10/11 Desktop Snow',
          text: 'Download FrostScreen (snow, penguin duo & snowman on your Windows desktop).',
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unavailable -> fallback to clipboard
      }
    }
    await handleCopyAutoDownloadLink();
  };

  const handlePenguinSweep = () => {
    canvasRef.current?.sweepWithPenguin();
    if (config.penguinTimerMinutes > 0) {
      setNextSweepSeconds(config.penguinTimerMinutes * 60);
    }
  };

  const activeWallpaper =
    wallpapers.find((w) => w.id === selectedWallpaperId) ?? wallpapers[0];

  return (
    <div
      data-theme={config.theme}
      className="flex min-h-screen flex-col bg-[#0B0D12] text-zinc-100"
    >
      {/* Strict 3-Zone Top Bar */}
      <header className="flex items-center justify-between gap-8 border-b border-white/[0.08] bg-[#0E1117] px-6 py-3">
        {/* Zone 1: Single-element brand anchor with app icon */}
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src="/frostscreen-icon.svg"
            alt="FrostScreen app icon"
            className="h-7 w-7 rounded-md shrink-0"
          />
          <span className="font-display text-lg font-semibold tracking-[-0.02em] text-white whitespace-nowrap">
            FrostScreen
          </span>
        </div>

        {/* Zone 2: 4 concise single-line navigation controls */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
          <button
            type="button"
            onClick={() => openOrFocusWindow('notes')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Notes Window
          </button>
          <button
            type="button"
            onClick={() => openOrFocusWindow('weather')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Weather Monitor
          </button>
          <button
            type="button"
            onClick={handleToggleAudio}
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {audioPlaying ? 'Mute Audio' : 'Winter Audio'}
          </button>
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Share & Download
          </button>
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handlePrimaryWindowsDownload}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-sky-300 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Get Windows App</span>
          </button>
        </div>
      </header>

      {/* Download & Quick Share banner */}
      {downloadNotice && (
        <div className="border-b border-white/10 bg-[#131822] px-6 py-2.5 text-xs text-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <span>{downloadNotice}</span>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryWindowsDownload}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white whitespace-nowrap"
            >
              <FileArchive className="h-3.5 w-3.5" />
              <span>Download .zip</span>
            </button>
            <button
              type="button"
              onClick={() => {
                downloadDirectBat(config);
                setDownloadNotice(
                  'FrostScreen.bat downloaded! Double-click it (More info -> Run anyway if prompted) to open FrostScreen directly.'
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/12 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-sky-300" />
              <span>Direct Open (.bat)</span>
            </button>
            <a
              href="/FrostScreen.ico"
              download="FrostScreen.ico"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/12 whitespace-nowrap"
            >
              <img src="/frostscreen-icon.svg" alt="" className="h-3.5 w-3.5 rounded-[2px]" />
              <span>App Icon (.ico)</span>
            </a>
            <button
              type="button"
              onClick={() => void handleCopyAutoDownloadLink()}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/12 whitespace-nowrap"
            >
              {linkCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Link Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5 text-sky-300" />
                  <span>Copy Download Link</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyShareMessage()}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/12 whitespace-nowrap"
            >
              {msgCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Message Copied</span>
                </>
              ) : (
                <>
                  <MessageSquareText className="h-3.5 w-3.5 text-sky-300" />
                  <span>Copy WhatsApp Message</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/12 whitespace-nowrap"
            >
              <Share2 className="h-3.5 w-3.5 text-sky-300" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-sky-300/30 bg-sky-400/10 px-2.5 py-1 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-400/20 whitespace-nowrap"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>QR &amp; Share Options</span>
            </button>
            <button
              type="button"
              aria-label="Dismiss banner"
              onClick={() => setDownloadNotice(null)}
              className="ml-1 rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Two-Zone Workspace */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 p-4 lg:h-[calc(100vh-58px)] lg:flex-row">
        {/* Left/Main Zone: Interactive Windows 11 Desktop Stage */}
        <section className="min-h-[540px] flex-1 min-w-0">
          <DesktopStage
            config={config}
            setConfig={handleConfigChange}
            windows={windows}
            setWindows={setWindows}
            wallpaper={activeWallpaper}
            telemetry={telemetry}
            onTelemetry={setTelemetry}
            audioPlaying={audioPlaying}
            audioVolume={audioVolume}
            onToggleAudio={handleToggleAudio}
            onAudioVolumeChange={handleAudioVolumeChange}
            onApplyPreset={handleApplyPreset}
            onOpenExport={() => setExportModalOpen(true)}
            onSweepPenguin={handlePenguinSweep}
            canvasRef={canvasRef}
          />
        </section>

        {/* Right Zone: Snow Studio Control Deck */}
        <section className="w-full shrink-0 lg:w-[348px] xl:w-[372px]">
          <ControlDeck
            config={config}
            setConfig={handleConfigChange}
            onThemeChange={handleThemeChange}
            activePreset={activePreset}
            onApplyPreset={handleApplyPreset}
            wallpapers={wallpapers}
            selectedWallpaperId={selectedWallpaperId}
            onSelectWallpaper={setSelectedWallpaperId}
            onUploadWallpaper={handleUploadWallpaper}
            onShakeSnow={() => canvasRef.current?.shakeSnow()}
            onMeltAll={() => canvasRef.current?.meltAll()}
            onClearAllSnow={() => canvasRef.current?.clearAllSnow()}
            onShuffleShapes={handleShuffleShapes}
            onPenguinSweep={handlePenguinSweep}
            onOpenShare={() => setExportModalOpen(true)}
            onResetDefaults={handleResetDefaults}
            nextSweepSeconds={nextSweepSeconds}
          />
        </section>
      </main>

      {/* Native Windows Export Modal */}
      <WindowsExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        config={config}
      />

      <AppUpdater repo="MOSdevelop/Flitskaarten" currentVersion="3.0.0-alpha.7" appName="Flitskaarten" />
    </div>
  );
}
