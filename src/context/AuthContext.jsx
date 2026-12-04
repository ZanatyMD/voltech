import { createContext, useContext, useEffect, useState } from 'react';
import {
  cancelIncompleteGoogleSignIn,
  clearPendingVerification,
  completeGoogleRegistration,
  loginCustomer as loginCustomerAccount,
  loginWithCredentials,
  loginWithGoogle as loginCustomerWithGoogle,
  logoutUser,
  registerCustomer as registerCustomerAccount,
  resendCustomerVerification,
  subscribeToAuthState,
} from '../services/authService';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Admin login (/admin/login)
  const login = async (username, password) => {
    setLoading(true);
    try {
      const authenticatedUser = await loginWithCredentials(username, password);
      setUser(authenticatedUser);
      return { success: true, user: authenticatedUser };
    } catch (error) {
      console.error('Login error:', error);
      return { success: false, error: error.message || 'Authentication failed' };
    } finally {
      setLoading(false);
    }
  };

  // Customer registration (Firebase Auth Email/Password + Email Verification + Firestore profile)
  const registerCustomer = async ({ name, email, password, phone }) => {
    setLoading(true);
    try {
      const res = await registerCustomerAccount({ name, email, password, phone });
      setUser(null);
      return res;
    } catch (error) {
      console.error('Customer registration error:', error);
      return { success: false, error: error.message || 'Registration failed' };
    } finally {
      setLoading(false);
    }
  };

  // Customer login (Firebase Auth Email/Password + emailVerified enforcement)
  const loginCustomer = async ({ email, password }) => {
    setLoading(true);
    try {
      const customerUser = await loginCustomerAccount({ email, password });
      setUser(customerUser);
      return { success: true, user: customerUser };
    } catch (error) {
      console.error('Customer login error:', error);
      return {
        success: false,
        needsVerification: error?.code === 'EMAIL_NOT_VERIFIED',
        email: error?.email || email,
        error: error.message || 'Login failed',
      };
    } finally {
      setLoading(false);
    }
  };

  // Customer Google Sign-In
  const loginWithGoogle = async () => {
    setLoading(true);
    try {
      const result = await loginCustomerWithGoogle();
      if (!result.needsPhone && result.user) {
        setUser(result.user);
      }
      return result;
    } catch (error) {
      console.error('Google login error:', error);
      return { success: false, error: error.message || 'Google sign-in failed' };
    } finally {
      setLoading(false);
    }
  };

  // Complete Google profile with mandatory phone number
  const completeGooglePhone = async (phone) => {
    setLoading(true);
    try {
      const customerUser = await completeGoogleRegistration({ phone });
      setUser(customerUser);
      return { success: true, user: customerUser };
    } catch (error) {
      console.error('Google phone completion error:', error);
      return { success: false, error: error.message || 'Failed to save phone number' };
    } finally {
      setLoading(false);
    }
  };

  const resendVerificationEmail = async () => {
    setLoading(true);
    try {
      await resendCustomerVerification();
      return { success: true };
    } catch (error) {
      console.error('Resend verification error:', error);
      return { success: false, error: error.message || 'Failed to resend verification email' };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await logoutUser();
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        registerCustomer,
        loginCustomer,
        loginWithGoogle,
        completeGooglePhone,
        cancelIncompleteGoogleSignIn,
        resendVerificationEmail,
        clearPendingVerification,
        logout,
        loading,
        authReady,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
