import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { CricketRiftIntro } from '../components/CricketRiftIntro';
import { MatchCentrePage } from '../pages/MatchCentrePage';
import { AuthProvider } from './AuthContext';
import { ThemeProvider } from './ThemeContext';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <CricketRiftIntro />
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<MatchCentrePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
