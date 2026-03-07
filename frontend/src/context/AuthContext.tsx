import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
    CognitoUserPool,
    CognitoUser,
    AuthenticationDetails,
    CognitoUserAttribute,
    CognitoUserSession,
} from 'amazon-cognito-identity-js';

const userPool = new CognitoUserPool({
    UserPoolId: import.meta.env.VITE_COGNITO_USER_POOL_ID || 'us-east-1_placeholder',
    ClientId: import.meta.env.VITE_COGNITO_CLIENT_ID || 'placeholder',
});

interface AuthUser {
    email: string;
    sub: string;
    token: string;
}

interface AuthContextType {
    user: AuthUser | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    completeNewPassword: (password: string) => Promise<void>;
    signup: (email: string, password: string) => Promise<void>;
    confirmSignup: (email: string, code: string) => Promise<void>;
    logout: () => void;
    forgotPassword: (email: string) => Promise<void>;
    confirmForgotPassword: (email: string, code: string, newPassword: string) => Promise<void>;
    getToken: () => string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used within AuthProvider');
    return ctx;
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [loading, setLoading] = useState(true);
    const [newPasswordUser, setNewPasswordUser] = useState<any>(null);

    useEffect(() => {
        // Check for existing session
        const cognitoUser = userPool.getCurrentUser();
        if (cognitoUser) {
            cognitoUser.getSession((err: Error | null, session: CognitoUserSession | null) => {
                if (!err && session && session.isValid()) {
                    const token = session.getIdToken().getJwtToken();
                    const payload = session.getIdToken().payload;
                    setUser({
                        email: payload.email as string,
                        sub: payload.sub as string,
                        token,
                    });
                }
                setLoading(false);
            });
        } else {
            setLoading(false);
        }
    }, []);

    const login = async (email: string, password: string): Promise<void> => {
        return new Promise((resolve, reject) => {
            const cognitoUser = new CognitoUser({ Username: email, Pool: userPool });
            const authDetails = new AuthenticationDetails({ Username: email, Password: password });

            cognitoUser.authenticateUser(authDetails, {
                onSuccess: (session) => {
                    const token = session.getIdToken().getJwtToken();
                    const payload = session.getIdToken().payload;
                    setUser({
                        email: payload.email as string,
                        sub: payload.sub as string,
                        token,
                    });
                    resolve();
                },
                onFailure: (err) => reject(err),
                newPasswordRequired: (userAttributes) => {
                    setNewPasswordUser({ cognitoUser, userAttributes });
                    reject(new Error('NEW_PASSWORD_REQUIRED'));
                },
            });
        });
    };

    const signup = async (email: string, password: string): Promise<void> => {
        return new Promise((resolve, reject) => {
            const attributes = [new CognitoUserAttribute({ Name: 'email', Value: email })];

            userPool.signUp(email, password, attributes, [], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
    };

    const confirmSignup = async (email: string, code: string): Promise<void> => {
        return new Promise((resolve, reject) => {
            const cognitoUser = new CognitoUser({ Username: email, Pool: userPool });
            cognitoUser.confirmRegistration(code, true, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
    };

    const logout = () => {
        const cognitoUser = userPool.getCurrentUser();
        if (cognitoUser) cognitoUser.signOut();
        setUser(null);
        setNewPasswordUser(null);
    };

    const completeNewPassword = async (newPassword: string): Promise<void> => {
        return new Promise((resolve, reject) => {
            if (!newPasswordUser) {
                return reject(new Error('No pending new password challenge'));
            }
            newPasswordUser.cognitoUser.completeNewPasswordChallenge(newPassword, {}, {
                onSuccess: (session: CognitoUserSession) => {
                    const token = session.getIdToken().getJwtToken();
                    const payload = session.getIdToken().payload;
                    setUser({
                        email: payload.email as string,
                        sub: payload.sub as string,
                        token,
                    });
                    setNewPasswordUser(null);
                    resolve();
                },
                onFailure: (err: any) => reject(err),
            });
        });
    };

    const forgotPassword = async (email: string): Promise<void> => {
        return new Promise((resolve, reject) => {
            const cognitoUser = new CognitoUser({ Username: email, Pool: userPool });
            cognitoUser.forgotPassword({
                onSuccess: () => resolve(),
                onFailure: (err) => reject(err),
            });
        });
    };

    const confirmForgotPassword = async (email: string, code: string, newPassword: string): Promise<void> => {
        return new Promise((resolve, reject) => {
            const cognitoUser = new CognitoUser({ Username: email, Pool: userPool });
            cognitoUser.confirmPassword(code, newPassword, {
                onSuccess: () => resolve(),
                onFailure: (err) => reject(err),
            });
        });
    };

    const getToken = (): string | null => user?.token || null;

    return (
        <AuthContext.Provider
            value={{ user, loading, login, completeNewPassword, signup, confirmSignup, logout, forgotPassword, confirmForgotPassword, getToken }}
        >
            {children}
        </AuthContext.Provider>
    );
};
