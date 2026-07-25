import { HttpClient } from './httpClient.js';
import { AuthModule } from './modules/auth.js';
import { DirectoryModule } from './modules/directory.js';

export interface AuthEntryConfig {
  apiKey: string;
  baseUrl?: string; // e.g., 'https://api.authentry.com/api/v1'
}

export class AuthEntry {
  private http: HttpClient;
  
  public auth: AuthModule;
  public directory: DirectoryModule;

  constructor(config: AuthEntryConfig) {
    if (!config.apiKey || !config.apiKey.startsWith('ae_live_')) {
      throw new Error("AuthEntry Initialization Error: Invalid API Key format.");
    }

    const apiUrl = config.baseUrl || 'http://localhost:3000/api/v1'; // Default to local for dev
    const issuerUrl = apiUrl.replace('/api/v1', ''); // Used for JWKS discovery
    
    this.http = new HttpClient(config.apiKey, apiUrl);
    
    // Initialize Namespaces
    this.auth = new AuthModule(this.http, issuerUrl);
    this.directory = new DirectoryModule(this.http);
  }
}