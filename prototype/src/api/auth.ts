/**
 * Operly Prototype - Authentication API Module
 *
 * Handles HTTP requests to the Operly NestJS Backend authentication endpoints,
 * manages JWT tokens and user profile state in sessionStorage.
 */

export interface UserProfileDto {
  id: string;
  phone: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'MANAGER' | 'CASHIER' | 'WAITER' | 'KITCHEN' | 'CUSTOMER';
  frontendRole: 'admin' | 'manager' | 'cashier' | 'waiter' | 'kitchen' | 'customer';
  permissions: string[];
  isActive: boolean;
  loyaltyPoints: number;
  loyaltyTier: 'Silver' | 'Gold' | 'Platinum' | 'Diamond VIP';
  loyaltyDiscountPercent: number;
  avatarUrl?: string;
  department?: string;
  jobTitle?: string;
}

export interface AuthResponseDto {
  accessToken: string;
  refreshToken: string;
  user: UserProfileDto;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export const TOKEN_STORAGE_KEY = 'operly_access_token';
export const REFRESH_TOKEN_STORAGE_KEY = 'operly_refresh_token';
export const USER_STORAGE_KEY = 'operly_user';

// Use relative URL so Vite proxy forwards requests to http://localhost:3000 seamlessly
const getApiBaseUrl = (): string => {
  if (typeof window !== 'undefined' && window.location.port === '5173') {
    return ''; // Rely on Vite dev server proxy
  }
  return import.meta.env.VITE_API_URL || '';
};

/**
 * Authenticates user credentials with the Operly Backend.
 * Endpoint: POST /auth/login
 */
export async function login(payload: LoginPayload): Promise<AuthResponseDto> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/auth/login`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (networkError) {
    throw new Error(
      'Unable to connect to the Operly server. Please ensure the backend is running.'
    );
  }

  if (!response.ok) {
    let errorDetail = 'Invalid email or password.';
    let messages: string[] | undefined;
    let errorJson: unknown;
    try {
      errorJson = await response.json();
      if (
        typeof errorJson === 'object' &&
        errorJson !== null &&
        'message' in errorJson &&
        (errorJson as { message?: unknown }).message
      ) {
        const msg = (errorJson as { message: unknown }).message;
        messages = Array.isArray(msg) ? msg.map(String) : [String(msg)];
        errorDetail = messages.join('; ');
      }
    } catch {
      // Keep default message if response body is not JSON
    }

    const finalMessage =
      response.status === 401
        ? errorDetail || 'Invalid credentials or inactive account.'
        : `Authentication failed (${response.status}): ${errorDetail}`;
    const err = new Error(finalMessage) as Error & {
      status?: number;
      data?: unknown;
      messages?: string[];
      originalMessage?: string;
    };
    err.status = response.status;
    err.data = errorJson;
    err.messages = messages;
    err.originalMessage = finalMessage;
    throw err;
  }

  const data: AuthResponseDto = await response.json();
  return data;
}

/**
 * Persists JWT access token, refresh token, and user profile to sessionStorage.
 */
export function setAuthSession(data: AuthResponseDto): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, data.accessToken);
    sessionStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, data.refreshToken);
    sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
  } catch (err) {
    console.error('Failed to save authentication session to sessionStorage:', err);
  }
}

/**
 * Retrieves the stored JWT access token from sessionStorage.
 */
export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

/**
 * Retrieves the stored user profile from sessionStorage.
 */
export function getStoredUser(): UserProfileDto | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.error('Failed to parse stored user profile:', err);
    return null;
  }
}

/**
 * Clears all authentication tokens and user state from sessionStorage.
 */
export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  sessionStorage.removeItem(USER_STORAGE_KEY);
}

/**
 * Returns true if a valid access token exists in sessionStorage.
 */
export function isAuthenticated(): boolean {
  return !!getStoredToken();
}

/**
 * Returns the current authenticated user's role, or null.
 */
export function getAuthenticatedRole(): string | null {
  const user = getStoredUser();
  return user ? user.role : null;
}
