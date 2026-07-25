import jwt from 'jsonwebtoken';
import jwksClient from 'jwks-rsa';
import { HttpClient } from '../httpClient.js';

export class AuthModule {
  private jwksClient: jwksClient.JwksClient;

  constructor(private http: HttpClient, issuerUrl: string) {
    // Configure JWKS client to securely fetch and cache your Public Keys
    this.jwksClient = jwksClient({
      jwksUri: `${issuerUrl}/.well-known/jwks.json`,
      cache: true,
      cacheMaxEntries: 5,
      cacheMaxAge: 86400000, // 24 hours
      rateLimit: true,
    });
  }

  // Exchange the temporary OAuth code for actual session tokens
  async exchangeCode(code: string) {
    const response = await this.http.client.post('/auth/exchange', { code });
    return response.data; // { accessToken, refreshToken, user }
  }

  // --- Refresh Token SDK Method ---
  async refreshToken(refreshToken: string) {
    const response = await this.http.client.post('/auth/refresh', { refreshToken });
    return response.data; // Returns { accessToken: "..." }
  }

  // Cryptographically verify a user's session without making a DB call
  async verifySession(token: string): Promise<any> {
    const getKey = (header: jwt.JwtHeader, callback: jwt.SigningKeyCallback) => {
      this.jwksClient.getSigningKey(header.kid, (err, key) => {
        if (err) return callback(err);
        const signingKey = key?.getPublicKey();
        callback(null, signingKey);
      });
    };

    return new Promise((resolve, reject) => {
      jwt.verify(token, getKey, { algorithms: ['RS256'] }, (err, decoded) => {
        if (err) return reject(new Error('Invalid or expired session token'));
        resolve(decoded);
      });
    });
  }
}