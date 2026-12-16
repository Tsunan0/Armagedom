import React from 'react';
import {
  Box,
  Compass,
  Image as ImageIcon,
  Lock,
  RotateCcw,
  RotateCw,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useSpriteStore } from '../game/spriteStore';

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
  const { arenaRenderMode, setArenaRenderMode } = useSpriteStore();
  const is25d = arenaRenderMode === 'billboard_25d';

  return (
    <div
      className="pointer-events-auto ro-hud-bar fixed bottom-3 right-3 z-20 rounded-xl p-1.5"
      role="group"
      aria-label="Controles de Câmera e Exibição"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setArenaRenderMode(is25d ? 'models_3d' : 'billboard_25d')}
          title={
            is25d
              ? 'Modo 2.5D Estilo Ragnarok ativo (clique para alternar para Modelos 3D)'
              : 'Modo Modelos 3D ativo (clique para alternar para Billboards 2.5D estilo Ragnarok)'
          }
          aria-label="Alternar modo 2.5D e 3D"
          className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition cursor-pointer shrink-0 ${
            is25d
              ? 'border-[#f4cc6c]/80 bg-[#253c66] text-[#fde6a8] hover:bg-[#2f4c80]'
              : 'border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/60 hover:text-[#f4cc6c]'
          }`}
        >
          {is25d ? (
            <ImageIcon className="w-3.5 h-3.5 text-[#f4cc6c]" />
          ) : (
            <Box className="w-3.5 h-3.5 text-sky-300" />
          )}
          <span className="font-mono tabular-nums">{is25d ? '2.5D' : '3D'}</span>
        </button>

        <span className="h-4 w-px bg-[#2b446e] mx-0.5" />

        <button
          type="button"
          onClick={() => onRotateCamera(-1)}
          title="Girar Câmera para Esquerda (Q)"
          aria-label="Girar Câmera para Esquerda"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/65 hover:text-[#f4cc6c] transition cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onRotateCamera(1)}
          title="Girar Câmera para Direita (E)"
          aria-label="Girar Câmera para Direita"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/65 hover:text-[#f4cc6c] transition cursor-pointer shrink-0"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoomCamera(-2)}
          title="Aproximar Câmera"
          aria-label="Aproximar Câmera"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/65 hover:text-[#f4cc6c] transition cursor-pointer shrink-0"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoomCamera(2)}
          title="Afastar Câmera"
          aria-label="Afastar Câmera"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/65 hover:text-[#f4cc6c] transition cursor-pointer shrink-0"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onCenterCamera}
          title="Centralizar Câmera (C)"
          aria-label="Centralizar Câmera"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/65 hover:text-[#f4cc6c] transition cursor-pointer shrink-0"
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
              ? 'border-[#f4cc6c]/80 bg-[#253c66] text-[#fde6a8] hover:bg-[#2f4c80]'
              : 'border-[#33507f] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/65 hover:text-[#f4cc6c]'
          }`}
        >
          {cameraLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
};
