import React, { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, X } from "lucide-react";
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

async function detectFaceOnDataUrl(dataUrl: string): Promise<boolean> {
  const faceapi = await ensureFaceApi();
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Rasm ochilmadi"));
    el.src = dataUrl;
  });
  const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 });
  const det = await faceapi.detectSingleFace(img, opts);
  return Boolean(det && det.score >= 0.45);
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
      const ok = await detectFaceOnDataUrl(cropped);
      if (!ok) {
        setErr("Yuz aniqlanmadi. Yuzingiz aniq ko‘rinadigan 3×4 rasm yuklang.");
        onChange(cropped, false);
        return;
      }
      onChange(cropped, true);
    } catch (e) {
      setErr((e as Error).message || "Tekshiruv xatosi");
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
      setErr("Kameraga ruxsat berilmadi");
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
    const reader = new FileReader();
    reader.onload = () => void process(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-foreground">3×4 profil rasmi (majburiy)</p>
      <p className="text-[12px] text-muted-foreground">
        Galereyadan tanlang yoki kamera orqali oling. Rasm 3×4 qirqiladi va yuz tekshiriladi.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>
          <ImagePlus className="mr-1.5 h-4 w-4" />
          Galereya
        </Button>
        {!camOn ? (
          <Button type="button" variant="outline" size="sm" onClick={startCam} disabled={busy}>
            <Camera className="mr-1.5 h-4 w-4" />
            Kamera
          </Button>
        ) : (
          <>
            <Button type="button" size="sm" onClick={snap} disabled={busy}>
              Suratga olish
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={stopCam}>
              <X className="h-4 w-4" />
            </Button>
          </>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => onFile(e.target.files?.[0] || null)}
        />
      </div>

      {!value && !camOn ? (
        <div className="flex h-[200px] w-[150px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-rose-300 bg-rose-50/60 text-center text-[11px] text-rose-700">
          3×4 rasm
          <br />
          majburiy
        </div>
      ) : null}

      {camOn ? (
        <div className="relative mx-auto w-full max-w-[240px] overflow-hidden rounded-xl bg-black">
          <video ref={videoRef} playsInline muted className="aspect-[3/4] w-full object-cover" />
          <div className="pointer-events-none absolute inset-4 rounded-lg border-2 border-white/70" />
        </div>
      ) : null}

      {busy ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Tekshirilmoqda…
        </p>
      ) : null}
      {err ? <p className="text-sm text-rose-600">{err}</p> : null}

      {value ? (
        <div className="flex items-end gap-3">
          <img
            src={value}
            alt="3x4"
            className={cn(
              "h-[160px] w-[120px] rounded-lg border object-cover",
              faceOk ? "border-emerald-500" : "border-rose-400",
            )}
          />
          <p className={cn("text-sm font-medium", faceOk ? "text-emerald-700" : "text-rose-600")}>
            {faceOk ? "Yuz tasdiqlandi ✓" : "Yuz tasdiqlanmadi"}
          </p>
        </div>
      ) : null}
    </div>
  );
}
