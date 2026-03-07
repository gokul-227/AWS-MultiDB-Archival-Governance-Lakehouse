import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

const api = axios.create({
    baseURL: API_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Add auth token interceptor
api.interceptors.request.use((config) => {
    const poolId = import.meta.env.VITE_COGNITO_USER_POOL_ID || '';
    const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID || '';

    // Get token from localStorage (Cognito SDK stores it there)
    const lastAuthUserKey = `CognitoIdentityServiceProvider.${clientId}.LastAuthUser`;
    const lastAuthUser = localStorage.getItem(lastAuthUserKey);

    if (lastAuthUser) {
        const idTokenKey = `CognitoIdentityServiceProvider.${clientId}.${lastAuthUser}.idToken`;
        const token = localStorage.getItem(idTokenKey);
        if (token) {
            config.headers.Authorization = token;
        }
    }

    return config;
});

// Response interceptor for error handling
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            // Token expired, redirect to login
            window.location.href = '/login';
        }
        return Promise.reject(error);
    }
);

// Connection APIs
export const testConnection = (data: any) => api.post('/connections/test', data);
export const saveConnection = (data: any) => api.post('/connections', data);
export const getConnections = () => api.get('/connections');

// Table APIs
export const browseTables = (connectionId: string) => api.post('/tables', { connection_id: connectionId });

// Archive APIs
export const startArchive = (data: any) => api.post('/archive', data);

// Log APIs
export const getLogs = (status?: string) => api.get('/logs', { params: status ? { status } : {} });

// Athena APIs
export const runAthenaQuery = (query: string) => api.post('/athena/query', { query });

export default api;
