import {createContext, useContext} from 'react';
import type {Session} from '@supabase/supabase-js';

export interface UserProfile {
    id: string;
    email?: string;
    username: string;
    firstName: string;
    lastName: string;
    role: 'athlete' | 'coach' | 'manager';
}

export interface AuthContextType {
    session: Session | null;
    user: UserProfile | null;
    isLoading: boolean;
    logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth повинен використовуватися всередині AuthProvider');
    }
    return context;
};
