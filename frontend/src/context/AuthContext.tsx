import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { ReactNode } from 'react';
import { supabase } from '../config/supabaseClient';
import type { Session, User } from '@supabase/supabase-js';
import { AuthContext } from './useAuth';
import type { UserProfile } from './useAuth';

export type { UserProfile, AuthContextType } from './useAuth';

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [session, setSession] = useState<Session | null>(null);
    const [user, setUser] = useState<UserProfile | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const loadedUserIdRef = useRef<string | null>(null);
    const fetchingUserIdRef = useRef<string | null>(null);
    const isMountedRef = useRef(true);

    const fetchUserProfile = useCallback(async (authUser: User) => {
        if (fetchingUserIdRef.current === authUser.id) {
            return;
        }

        fetchingUserIdRef.current = authUser.id;
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', authUser.id)
                .single();

            if (!isMountedRef.current) return;

            if (error) {
                console.error('Помилка завантаження профілю:', error.message);
                loadedUserIdRef.current = null;
                setUser(null);
                return;
            }

            if (data) {
                loadedUserIdRef.current = authUser.id;
                setUser({
                    id: data.id,
                    email: authUser.email,
                    username: data.username,
                    firstName: data.first_name,
                    lastName: data.last_name,
                    role: data.role,
                });
            }
        } catch (error) {
            if (!isMountedRef.current) return;
            console.error('Непередбачена помилка під час отримання профілю:', error);
        } finally {
            if (fetchingUserIdRef.current === authUser.id) {
                fetchingUserIdRef.current = null;
            }
            if (isMountedRef.current) {
                setIsLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        isMountedRef.current = true;

        supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
            if (!isMountedRef.current) return;

            setSession(currentSession);
            if (currentSession?.user) {
                void fetchUserProfile(currentSession.user);
            } else {
                loadedUserIdRef.current = null;
                setIsLoading(false);
            }
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, currentSession) => {
            if (!isMountedRef.current) return;

            setSession(currentSession);

            if (event === 'TOKEN_REFRESHED') {
                return;
            }

            if (currentSession?.user) {
                const userId = currentSession.user.id;
                if (loadedUserIdRef.current === userId || fetchingUserIdRef.current === userId) {
                    return;
                }
                setIsLoading(true);
                void fetchUserProfile(currentSession.user);
            } else {
                loadedUserIdRef.current = null;
                fetchingUserIdRef.current = null;
                setUser(null);
                setIsLoading(false);
            }
        });

        return () => {
            isMountedRef.current = false;
            subscription.unsubscribe();
        };
    }, [fetchUserProfile]);

    const logout = async () => {
        setIsLoading(true);
        await supabase.auth.signOut();
        loadedUserIdRef.current = null;
        fetchingUserIdRef.current = null;
        setSession(null);
        setUser(null);
        setIsLoading(false);
    };

    const value = { session, user, isLoading, logout };

    return (
        <AuthContext.Provider value={value}>
            {!isLoading ? children : <div className="loading-style">Завантаження системи...</div>}
        </AuthContext.Provider>
    );
};
