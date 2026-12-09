import React from 'react';
import { Compass, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';

interface CameraControlsBoxProps {
  onRotateCamera: (dir: 1 | -1) => void;
  onZoomCamera: (delta: number) => void;
  onCenterCamera: () => void;
}

export const CameraControlsBox: React.FC<CameraControlsBoxProps> = ({
  onRotateCamera,
  onZoomCamera,
  onCenterCamera,
}) => {
  return (
    <div
      className="pointer-events-auto fixed bottom-3 right-3 z-20 rounded-xl border border-[#4a3723] bg-[#14100d]/95 backdrop-blur-sm p-1.5 shadow-2xl"
      role="group"
      aria-label="Controles de Câmera"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onRotateCamera(-1)}
          title="Girar Câmera para Esquerda (Q)"
          aria-label="Girar Câmera para Esquerda"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#3a2b1d] bg-[#1b1511] text-[#d6cbb8] hover:border-amber-500/60 hover:text-amber-300 transition cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onRotateCamera(1)}
          title="Girar Câmera para Direita (E)"
          aria-label="Girar Câmera para Direita"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#3a2b1d] bg-[#1b1511] text-[#d6cbb8] hover:border-amber-500/60 hover:text-amber-300 transition cursor-pointer shrink-0"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoomCamera(-2)}
          title="Aproximar Câmera"
          aria-label="Aproximar Câmera"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#3a2b1d] bg-[#1b1511] text-[#d6cbb8] hover:border-amber-500/60 hover:text-amber-300 transition cursor-pointer shrink-0"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoomCamera(2)}
          title="Afastar Câmera"
          aria-label="Afastar Câmera"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#3a2b1d] bg-[#1b1511] text-[#d6cbb8] hover:border-amber-500/60 hover:text-amber-300 transition cursor-pointer shrink-0"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onCenterCamera}
          title="Centralizar Câmera (C)"
          aria-label="Centralizar Câmera"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#3a2b1d] bg-[#1b1511] text-[#d6cbb8] hover:border-amber-500/60 hover:text-amber-300 transition cursor-pointer shrink-0"
        >
          <Compass className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
