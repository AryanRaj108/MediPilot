import { createContext, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext(null)
const THEME_KEY = 'medipilot_theme'
const LARGE_TEXT_KEY = 'medipilot_large_text'
const LOW_BW_KEY = 'medipilot_low_bw'

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem(THEME_KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'dark'
  })
  const [largeText, setLargeText] = useState(() => localStorage.getItem(LARGE_TEXT_KEY) === '1')
  const [lowBandwidth, setLowBandwidth] = useState(() => localStorage.getItem(LOW_BW_KEY) === '1')

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') root.classList.add('dark')
    else root.classList.remove('dark')
    localStorage.setItem(THEME_KEY, theme)
  }, [theme])

  useEffect(() => {
    const root = document.documentElement
    if (largeText) root.classList.add('large-text')
    else root.classList.remove('large-text')
    localStorage.setItem(LARGE_TEXT_KEY, largeText ? '1' : '0')
  }, [largeText])

  useEffect(() => {
    localStorage.setItem(LOW_BW_KEY, lowBandwidth ? '1' : '0')
  }, [lowBandwidth])

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  const toggleLargeText = () => setLargeText((prev) => !prev)
  const toggleLowBandwidth = () => setLowBandwidth((prev) => !prev)

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        toggleTheme,
        largeText,
        toggleLargeText,
        lowBandwidth,
        toggleLowBandwidth,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
