"use client";

import { useRef, useState, useCallback } from "react";

function gaussianBlur(data: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  const r = Math.floor(radius / 2);
  let src = new Float32Array(data);
  let dst = new Float32Array(data.length);

  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0, count = 0;
        for (let kx = -r; kx <= r; kx++) {
          const nx = Math.min(Math.max(x + kx, 0), width - 1);
          sum += src[y * width + nx];
          count++;
        }
        dst[y * width + x] = sum / count;
      }
    }
    const tmp = new Float32Array(dst);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0, count = 0;
        for (let ky = -r; ky <= r; ky++) {
          const ny = Math.min(Math.max(y + ky, 0), height - 1);
          sum += tmp[ny * width + x];
          count++;
        }
        dst[y * width + x] = sum / count;
      }
    }
    src = new Float32Array(dst);
  }

  const result = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i++) result[i] = Math.round(src[i]);
  return result;
}

function convertToSketch(imageSrc: string, intensity: number): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;

      const gray = new Uint8ClampedArray(data.length / 4);
      for (let i = 0; i < data.length; i += 4) {
        gray[i / 4] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }

      const inverted = new Uint8ClampedArray(gray.length);
      for (let i = 0; i < gray.length; i++) inverted[i] = 255 - gray[i];

      const blurred = gaussianBlur(inverted, canvas.width, canvas.height, intensity);

      const result = new Uint8ClampedArray(data.length);
      for (let i = 0; i < gray.length; i++) {
        const g = gray[i];
        const b = blurred[i];
        const val = b === 255 ? 255 : Math.min(255, (g * 255) / (255 - b));
        result[i * 4] = val;
        result[i * 4 + 1] = val;
        result[i * 4 + 2] = val;
        result[i * 4 + 3] = 255;
      }

      ctx.putImageData(new ImageData(result, canvas.width, canvas.height), 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.src = imageSrc;
  });
}

export default function Home() {
  const [originalSrc, setOriginalSrc] = useState<string | null>(null);
  const [sketchSrc, setSketchSrc] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [intensity, setIntensity] = useState(21);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processImage = useCallback(async (imageSrc: string, blurIntensity: number) => {
    setIsProcessing(true);
    setSketchSrc(null);
    const result = await convertToSketch(imageSrc, blurIntensity);
    setSketchSrc(result);
    setIsProcessing(false);
  }, []);

  const handleFile = (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const src = e.target?.result as string;
      setOriginalSrc(src);
      processImage(src, intensity);
    };
    reader.readAsDataURL(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleReprocess = () => {
    if (originalSrc) processImage(originalSrc, intensity);
  };

  const handleDownload = () => {
    if (!sketchSrc) return;
    const a = document.createElement("a");
    a.href = sketchSrc;
    a.download = "pencil-sketch.png";
    a.click();
  };

  return (
    <main className="min-h-screen bg-gray-50 flex flex-col items-center py-12 px-4">
      <div className="w-full max-w-4xl">
        <div className="text-center mb-10">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">✏️ Pencil Sketch Converter</h1>
          <p className="text-gray-500 text-lg">写真を鉛筆画に変換するツール</p>
        </div>

        <div
          className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-colors mb-6 ${
            isDragging
              ? "border-blue-500 bg-blue-50"
              : "border-gray-300 bg-white hover:border-blue-400 hover:bg-blue-50"
          }`}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleInputChange} />
          <div className="text-5xl mb-3">📁</div>
          <p className="text-gray-600 font-medium text-lg">
            クリックまたはドラッグ＆ドロップで画像をアップロード
          </p>
          <p className="text-gray-400 text-sm mt-1">JPG, PNG, WebP など対応</p>
        </div>

        {originalSrc && (
          <div className="bg-white rounded-2xl p-5 mb-6 shadow-sm">
            <label className="block text-gray-700 font-medium mb-2">
              ぼかし強度:{" "}
              <span className="text-blue-600 font-bold">{intensity}</span>
            </label>
            <input
              type="range"
              min={3}
              max={51}
              step={2}
              value={intensity}
              onChange={(e) => setIntensity(Number(e.target.value))}
              className="w-full accent-blue-500"
            />
            <div className="flex justify-between text-xs text-gray-400 mt-1">
              <span>シャープ (3)</span>
              <span>ソフト (51)</span>
            </div>
            <button
              onClick={handleReprocess}
              disabled={isProcessing}
              className="mt-3 px-5 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 transition-colors text-sm font-medium"
            >
              再変換
            </button>
          </div>
        )}

        {originalSrc && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
              <div className="px-5 py-3 border-b border-gray-100">
                <h2 className="font-semibold text-gray-700">元の画像</h2>
              </div>
              <img src={originalSrc} alt="Original" className="w-full object-contain max-h-96" />
            </div>

            <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
              <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
                <h2 className="font-semibold text-gray-700">鉛筆画</h2>
                {sketchSrc && (
                  <button
                    onClick={handleDownload}
                    className="text-sm px-4 py-1.5 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors font-medium"
                  >
                    ダウンロード
                  </button>
                )}
              </div>
              <div className="flex items-center justify-center min-h-48 bg-gray-50">
                {isProcessing ? (
                  <div className="text-center">
                    <div className="inline-block w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-2" />
                    <p className="text-gray-500 text-sm">変換中...</p>
                  </div>
                ) : sketchSrc ? (
                  <img src={sketchSrc} alt="Pencil Sketch" className="w-full object-contain max-h-96" />
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
