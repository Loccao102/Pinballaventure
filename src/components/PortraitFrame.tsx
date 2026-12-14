import React from 'react';
import { PIXEL_ASSET_URLS } from '../core/pixelSprites';

interface PortraitFrameProps {
  children: React.ReactNode;
  ambientBackdrop?: 'title' | 'dungeon' | 'none';
  className?: string;
}

/**
 * Khung máy dọc chuẩn Mobile-First (9:16).
 * - Trên điện thoại (< 520px): tràn viền 100vw x 100dvh, không cuộn thừa, tối ưu thao tác 1 tay.
 * - Trên PC / màn ngang: đặt trang trọng khung máy arcade dọc (max-w-[440px]) giữa nền hầm lò 16-bit.
 */
export const PortraitFrame: React.FC<PortraitFrameProps> = ({
  children,
  ambientBackdrop = 'dungeon',
  className = '',
}) => {
  const backdropUrl =
    ambientBackdrop === 'title'
      ? PIXEL_ASSET_URLS.titleArt
      : ambientBackdrop === 'dungeon'
        ? PIXEL_ASSET_URLS.dungeonMap
        : null;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#06080D] text-[#F1F3F8] flex items-center justify-center sm:py-3">
      {/* Nền hầm lò mờ bên ngoài khi xem trên màn hình ngang (PC / Tablet) */}
      {backdropUrl && (
        <div className="pointer-events-none fixed inset-0 z-0 hidden sm:block overflow-hidden bg-[#06080D]">
          <img
            src={backdropUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pixel-canvas w-full h-full object-cover opacity-25 scale-105"
          />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(9,12,18,0.55)_0%,rgba(5,7,11,0.95)_75%)]" />
        </div>
      )}

      {/* Khung dọc 9:16 Mobile-First */}
      <div
        data-testid="portrait-frame"
        className={`relative z-10 w-full h-[100dvh] sm:h-[min(96dvh,860px)] sm:max-w-[440px] flex flex-col overflow-hidden bg-[#0A0D15] sm:border-2 sm:border-[#2B3754] sm:rounded-sm sm:shadow-[0_0_64px_rgba(0,0,0,0.9)] ${className}`}
      >
        {children}
      </div>
    </div>
  );
};
