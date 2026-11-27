import type { ButtonHTMLAttributes } from 'react';

interface GameButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary';
  size?: 'normal' | 'small';
}

/** Big menu button using the UI pack sprites (normal, hover, pressed, disabled). */
export function GameButton({ variant = 'primary', size = 'normal', className = '', type = 'button', ...props }: GameButtonProps) {
  return <button type={type} className={`game-button game-button--${variant} game-button--${size} ${className}`} {...props} />;
}

type IconName =
  | 'close'
  | 'fire_front'
  | 'fire_left'
  | 'fire_right'
  | 'forward'
  | 'home'
  | 'minus'
  | 'pause'
  | 'play'
  | 'plus'
  | 'restart'
  | 'settings'
  | 'turn_left'
  | 'turn_right';

interface RoundButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  /** Accessible name, since the button only shows an icon. */
  label: string;
  size?: number;
}

export function RoundButton({ icon, label, size = 48, className = '', type = 'button', style, ...props }: RoundButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`round-button ${className}`}
      style={{ width: size, height: size, ...style }}
      {...props}
    >
      <img src={`${import.meta.env.BASE_URL}assets/png/default/ui/controls/icon_${icon}.png`} alt="" draggable={false} />
    </button>
  );
}
