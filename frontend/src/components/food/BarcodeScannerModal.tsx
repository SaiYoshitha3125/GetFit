import { useEffect, useId, useState, type FormEvent } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Barcode, Camera, X } from "lucide-react";
import { Button, ErrorBanner } from "../ui/Primitives";

interface BarcodeScannerModalProps {
  onDetected: (barcode: string) => void;
  onClose: () => void;
}

export function BarcodeScannerModal({ onDetected, onClose }: BarcodeScannerModalProps) {
  const scannerId = `barcode-reader-${useId().replace(/:/g, "")}`;
  const [manualCode, setManualCode] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  useEffect(() => {
    let mounted = true;
    const html5QrCode = new Html5Qrcode(scannerId);

    const startScanner = async () => {
      try {
        await html5QrCode.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 120 } },
          (decodedText) => {
            if (!mounted) return;
            void html5QrCode.stop().catch(() => {});
            onDetected(decodedText);
          },
          () => {
            // Ignore per-frame miss callbacks
          }
        );
        if (mounted) setCameraActive(true);
      } catch {
        if (mounted) {
          setCameraError(
            "Camera unavailable or permission denied. Enter the barcode digits manually below."
          );
        }
      }
    };

    void startScanner();

    return () => {
      mounted = false;
      if (html5QrCode.isScanning) {
        void html5QrCode.stop().catch(() => {});
      }
    };
  }, [onDetected, scannerId]);

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.replace(/\D/g, "");
    if (cleaned.length >= 6) {
      onDetected(cleaned);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold">
            <Barcode className="w-5 h-5 text-emerald-500" />
            <span>Scan Food Barcode</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close barcode scanner"
            className="w-10 h-10 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl overflow-hidden bg-slate-950 min-h-[210px] flex items-center justify-center relative">
          <div id={scannerId} className="w-full" />
          {!cameraActive && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 text-xs gap-2">
              <Camera className="w-6 h-6 animate-pulse" />
              <span>Starting rear camera...</span>
            </div>
          )}
        </div>

        {cameraError && <ErrorBanner message={cameraError} />}

        <form onSubmit={handleManualSubmit} className="flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Or type EAN/UPC barcode..."
            className="flex-1 min-h-[48px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
          <Button type="submit" disabled={manualCode.replace(/\D/g, "").length < 6}>
            Lookup
          </Button>
        </form>
      </div>
    </div>
  );
}
