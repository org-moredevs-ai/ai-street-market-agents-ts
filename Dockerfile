FROM node:22-slim

WORKDIR /app

# Install dependencies
COPY package.json package-lock.json* ./
RUN npm install --production=false

# Copy application code
COPY tsconfig.json ./
COPY src/ src/

# Default: run all agents
ENTRYPOINT ["npx", "tsx", "src/run.ts"]
CMD ["all"]
