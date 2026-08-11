import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { CryptoService } from '../services/crypto.service.js';
import { pool } from '../db/index.js';

export class ApiKeyController {
  
  // Generate a new Server-to-Server Key
  static async createKey(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const { name } = req.body;

      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      if (!name) return res.status(400).json({ error: 'A name is required for this API Key (e.g., "Production Server")' });

      // Checks if a key with this name already exists for this tenant
      const checkRes = await pool.query(
        'SELECT id FROM api_keys WHERE tenant_id = $1 AND name = $2', 
        [tenantId, name]
      );
      if (checkRes.rows.length > 0) {
        return res.status(400).json({ error: 'An API key with this name already exists.' });
      }

      // Generate the cryptographic key
      const { rawKey, keyPrefix, keyHash } = CryptoService.generateApiKey();

      // Stores ONLY the hash and the prefix
      const insertRes = await pool.query(`
        INSERT INTO api_keys (tenant_id, name, key_prefix, key_hash)
        VALUES ($1, $2, $3, $4)
        RETURNING id, name, key_prefix, created_at
      `, [tenantId, name, keyPrefix, keyHash]);

      // Returns the raw key EXACTLY ONCE. The tenant must copy it now.
      return res.status(201).json({
        success: true,
        message: 'API Key generated successfully. Please copy it now, as it will never be displayed again.',
        rawApiKey: rawKey, // THIS IS THE ONLY TIME THEY SEE THIS
        keyData: insertRes.rows[0]
      });
    } catch (err) {
      next(err);
    }
  }

  // 2. Lists all keys for the Dashboard (Safe, only shows prefixes)
  static async listKeys(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      const result = await pool.query(`
        SELECT id, name, key_prefix, last_used_at, created_at 
        FROM api_keys 
        WHERE tenant_id = $1 
        ORDER BY created_at DESC
      `, [tenantId]);

      return res.json(result.rows);
    } catch (err) {
      next(err);
    }
  }

  // 3. Revokes/Deletes an API Key
  static async revokeKey(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const keyId = req.params.id;

      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      await pool.query(
        'DELETE FROM api_keys WHERE id = $1 AND tenant_id = $2',
        [keyId, tenantId]
      );

      return res.json({ success: true, message: 'API Key permanently revoked.' });
    } catch (err) {
      next(err);
    }
  }
}