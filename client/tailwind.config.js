/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#10221B', muted: '#5B6B64', line: '#DCE5E0', canvas: '#F1F5F2',
        brand: { DEFAULT: '#1E5BB8', dark: '#153E7A', soft: '#E4EDFB' },      // blue (primary)
        accent: { DEFAULT: '#0E9F6E', dark: '#0A7A54', soft: '#E3F6EE' },     // green (accent)
        amber: { DEFAULT: '#E8A317', soft: '#FBF0D4' },
        danger: { DEFAULT: '#B3372B', soft: '#F8E3E0' },
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
