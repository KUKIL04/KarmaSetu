import { Request, Response, NextFunction } from 'express';
import { CryptoService } from '../services/crypto.service.js';
import { pool } from '../db/index.js';

// Extend Express Request to hold the Machine-to-Machine context
export interface ApiKeyRequest extends Request {
  tenantId?: string;
}

export async function requireApiKey(req: ApiKeyRequest, res: Response, next: NextFunction) {
  try {
    const rawApiKey = req.headers['x-api-key'] as string;

    if (!rawApiKey || !rawApiKey.startsWith('ae_live_')) {
      return res.status(401).json({ error: 'Missing or malformed API Key. Expected format: sk_live_...' });
    }

    // 1. Hash the incoming key to safely look it up in the database
    const keyHash = CryptoService.hashToken(rawApiKey);

    // 2. Query the database to find the tenant owner
    const result = await pool.query(
      'SELECT tenant_id FROM api_keys WHERE key_hash = $1',
      [keyHash]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid or revoked API Key' });
    }

    const tenantId = result.rows[0].tenant_id;

    // 3. (Optional but recommended) Fire-and-forget timestamp update for auditing
    pool.query(
      'UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE key_hash = $1',
      [keyHash]
    ).catch(err => console.error('Failed to update API key timestamp:', err));

    // 4. Attach the Tenant ID and proceed to the controller!
    req.tenantId = tenantId;
    next();
  } catch (error) {
    console.error('API Key Middleware Error:', error);
    return res.status(500).json({ error: 'Internal server error during API Key validation' });
  }
}