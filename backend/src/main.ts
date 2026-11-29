import { NestFactory } from "@nestjs/core"
import { json, urlencoded } from "express"
import { AppModule } from "./app.module"

function getAllowedOrigins(): true | string[] {
  const raw = process.env.FRONTEND_ORIGIN
  if (!raw || raw.trim() === "" || raw.trim() === "*") {
    return true
  }
  return raw
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean)
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  app.use(json({ limit: "5mb" }))
  app.use(urlencoded({ extended: true, limit: "5mb" }))
  app.setGlobalPrefix("api")

  const allowedOrigins = getAllowedOrigins()

  app.enableCors({
    origin: (origin, callback) => {
      // Allow non-browser requests (e.g. mobile apps, curl, server-to-server)
      if (!origin) {
        return callback(null, true)
      }
      if (allowedOrigins === true) {
        return callback(null, true)
      }
      const normalized = origin.replace(/\/+$/, "")
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true)
      }
      // In development, automatically allow localhost & 127.0.0.1 on any port
      if (
        process.env.NODE_ENV !== "production" &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)
      ) {
        return callback(null, true)
      }
      return callback(null, false)
    },
    credentials: true,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept", "Origin"],
    maxAge: 86400,
  })

  const port = process.env.PORT ?? 3000
  await app.listen(port)
  console.log(`MServe Lead Manager API running on http://localhost:${port}/api`)
}
bootstrap()

