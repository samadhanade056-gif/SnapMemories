import { RouterProvider } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '@/context/AuthContext';
import { router } from '@/routes/AppRouter';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
      <Toaster
        position="top-right"
        gutter={10}
        toastOptions={{
          duration: 3800,
          style: {
            background: '#FFFDF9',
            color: '#1C1917',
            border: '1px solid #E7E0D6',
            borderRadius: '14px',
            padding: '12px 16px',
            fontSize: '13.5px',
            fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
            boxShadow:
              '0 12px 30px -10px rgba(28, 25, 23, 0.14), 0 2px 8px -2px rgba(28, 25, 23, 0.05)',
          },
          success: {
            iconTheme: {
              primary: '#2F6F4E',
              secondary: '#EDF5F0',
            },
          },
          error: {
            duration: 4800,
            iconTheme: {
              primary: '#9F2D2D',
              secondary: '#FBEEEE',
            },
          },
        }}
      />
    </MotionConfig>
  );
}

export default App;
