// Authentication Helper Class
// This handles login tokens and user authentication

class Auth {
    // Save login token to browser storage
    static saveToken(token) {
        sessionStorage.setItem('authToken', token);
    }
    
    // Get saved token
    static getToken() {
        return sessionStorage.getItem('authToken');
    }
    
    // Remove token (logout)
    static removeToken() {
        sessionStorage.removeItem('authToken');
    }
    
    // Check if user is logged in
    static isAuthenticated() {
        return !!this.getToken();
    }
    
    // Redirect to login if not authenticated
    static async checkAuth() {
        if (!this.isAuthenticated()) {
            window.location.href = '/login.html';
            return false;
        }
        return true;
    }
    
    // Logout function
    static logout() {
        this.removeToken();
        window.location.href = '/login.html';
    }
    
    // Get headers for API requests
    static getAuthHeaders() {
        return {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.getToken()}`
        };
    }
}