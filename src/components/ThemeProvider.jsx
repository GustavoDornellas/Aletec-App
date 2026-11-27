'use client';

import { createContext, useContext, useEffect, useMemo } from 'react';

const ThemeContext = createContext(null);

/**
 * O Aletec adota o tema escuro como padrao obrigatorio.
 * O provider continua existindo para manter a API `useTheme` usada pelo projeto,
 * mas a classe `dark` e aplicada de forma fixa (tambem renderizada no servidor
 * em app/layout.jsx para evitar flash claro na hidratacao).
 */
export function ThemeProvider({ children }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  }, []);

  const value = useMemo(() => ({ theme: 'dark', toggleTheme: () => {} }), []);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error('useTheme precisa ser usado dentro de ThemeProvider.');
  }

  return context;
}
