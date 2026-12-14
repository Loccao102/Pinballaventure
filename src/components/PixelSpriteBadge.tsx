import React, { useEffect, useRef } from 'react';
import { drawPixelSprite, PixelMatrix } from '../core/pixelSprites';

interface PixelSpriteBadgeProps {
  matrix: PixelMatrix;
  altMatrix?: PixelMatrix;
  palette: Record<string, string>;
  width: number;
  height: number;
  scale: number;
  dimmed?: boolean;
  animateMs?: number;
  className?: string;
}

/** Hiển thị sprite 16-bit Pixel Art sắc nét (tĩnh hoặc hoạt ảnh 2 frame) trên UI React */
export const PixelSpriteBadge: React.FC<PixelSpriteBadgeProps> = ({
  matrix,
  altMatrix,
  palette,
  width,
  height,
  scale,
  dimmed = false,
  animateMs = 420,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = (useAlt: boolean) => {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = dimmed ? 0.55 : 1;
      drawPixelSprite(
        ctx,
        useAlt && altMatrix ? altMatrix : matrix,
        palette,
        width / 2,
        height / 2,
        scale
      );
      ctx.globalAlpha = 1;
    };

    render(false);
    if (!altMatrix || dimmed) return;

    let toggle = false;
    const timer = window.setInterval(() => {
      toggle = !toggle;
      render(toggle);
    }, animateMs);
    return () => window.clearInterval(timer);
  }, [matrix, altMatrix, palette, width, height, scale, dimmed, animateMs]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={`pixel-canvas shrink-0 ${dimmed ? 'grayscale opacity-60' : ''} ${className}`}
      style={{ width, height }}
    />
  );
};
