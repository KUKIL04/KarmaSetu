import { createClient } from 'redis';
import { Redis } from 'ioredis';

// ---------------------------------------------------------
// EXISTING CLIENT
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
// NEW BULLMQ CLIENT (Strictly for background workers)
// ---------------------------------------------------------
export const bullmqConnection = new Redis('redis://localhost:6380', {
  maxRetriesPerRequest: null
});

bullmqConnection.on('error', (err: Error) => console.error('❌ BullMQ Redis Error', err));