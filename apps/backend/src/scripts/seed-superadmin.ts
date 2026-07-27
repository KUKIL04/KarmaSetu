// apps/backend/src/scripts/seed-superadmin.ts
import 'dotenv/config';
import { pool } from '../db/index.js';
import { redisClient } from '../db/redis.js';
import { CryptoService } from '../services/crypto.service.js';
import { initializeRedis, redisClient } from '../db/redis.js';

async function seedSuperAdmin() {
  const email = 'admin@authentry.com';
  const password = 'rootpassword123'; // The default login password

  console.log(`\n⚙️  Initializing SuperAdmin Seed Protocol...`);
  console.log(`📧 Target Email: ${email}`);

  try {
<<<<<<< HEAD
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }

=======
    // 1. Establish Redis connection for telemetry utilities
    await initializeRedis();

    // 2. Hash the password (telemetry will now succeed)
>>>>>>> 9d219aa (Super admin ui refinement!)
    const hash = await CryptoService.hashPassword(password);
    
    // 3. Upsert the SuperAdmin into the global identity matrix
    const query = `
      INSERT INTO users (
        email, password_hash, first_name, last_name, 
        gender, mobile_no, date_of_birth, mother_tongue,
        security_question_1, security_answer_1,
        security_question_2, security_answer_2,
        is_superadmin
      ) VALUES (
        $1, $2, 'System', 'Administrator', 
        'Other', '+00000000000', '1970-01-01', 'English',
        'System Initialization?', 'Authentry OS',
        'Clearance Level?', 'Omega',
        true
      )
      ON CONFLICT (email) DO UPDATE 
      SET is_superadmin = true, password_hash = $2
      RETURNING id, email, is_superadmin;
    `;

    const res = await pool.query(query, [email, hash]);
    
    console.log('\n✅ SUCCESS: Root User Provisioned!');
    console.log(`🆔 UUID: ${res.rows[0].id}`);
    console.log(`🔐 Clearance: is_superadmin = ${res.rows[0].is_superadmin}\n`);

  } catch (error) {
    console.error('\n❌ FATAL: Failed to seed SuperAdmin\n', error);
  } finally {
<<<<<<< HEAD
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
=======
    // 4. Gracefully close all connections
>>>>>>> 9d219aa (Super admin ui refinement!)
    await pool.end();
    if (redisClient.isOpen) {
      await redisClient.disconnect();
    }
    process.exit(0);
  }
}

seedSuperAdmin();