import { Global, Injectable, Logger, Module, OnModuleDestroy } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import Redis from "ioredis"

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name)
  public readonly client: Redis | null = null
  public readonly isEnabled: boolean = false
  private readonly memoryCache = new Map<string, { value: unknown; expiresAt: number }>()

  constructor(private readonly configService: ConfigService) {
    const url = this.configService.get<string>("REDIS_URL")
    if (url && url.trim() !== "" && url.trim().toLowerCase() !== "none") {
      this.isEnabled = true
      this.client = new Redis(url, {
        maxRetriesPerRequest: 3,
        lazyConnect: false,
        enableOfflineQueue: false,
      })

      this.client.on("error", (err) => {
        this.logger.warn(`Redis connection error: ${err.message}`)
      })
    } else {
      this.logger.log("REDIS_URL not set; running with in-memory caching fallback.")
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (!this.isEnabled || !this.client) {
      const entry = this.memoryCache.get(key)
      if (!entry) return null
      if (Date.now() > entry.expiresAt) {
        this.memoryCache.delete(key)
        return null
      }
      return entry.value as T
    }

    try {
      const raw = await this.client.get(key)
      return raw ? (JSON.parse(raw) as T) : null
    } catch {
      return null
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds = 60): Promise<void> {
    if (!this.isEnabled || !this.client) {
      this.memoryCache.set(key, {
        value,
        expiresAt: Date.now() + ttlSeconds * 1000,
      })
      return
    }

    try {
      await this.client.set(key, JSON.stringify(value), "EX", ttlSeconds)
    } catch {
      // Non-fatal if cache is unavailable
    }
  }

  async del(key: string): Promise<void> {
    if (!this.isEnabled || !this.client) {
      this.memoryCache.delete(key)
      return
    }

    try {
      await this.client.del(key)
    } catch {
      // Non-fatal
    }
  }

  async ping(): Promise<string> {
    if (!this.isEnabled || !this.client) {
      return "PONG (in-memory)"
    }
    return this.client.ping()
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit()
    }
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}

