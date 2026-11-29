import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Reflector } from "@nestjs/core"
import { createHmac, timingSafeEqual } from "node:crypto"
import { PrismaService } from "../prisma/prisma.module"

export const IS_PUBLIC_KEY = "isPublic"
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true)

export interface AuthTokenPayload {
  sub: string
  email: string
  role: string
  exp: number
}

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

export function signAuthToken(
  user: { id: string; email: string; role: string },
  secret: string,
): string {
  const payload: AuthTokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    exp: Date.now() + TOKEN_TTL_MS,
  }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
  const signature = createHmac("sha256", secret).update(encoded).digest("base64url")
  return `${encoded}.${signature}`
}

export function verifyAuthToken(token: string, secret: string): AuthTokenPayload | null {
  const parts = token.split(".")
  if (parts.length !== 2) return null
  const [encoded, signature] = parts
  if (!encoded || !signature) return null

  const expected = createHmac("sha256", secret).update(encoded).digest("base64url")
  const sigBuf = Buffer.from(signature, "utf8")
  const expBuf = Buffer.from(expected, "utf8")
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as AuthTokenPayload
    if (!payload.sub || typeof payload.exp !== "number" || Date.now() > payload.exp) {
      return null
    }
    return payload
  } catch {
    return null
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly secret: string

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    this.secret = configService.get<string>("AUTH_SECRET", "mserve-lead-manager-auth-secret-2026")
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) {
      return true
    }

    const request = context.switchToHttp().getRequest()
    const authHeader: string | undefined = request.headers?.authorization
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new UnauthorizedException("Authentication required.")
    }

    const token = authHeader.slice("Bearer ".length).trim()
    const payload = verifyAuthToken(token, this.secret)
    if (!payload) {
      throw new UnauthorizedException("Invalid or expired session. Please log in again.")
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true, role: true, active: true },
    })

    if (!user || !user.active) {
      throw new UnauthorizedException("Account is inactive or no longer exists.")
    }

    request.user = user
    return true
  }
}
