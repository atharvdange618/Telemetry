import { FastifyInstance } from "fastify";
import fastifyOAuth2, { OAuth2Namespace } from "@fastify/oauth2";
import { githubEmailSchema, githubUserSchema } from "../lib/schemas";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { logRequestError } from "../lib/error-alert";
import { generateApiKey } from "./tenants";
import { rejectForeignMutation } from "../hooks/auth";

declare module "fastify" {
  interface FastifyInstance {
    githubOAuth: OAuth2Namespace;
  }
}

export async function authRoutes(app: FastifyInstance) {
  const cookie = {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.FRONTEND_URL?.startsWith("https:") ?? false,
  } as const;

  app.register(fastifyOAuth2, {
    name: "githubOAuth",
    scope: ["read:user", "user:email"],
    credentials: {
      client: {
        id: process.env.GITHUB_CLIENT_ID!,
        secret: process.env.GITHUB_CLIENT_SECRET!,
      },
      auth: fastifyOAuth2.GITHUB_CONFIGURATION,
    },
    startRedirectPath: "/login/github",
    callbackUri: `${process.env.BASE_URL}/login/github/callback`,
    cookie,
  });

  app.get("/login/github/callback", async (request, reply) => {
    try {
      const { token } =
        await app.githubOAuth.getAccessTokenFromAuthorizationCodeFlow(request);

      const githubUserResponse = await fetch(`${process.env.GITHUB_URL}/user`, {
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${token.access_token}`,
          "User-Agent": "Telemetry-App",
        },
      });
      if (!githubUserResponse.ok) {
        request.log.warn({ upstreamStatus: githubUserResponse.status }, "GitHub profile request failed");
        return reply.redirect(`${process.env.FRONTEND_URL}/`);
      }

      const githubUserData = await githubUserResponse.json();
      const {
        id: githubId,
        login,
        name,
        avatar_url,
      } = githubUserSchema.parse(githubUserData);

      const githubEmailsResponse = await fetch(
        `${process.env.GITHUB_URL}/user/emails`,
        {
          signal: AbortSignal.timeout(10_000),
          headers: {
            Authorization: `Bearer ${token.access_token}`,
            "User-Agent": "Telemetry-App",
          },
        },
      );
      if (!githubEmailsResponse.ok) {
        request.log.warn({ upstreamStatus: githubEmailsResponse.status }, "GitHub email request failed");
        return reply.redirect(`${process.env.FRONTEND_URL}/`);
      }
      const githubEmailsData = await githubEmailsResponse.json();
      const primaryEmail = z
        .array(githubEmailSchema)
        .parse(githubEmailsData)
        .find((email) => email.primary && email.verified);

      if (!primaryEmail) {
        return reply
          .code(400)
          .send({ message: "No verified primary GitHub email found." });
      }

      let user = await prisma.user.findUnique({
        where: { email: primaryEmail.email },
      });

      if (!user) {
        const displayName = name || login || primaryEmail.email.split("@")[0];

        const newUser = await prisma.$transaction(async (tx) => {
          const u = await tx.user.create({
            data: {
              email: primaryEmail.email,
              name: displayName,
              image: avatar_url,
            },
          });

          const t = await tx.tenant.create({
            data: {
              name: `${displayName}'s Site`,
              domains: [],
              apiKey: generateApiKey(),
            },
          });

          await tx.tenantUser.create({
            data: {
              userId: u.id,
              tenantId: t.id,
              role: "ADMIN",
            },
          });

          return u;
        });
        user = newUser;
      }

      const account = await prisma.account.findUnique({
        where: {
          provider_providerAccountId: {
            provider: "github",
            providerAccountId: String(githubId),
          },
        },
      });

      if (!account) {
        await prisma.account.create({
          data: {
            provider: "github",
            providerAccountId: String(githubId),
            userId: user.id,
          },
        });
      }

      reply.setCookie("userId", user.id, {
        ...cookie,
        signed: true,
        maxAge: 60 * 60 * 24 * 7, // 7 days
      });

      return reply.redirect(`${process.env.FRONTEND_URL}/dashboard`);
    } catch (error) {
      request.log.error({ err: error }, "Error in GitHub OAuth callback");
      return reply.redirect(`${process.env.FRONTEND_URL}/`);
    }
  });

  app.get("/me", async (request, reply) => {
    try {
      const userId = request.unsignCookie(request.cookies.userId || "");
      if (!userId?.valid || !userId.value) {
        return reply.code(401).send({ message: "Unauthorized" });
      }

      const user = await prisma.user.findUnique({
        where: { id: userId.value },
      });

      if (!user) {
        return reply.code(401).send({ message: "Unauthorized" });
      }

      return { user };
    } catch (error) {
      logRequestError(request, error, "Error fetching user");
      return reply.code(500).send({ message: "Internal server error" });
    }
  });

  app.post("/logout", async (request, reply) => {
    const rejected = rejectForeignMutation(request, reply);
    if (rejected) return rejected;

    reply.clearCookie("userId", cookie);
    return reply.send({ message: "Logged out" });
  });
}
