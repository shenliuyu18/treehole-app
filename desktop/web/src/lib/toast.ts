import { createContext, useContext } from 'react';

export type ToastTone = 'info' | 'success' | 'error' | 'warning';

export type ShowToast = (message: string, tone?: ToastTone) => void;

export const ToastContext = createContext<ShowToast>(() => {});

export function useToast(): ShowToast {
  return useContext(ToastContext);
}
