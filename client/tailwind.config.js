/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Flat palette so utility names stay readable in components.
        app: {
          bg: '#0d0d10',
          surface: '#151518',
          elevated: '#1b1b1f',
          hover: '#232329',
          border: '#2a2a31',
          muted: '#8b8b96',
          text: '#e6e6ea',
          accent: '#3b82f6',
        },
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
