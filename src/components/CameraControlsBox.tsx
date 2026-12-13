import React from 'react';
import { Compass, Lock, RotateCcw, RotateCw, Unlock, ZoomIn, ZoomOut } from 'lucide-react';

interface CameraControlsBoxProps {
  cameraLocked: boolean;
  onToggleCameraLock: () => void;
  onRotateCamera: (dir: 1 | -1) => void;
  onZoomCamera: (delta: number) => void;
  onCenterCamera: () => void;
}

export const CameraControlsBox: React.FC<CameraControlsBoxProps> = ({
  cameraLocked,
  onToggleCameraLock,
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
        <button
          type="button"
          onClick={onToggleCameraLock}
          title={
            cameraLocked
              ? 'Câmera Travada no Personagem (clique para destravar)'
              : 'Câmera Destravada (clique para travar no personagem)'
          }
          aria-label={cameraLocked ? 'Destravar Câmera' : 'Travar Câmera'}
          aria-pressed={cameraLocked}
          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer shrink-0 ${
            cameraLocked
              ? 'border-amber-500/75 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
              : 'border-[#3a2b1d] bg-[#1b1511] text-[#d6cbb8] hover:border-amber-500/60 hover:text-amber-300'
          }`}
        >
          {cameraLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
};
