import React, { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ImagePlus, Loader2, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const FACE_API_SRC = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js";
const MODEL_URL = "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@0.22.2/weights";

async function ensureFaceApi() {
  const w = window as any;
  if (!w.faceapi) {
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = FACE_API_SRC;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Face API yuklanmadi"));
      document.head.appendChild(s);
    });
  }
  const faceapi = w.faceapi;
  if (!faceapi.nets.tinyFaceDetector.params) {
    await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
  }
  return faceapi;
}

/** Yumshoq preview — rad etmaydi; yakuniy qaror server/Gemini da */
async function softDetectFace(dataUrl: string): Promise<boolean | null> {
  try {
    const faceapi = await ensureFaceApi();
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Rasm ochilmadi"));
      el.src = dataUrl;
    });
    const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.2 });
    const det = await faceapi.detectSingleFace(img, opts);
    if (det && det.score >= 0.2) return true;
    // Past threshold bilan qayta urinish
    const soft = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.1 });
    const det2 = await faceapi.detectSingleFace(img, soft);
    return Boolean(det2);
  } catch {
    // Kutubxona ishlamasa — serverga qoldiramiz
    return null;
  }
}

function cropTo3x4(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const targetW = 450;
      const targetH = 600;
      const srcR = img.width / img.height;
      const dstR = targetW / targetH;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (srcR > dstR) {
        sw = img.height * dstR;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / dstR;
        sy = (img.height - sh) / 2;
      }
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas yo‘q"));
        return;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
      resolve(canvas.toDataURL("image/jpeg", 0.92));
    };
    img.onerror = () => reject(new Error("Rasm ochilmadi"));
    img.src = dataUrl;
  });
}

export function PhotoCapture({
  value,
  faceOk,
  onChange,
}: {
  value: string | null;
  faceOk: boolean;
  onChange: (dataUrl: string, faceOk: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [camOn, setCamOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const process = async (raw: string) => {
    setBusy(true);
    setErr(null);
    try {
      const cropped = await cropTo3x4(raw);
      // Preview yumshoq; har doim serverga yuborish uchun true beramiz
      // (yakuniy yuz tekshiruvi Gemini da)
      const preview = await softDetectFace(cropped);
      if (preview === false) {
        // Hali ham yuboramiz — server qabul qilishi mumkin
        setErr(null);
      }
      onChange(cropped, true);
    } catch (e) {
      setErr((e as Error).message || "Rasm ochilmadi");
    } finally {
      setBusy(false);
    }
  };

  const startCam = async () => {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      setCamOn(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setErr("Kameraga ruxsat berilmadi — Galereyadan yuklang");
    }
  };

  const stopCam = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
  };

  const snap = () => {
    const v = videoRef.current;
    if (!v) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth || 480;
    canvas.height = v.videoHeight || 640;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(v, 0, 0);
    stopCam();
    void process(canvas.toDataURL("image/jpeg", 0.95));
  };

  const onFile = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErr("Faqat rasm fayli yuklang");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => void process(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  const openGallery = () => fileRef.current?.click();
  const missing = !value || !faceOk;

  return (
    <div
      className={cn(
        "space-y-3 rounded-2xl border-2 p-3 sm:p-4",
        missing ? "border-rose-400 bg-rose-50/70" : "border-emerald-400 bg-emerald-50/50",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">
            3×4 profil rasmi <span className="text-rose-600">*</span>
          </p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Galereyadan tanlang yoki kamera orqali oling. Avtomatik 3×4 qirqiladi.
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-wide",
            missing ? "bg-rose-600 text-white" : "bg-emerald-600 text-white",
          )}
        >
          {missing ? "Majburiy" : "Tayyor"}
        </span>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0] || null);
          e.target.value = "";
        }}
      />

      {camOn ? (
        <div className="space-y-3">
          <div className="relative mx-auto w-full max-w-[260px] overflow-hidden rounded-2xl bg-black shadow">
            <video ref={videoRef} playsInline muted className="aspect-[3/4] w-full object-cover" />
            <div className="pointer-events-none absolute inset-3 rounded-xl border-2 border-dashed border-white/80" />
            <p className="absolute bottom-2 left-0 right-0 text-center text-[11px] font-medium text-white drop-shadow">
              Yuzingizni ramka ichiga joylashtiring
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" className="h-12 bg-[#0b3a5c]" onClick={snap} disabled={busy}>
              <Camera className="mr-2 h-5 w-5" />
              Suratga olish
            </Button>
            <Button type="button" variant="outline" className="h-12" onClick={stopCam}>
              <X className="mr-2 h-4 w-4" />
              Bekor
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <button
            type="button"
            disabled={busy}
            onClick={openGallery}
            className={cn(
              "relative mx-auto flex aspect-[3/4] w-[150px] shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition sm:mx-0",
              value
                ? faceOk
                  ? "border-emerald-500 bg-white"
                  : "border-rose-400 bg-white"
                : "border-rose-400 bg-white hover:border-rose-500 hover:bg-rose-50",
            )}
          >
            {value ? (
              <>
                <img src={value} alt="3x4" className="absolute inset-0 h-full w-full object-cover" />
                <span
                  className={cn(
                    "absolute bottom-0 left-0 right-0 py-1 text-center text-[10px] font-semibold text-white",
                    faceOk ? "bg-emerald-600/90" : "bg-rose-600/90",
                  )}
                >
                  {faceOk ? "Yuz OK" : "Tekshiruv…"}
                </span>
              </>
            ) : (
              <>
                <ImagePlus className="mb-2 h-8 w-8 text-rose-500" />
                <span className="px-2 text-center text-[11px] font-semibold text-rose-700">3×4 rasm yuklang</span>
                <span className="mt-1 text-[10px] text-rose-500">bosing</span>
              </>
            )}
          </button>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                className="h-12 border-[#0b3a5c]/30 bg-white text-[#0b3a5c] hover:bg-slate-50"
                onClick={openGallery}
                disabled={busy}
              >
                <ImagePlus className="mr-2 h-5 w-5" />
                Galereyadan
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-12 border-[#0b3a5c]/30 bg-white text-[#0b3a5c] hover:bg-slate-50"
                onClick={startCam}
                disabled={busy}
              >
                <Camera className="mr-2 h-5 w-5" />
                Kameradan
              </Button>
            </div>

            {value ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 px-2 text-slate-600"
                onClick={openGallery}
                disabled={busy}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Boshqa rasm tanlash
              </Button>
            ) : (
              <p className="text-[12px] leading-relaxed text-rose-700">
                Rasm yuklanmasa anketa topshirilmaydi. Yuz aniq, yorug‘ fonli bo‘lsin.
              </p>
            )}

            {faceOk && value ? (
              <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                3×4 rasm qabul qilindi — PDF ga qo‘yiladi
              </p>
            ) : null}
          </div>
        </div>
      )}

      {busy ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Tekshirilmoqda…
        </p>
      ) : null}
      {err ? <p className="rounded-lg bg-rose-100 px-3 py-2 text-sm text-rose-800">{err}</p> : null}
    </div>
  );
}
