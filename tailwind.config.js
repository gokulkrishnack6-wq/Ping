/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Latest Stitch design tokens (project 5675708985089508056)
        'deep-teal': '#0D3B4E',
        'terracotta-clay': '#C85A3E',
        'sand-beige': '#E6D7C3',
        'olive-green': '#5A6B44',
        surface: '#0B1215',
        'on-surface': '#E6D7C3',
        'surface-container': '#0D3B4E',
        'on-surface-container': '#E6D7C3',
        'surface-container-high': '#15495E',
        'on-surface-container-high': '#E6D7C3',
        'on-surface-variant': '#B8C7BD',
        outline: '#275363',
        'outline-variant': '#173C4B',
        primary: '#E6D7C3',
        'on-primary': '#0B1215',
        'primary-container': '#164A5E',
        'on-primary-container': '#E6D7C3',
        secondary: '#C85A3E',
        'on-secondary': '#0B1114',
        'secondary-container': '#2F221D',
        'on-secondary-container': '#E6D7C3',
        'status-active': '#5A6B44',
        'status-active-container': '#1A2C22',
        error: '#EF4444',
        'error-deep': '#B91A24',
        'error-container': '#2D1214',
        'on-error-container': '#FFDAD7',
        // Semantic aliases used across existing components
        canvas: '#0B1215',
        backdrop: '#0B1215',
        'surface-elevated': '#15495E',
        border: '#275363',
        tint: '#15495E',
        'tint-soft': 'rgba(22, 74, 94, 0.35)',
        ink: {
          DEFAULT: '#E6D7C3',
          muted: '#B8C7BD',
          subtle: '#B8C7BD',
        },
        crimson: {
          alert: '#EF4444',
          deep: '#B91A24',
          soft: 'rgba(45, 18, 20, 0.82)',
          border: 'rgba(239, 68, 68, 0.45)',
        },
      },
      fontFamily: {
        display: ['"Manrope"', 'sans-serif'],
        headline: ['"Manrope"', 'sans-serif'],
        sans: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['"Inter"', 'monospace'],
      },
      boxShadow: {
        card: '0 6px 20px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(230, 215, 195, 0.06)',
        frame: '0 24px 64px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(39, 83, 99, 0.65)',
      },
      keyframes: {
        'ring-pulse-light': {
          '0%, 100%': { transform: 'scale(1)', opacity: '0.82' },
          '50%': { transform: 'scale(1.06)', opacity: '0.34' },
        },
        'pin-shake': {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%, 60%': { transform: 'translateX(-6px)' },
          '40%, 80%': { transform: 'translateX(6px)' },
        },
      },
      animation: {
        'ring-pulse-light': 'ring-pulse-light 2.4s ease-in-out infinite',
        'pin-shake': 'pin-shake 0.32s ease-in-out',
      },
    },
  },
  plugins: [],
};
