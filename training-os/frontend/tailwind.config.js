/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace']
      },
      colors: {
        accent: {
          DEFAULT: '#84cc16',   // lime-500
          muted: '#65a30d'      // lime-600
        }
      }
    }
  },
  plugins: []
};
