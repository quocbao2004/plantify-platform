import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { ModalCommon } from "@/components/common/ModalCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { LABELS } from "@/constants/labels";

const T = LABELS.staff;

interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

interface QrCameraScannerProps {
  open: boolean;
  onClose: () => void;
  /** Nội dung mã QR đầu tiên đọc được; modal tự đóng sau đó. */
  onDetected: (text: string) => void;
}

/** Mở camera (ưu tiên camera sau) và đọc mã QR dán trên chậu cây. */
export function QrCameraScanner({ open, onClose, onDetected }: QrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    // Chrome trên Android / macOS có sẵn BarcodeDetector; trình duyệt khác dùng jsQR.
    const Native = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    const detector = Native ? new Native({ formats: ["qr_code"] }) : null;

    const finish = (text: string) => {
      stopped = true;
      onDetected(text);
    };

    const tick = async () => {
      const video = videoRef.current;
      if (stopped || !video) return;
      if (video.readyState >= video.HAVE_ENOUGH_DATA && video.videoWidth) {
        try {
          if (detector) {
            const [code] = await detector.detect(video);
            if (code?.rawValue) return finish(code.rawValue);
          } else if (context) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const image = context.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
            if (code?.data) return finish(code.data);
          }
        } catch {
          // Khung hình lỗi thì bỏ qua, đọc khung sau.
        }
      }
      frame = requestAnimationFrame(() => void tick());
    };

    if (!navigator.mediaDevices?.getUserMedia) {
      setError(T.QR_CAMERA_UNSUPPORTED);
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then((media) => {
        if (stopped) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = media;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = media;
        void video.play().catch(() => undefined);
        frame = requestAnimationFrame(() => void tick());
      })
      .catch(() => setError(T.QR_CAMERA_DENIED));

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [open, onDetected]);

  return (
    <ModalCommon open={open} onClose={onClose} title={T.QR_SCAN_TITLE} className="w-full max-w-md">
      <div className="space-y-3 pt-2 text-sm">
        {error ? (
          <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-700">
            {error}
          </p>
        ) : (
          <>
            <div className="relative overflow-hidden rounded-xl bg-black">
              <video ref={videoRef} className="aspect-square w-full object-cover" muted playsInline />
              <div className="pointer-events-none absolute inset-[18%] rounded-xl border-2 border-white/80" />
            </div>
            <p className="text-center text-xs text-surface-500">{T.QR_SCAN_HELP}</p>
          </>
        )}
        <div className="flex justify-end">
          <ButtonCommon variant="outline" size="sm" onClick={onClose}>
            {LABELS.common.CLOSE}
          </ButtonCommon>
        </div>
      </div>
    </ModalCommon>
  );
}
