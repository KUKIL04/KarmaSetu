import { createClient } from 'redis';
import { Redis } from 'ioredis'; // Keep this installed via npm/pnpm

// ---------------------------------------------------------
// 1. YOUR EXISTING CLIENT (Leaves your current code untouched)
// ---------------------------------------------------------
export const redisClient = createClient({
  url: 'redis://localhost:6380' 
});

redisClient.on('error', (err) => console.error('❌ Redis Client Error', err));

export const initializeRedis = async () => {
  if (!redisClient.isOpen) {
    await redisClient.connect();
    console.log('✅ Connected to Node-Redis successfully.');
  }
};

// ---------------------------------------------------------
// 2. YOUR NEW BULLMQ CLIENT (Strictly for background workers)
// ---------------------------------------------------------
export const bullmqConnection = new Redis('redis://localhost:6380', {
  maxRetriesPerRequest: null // Note: BullMQ strictly requires this setting!
});

bullmqConnection.on('error', (err: Error) => console.error('❌ BullMQ Redis Error', err));