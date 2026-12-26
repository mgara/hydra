import type { IconName } from '@/lib/icons';

interface IconProps {
  name: IconName;
  className?: string;
  filled?: boolean;
  size?: number;
}

/** Always decorative: name the control or status in text or an aria-label. */
export function Icon({ name, className = '', filled, size }: IconProps) {
  return (
    <span
      aria-hidden="true"
      translate="no"
      className={`material-symbols-outlined ${filled ? 'icon-filled' : ''} ${className}`}
      style={size ? { fontSize: size } : undefined}
    >
      {name}
    </span>
  );
}
