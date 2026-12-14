import { Moon, Sun } from 'lucide-react';
import { useThemeTokens } from '../styles/darkTheme';

export function useTheme() {
  const { dark, mode, toggle, setDark, setMode } = useThemeTokens();
  return { dark, mode, toggle, setDark, setMode };
}

export default function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
      className="w-10 h-10 rounded-xl flex items-center justify-center text-[color:var(--body)] bg-[color:var(--inset)] border border-[color:var(--line)] hover:bg-[color:var(--hover)] hover:text-[color:var(--ink)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1"
    >
      {dark ? <Sun className="w-[18px] h-[18px]" aria-hidden="true" /> : <Moon className="w-[18px] h-[18px]" aria-hidden="true" />}
    </button>
  );
}
