import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        onClick={handleClick}
        aria-label="Install app"
        className={
          compact
            ? 'h-11 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors'
            : 'w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors'
        }
      >
        {isInstallable ? <Download className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
        <span>{compact ? 'Install' : 'Install App on Phone'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm bg-[#131D31] border border-white/15 rounded-2xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-extrabold text-white">
                {isIOS ? 'Install on iPhone / iPad' : 'Install on Android'}
              </h3>
              <button
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-xs text-slate-200 leading-relaxed list-decimal list-inside">
                <li>Open the published game link in <strong>Safari</strong>.</li>
                <li>Tap the <strong>Share</strong> button in the toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Launch <strong>Don&apos;t Stop!</strong> fullscreen right from your home screen.</li>
              </ol>
            ) : (
              <div className="space-y-3 text-xs text-slate-200 leading-relaxed">
                <ol className="space-y-1.5 list-decimal list-inside">
                  <li>Open the published game URL in <strong>Chrome</strong> on your Android phone.</li>
                  <li>Tap the <strong>⋮ menu</strong> and choose <strong>Install app</strong> (or <strong>Add to Home screen</strong>).</li>
                  <li>It launches fullscreen and works offline with your saved progress.</li>
                </ol>
                <p className="text-[11px] text-amber-300 bg-slate-900/80 border border-amber-400/25 rounded-xl p-3">
                  Need a standalone <strong>.apk</strong> file? Open the published URL in <strong>PWABuilder.com</strong> and click <em>Package for Stores → Android</em> to generate a signed APK/AAB.
                </p>
              </div>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white font-bold text-xs cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
