import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from '@/components/helper/ErrorBoundary';
import { ToastViewport } from '@/components/feedback/ToastViewport';

export interface AppProvidersProps {
  children: React.ReactNode;
}

export const AppProviders: React.FC<AppProvidersProps> = ({ children }) => {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        {children}
        <ToastViewport />
      </BrowserRouter>
    </ErrorBoundary>
  );
};
