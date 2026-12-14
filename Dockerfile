FROM node:24-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY apps/token-server/package.json apps/token-server/package-lock.json ./apps/token-server/
RUN npm ci --prefix apps/token-server

COPY apps/token-server ./apps/token-server
COPY agent/question_bank.json ./agent/question_bank.json

WORKDIR /app/apps/token-server
ENV NODE_ENV=production

CMD ["node", "--import", "tsx", "agent.ts", "start"]
