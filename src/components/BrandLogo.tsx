import { useState } from 'react';
import { cn } from '../lib/utils';

export interface BrandLogoProps {
  compact?: boolean;
  darkSurface?: boolean;
  logoUrl?: string;
  brandName?: string;
  className?: string;
}

const DEFAULT_BRAND_NAME =
  (import.meta.env.VITE_BRAND_NAME as string | undefined)?.trim() || 'Cloud-Native ERP';
const DEFAULT_LOGO_URL =
  (import.meta.env.VITE_BRAND_LOGO_URL as string | undefined)?.trim() || '';

export function BrandLogo({
  compact = false,
  darkSurface = true,
  logoUrl = DEFAULT_LOGO_URL,
  brandName = DEFAULT_BRAND_NAME,
  className,
}: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 select-none min-w-0', className)}>
      {logoUrl && !imgFailed ? (
        <img
          src={logoUrl}
          alt={brandName}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-8 w-8 rounded object-contain shrink-0 bg-white/10 p-0.5"
        />
      ) : (
        <div
          aria-hidden="true"
          className={cn(
            'h-8 w-8 rounded flex items-center justify-center shrink-0 border',
            darkSurface
              ? 'bg-[#13294B] border-[#264673]'
              : 'bg-[#0C1B33] border-[#0C1B33]',
          )}
        >
          {/* Construction OS geometric structural truss & crane beam emblem */}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path
              d="M4 19V5h10v3.5H7.5V19H4z"
              fill="#FFFFFF"
            />
            <path
              d="M11 11h9v3h-6v5h-3v-8z"
              fill="#F97316"
            />
            <rect x="16" y="5" width="4" height="3.5" fill="#F97316" />
          </svg>
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={cn(
              'font-display font-bold text-[13px] tracking-tight truncate',
              darkSurface ? 'text-white' : 'text-slate-900',
            )}
          >
            {brandName}
          </div>
          <div
            className={cn(
              'text-[10.5px] font-medium truncate',
              darkSurface ? 'text-slate-400' : 'text-slate-500',
            )}
          >
            Construction OS · HRMS
          </div>
        </div>
      )}
    </div>
  );
}
