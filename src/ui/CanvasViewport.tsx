import { useEffect, useRef } from 'react';
import { WorldController } from '../world/worldController';

interface CanvasViewportProps {
  onControllerReady: (ctrl: WorldController | null) => void;
}

export function CanvasViewport({ onControllerReady }: CanvasViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controller = new WorldController(canvas);
    onControllerReady(controller);

    return () => {
      onControllerReady(null);
      controller.dispose();
    };
  }, [onControllerReady]);

  return <canvas ref={canvasRef} className="babylon-canvas" />;
}
