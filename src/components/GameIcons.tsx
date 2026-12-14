import React from 'react';

interface IconProps {
  className?: string;
}

/** Biểu tượng Lò Rèn chính cho Title Screen */
export const ForgeEmblem: React.FC<IconProps> = ({ className = 'w-14 h-14' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <path
      d="M32 4L56 17V47L32 60L8 47V17L32 4Z"
      fill="#1A2030"
      stroke="#F5A623"
      strokeWidth="2.5"
    />
    <path
      d="M32 10L50 20V44L32 54L14 44V20L32 10Z"
      fill="#111622"
      stroke="#3B4560"
      strokeWidth="1.5"
    />
    {/* Cốt lõi năng lượng & 3 quỹ đạo đại diện cho 3 game */}
    <circle cx="32" cy="32" r="9" fill="#F5A623" stroke="#0E1118" strokeWidth="2.5" />
    <circle cx="32" cy="32" r="4" fill="#FFF4D2" />
    <path d="M32 14V21M32 43V50M16 24L22 27.5M42 36.5L48 40M48 24L42 27.5M22 36.5L16 40" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="32" cy="14" r="3" fill="#22D3EE" />
    <circle cx="48" cy="40" r="3" fill="#F97316" />
    <circle cx="16" cy="40" r="3" fill="#22C55E" />
  </svg>
);

export const SwordIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M19 3L14 4L6 12L12 18L20 10L21 5L19 3Z" fill="#E2E8F0" stroke="#0E1118" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M10 14L5 19" stroke="#F5A623" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M7 11L13 17" stroke="#F5A623" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const LightningIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M13 2L4 14H11L10 22L20 10H13L13 2Z" fill="#22D3EE" stroke="#0E1118" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);

export const FireIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2C12 2 18 7.5 18 13.2C18 17.2 15.3 20.5 12 21C8.7 20.5 6 17.2 6 13.2C6 10.6 7.5 8 8.8 6.8C8.8 9 10.2 10 10.2 10C10.2 6.8 12 2 12 2Z"
      fill="#F97316"
      stroke="#0E1118"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="M12 12C13.5 13.5 14 15.2 14 16.5C14 18 13.1 19 12 19C10.9 19 10 18 10 16.5C10 15.2 10.7 13.6 12 12Z" fill="#FDE047" />
  </svg>
);

export const ShieldIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3L4 6.5V12C4 16.8 7.4 20.4 12 22C16.6 20.4 20 16.8 20 12V6.5L12 3Z"
      fill="#22C55E"
      stroke="#0E1118"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="M12 6.5V18.5" stroke="#DCFCE7" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const SpringIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="4" width="16" height="4" rx="1.5" fill="#F5B700" stroke="#0E1118" strokeWidth="1.6" />
    <path d="M7 9L17 12L7 15L17 18" stroke="#F5B700" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="5" y="18" width="14" height="3" rx="1" fill="#94A3B8" stroke="#0E1118" strokeWidth="1.5" />
  </svg>
);

export const SplitIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="8" cy="14" r="5" fill="#F5B700" stroke="#0E1118" strokeWidth="1.8" />
    <circle cx="16" cy="9" r="5" fill="#FDE047" stroke="#0E1118" strokeWidth="1.8" />
  </svg>
);

export const PrismIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 3L21 19H3L12 3Z" fill="#F5B700" stroke="#0E1118" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M12 8L16.5 16H7.5L12 8Z" fill="#FEF08A" />
  </svg>
);

export const CoreIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="8" fill="#F5A623" stroke="#0E1118" strokeWidth="1.8" />
    <circle cx="12" cy="12" r="3.5" fill="#FFF7D6" />
  </svg>
);

export const GearIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="6" fill="#94A3B8" stroke="#0E1118" strokeWidth="1.8" />
    <path d="M12 3V6M12 18V21M3 12H6M18 12H21M5.6 5.6L7.8 7.8M16.2 16.2L18.4 18.4M18.4 5.6L16.2 7.8M7.8 16.2L5.6 18.4" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="12" cy="12" r="2.2" fill="#0E1118" />
  </svg>
);

export const CannonIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="8" y="3" width="8" height="12" rx="2" fill="#E84855" stroke="#0E1118" strokeWidth="1.8" />
    <circle cx="12" cy="16" r="5" fill="#475569" stroke="#0E1118" strokeWidth="1.8" />
    <circle cx="12" cy="16" r="2" fill="#F5A623" />
  </svg>
);

export const BowIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 17C5 9 10 5 18 5" stroke="#22D3EE" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M5 17L18 5" stroke="#94A3B8" strokeWidth="1.4" />
    <path d="M8 18L19 7M19 7H14.5M19 7V11.5" stroke="#F5B700" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const HammerIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="4" width="16" height="7" rx="1.5" fill="#F97316" stroke="#0E1118" strokeWidth="1.8" />
    <rect x="10.2" y="11" width="3.6" height="10" rx="1" fill="#CBD5E1" stroke="#0E1118" strokeWidth="1.6" />
  </svg>
);
